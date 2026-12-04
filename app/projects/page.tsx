'use client';

/**
 * Projects — UI v2. Refs 17 (table + stage dots + stage tabs), 2 (gallery tiles),
 * 4 (filter bar), 1 (header actions). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import { useMemo, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Upload, LayoutList, LayoutGrid, Building2, CalendarDays, FolderKanban, AlertOctagon, Activity, TriangleAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { getProjects } from '@/lib/services/projectService';
import { getClients } from '@/lib/services/clientService';
import { getProjectClassification } from '@/lib/utils/projectClassification';
import type { Project, ProjectStatus, Client, RAGStatus, ProjectClassification } from '@/lib/types';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Button, PillTabs, FilterBar, SelectPill, DataTable, StepDots, StatusChip, Chip, Card, Stagger, Rise,
  KpiCard, EmptyState, ErrorState, PageSkeleton, PROJECT_STATUS, RAG, tx, fmtDate, fmtBudget, cn, useLoad,
  motion, EASE, type Column, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'المشاريع', en: 'Projects' };

type View = 'table' | 'gallery';
type Cls = 'all' | ProjectClassification;

const CLS_LABEL: Record<Exclude<Cls, 'all'>, { ar: string; en: string }> = {
  client_engagement:   { ar: 'تنفيذ لجهة', en: 'Client engagement' },
  portfolio_project:   { ar: 'محفظة المشاريع', en: 'Portfolio' },
  internal_initiative: { ar: 'مبادرات داخلية', en: 'Internal initiatives' },
};

const STAGES = { ar: ['تخطيط', 'تنفيذ', 'متابعة', 'إغلاق'], en: ['Plan', 'Execute', 'Monitor', 'Close'] };

/** Lifecycle stage from status + progress (for the per-row step dots, ref 17) */
function stageOf(p: Project): number {
  const pct = p.progressPercentage ?? p.completionPercentage ?? 0;
  if (p.status === 'completed') return 4;
  if (p.status === 'planned') return 0;
  return pct >= 60 ? 2 : 1;
}

export default function ProjectsPage() {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const [state, reload] = useLoad(
    profile?.orgId ? async () => { const [p, c] = await Promise.all([getProjects(profile.orgId), getClients(profile.orgId)]); return { projects: p, clients: c }; } : null,
    [profile?.orgId],
  );
  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {state.status === 'loading' && <PageSkeleton panels={1} />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && <ProjectsView projects={state.data.projects} clients={state.data.clients} lang={lang} />}
    </AppShell>
  );
}

function ProjectsView({ projects, clients, lang }: { projects: Project[]; clients: Client[]; lang: Lang }) {
  const router = useRouter();
  const params = useSearchParams();
  const isAr = lang === 'ar';

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | ProjectStatus>((params?.get('status') as ProjectStatus) || 'all');
  const [rag, setRag] = useState<'all' | RAGStatus>((params?.get('rag') as RAGStatus) || 'all');
  const [client, setClient] = useState('all');
  const [cls, setCls] = useState<Cls>('all');
  const [view, setView] = useState<View>('table');

  useEffect(() => { try { const v = localStorage.getItem('nq_projects_view'); if (v === 'gallery' || v === 'table') setView(v); } catch { /* ignore */ } }, []);
  const pickView = (v: View) => { setView(v); try { localStorage.setItem('nq_projects_view', v); } catch { /* ignore */ } };

  const clientMap = useMemo(() => Object.fromEntries(clients.map(c => [c.id, c])), [clients]);
  const live = useMemo(() => projects.filter(p => p.status !== 'cancelled'), [projects]);

  const filtered = useMemo(() => live.filter(p => {
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${p.name?.ar ?? ''} ${p.name?.en ?? ''} ${p.ref ?? ''} ${tx(clientMap[p.clientId ?? '']?.name, lang)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (status !== 'all' && p.status !== status) return false;
    if (rag !== 'all' && (p.ragStatus ?? 'green') !== rag) return false;
    if (client !== 'all' && p.clientId !== client) return false;
    if (cls !== 'all' && getProjectClassification(p) !== cls) return false;
    return true;
  }), [live, search, status, rag, client, cls, clientMap, lang]);

  const active = [search.trim(), status !== 'all', rag !== 'all', client !== 'all'].filter(Boolean).length;
  const clear = () => { setSearch(''); setStatus('all'); setRag('all'); setClient('all'); };
  const count = (c: ProjectClassification) => live.filter(p => getProjectClassification(p) === c).length;

  const columns: Column<Project>[] = [
    {
      key: 'name', header: isAr ? 'المشروع' : 'Project', sort: p => tx(p.name, lang),
      cell: p => (
        <div className="flex items-center gap-3 min-w-[220px]">
          <ProjectGlyph p={p} />
          <div className="min-w-0">
            <div className="font-medium text-ink truncate max-w-[320px]">{tx(p.name, lang)}</div>
            <div className="text-[11.5px] text-ink-3 num">{p.ref}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'client', header: isAr ? 'العميل' : 'Client', hideBelow: 'md', sort: p => tx(clientMap[p.clientId ?? '']?.name, lang),
      cell: p => <span className="text-ink-2 truncate block max-w-[180px]">{tx(clientMap[p.clientId ?? '']?.name, lang) || p.clientName || '—'}</span>,
    },
    { key: 'stage', header: isAr ? 'المرحلة' : 'Stage', hideBelow: 'lg', cell: p => <StepDots total={4} current={stageOf(p)} labels={STAGES[lang]} /> },
    {
      key: 'progress', header: isAr ? 'الإنجاز' : 'Progress', sort: p => p.progressPercentage ?? p.completionPercentage ?? 0,
      cell: p => {
        const v = p.progressPercentage ?? p.completionPercentage ?? 0;
        return (
          <div className="flex items-center gap-2 min-w-[120px]">
            <div className="h-1.5 flex-1 rounded-full bg-surface-3 overflow-hidden">
              <motion.div initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ duration: 0.8, ease: EASE }} className="h-full rounded-full bg-brand" />
            </div>
            <span className="num text-[12px] text-ink-2 w-9 text-end">{Math.round(v)}%</span>
          </div>
        );
      },
    },
    { key: 'end', header: isAr ? 'النهاية' : 'End', hideBelow: 'md', sort: p => new Date(p.endDate as unknown as string).getTime() || 0, cell: p => <span className="num text-ink-2 text-[12.5px]">{fmtDate(p.endDate, lang)}</span> },
    { key: 'rag', header: isAr ? 'الصحة' : 'Health', sort: p => ({ red: 0, amber: 1, green: 2 } as Record<string, number>)[p.ragStatus ?? 'green'], cell: p => <StatusChip map={RAG} value={p.ragStatus ?? 'green'} lang={lang} size="xs" /> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: p => p.status, cell: p => <StatusChip map={PROJECT_STATUS} value={p.status} lang={lang} size="xs" /> },
  ];

  return (
    <>
      <PageHeader
        title={isAr ? 'المشاريع' : 'Projects'}
        subtitle={isAr ? 'كل مشاريع المنظمة: الحالة، المرحلة، والصحة في مكان واحد.' : 'Every project in the org: status, stage and health in one place.'}
        actions={<>
          <Button variant="secondary" href="/projects/import" icon={<Upload className="size-4" />}>{isAr ? 'استيراد' : 'Import'}</Button>
          <Button href="/projects/new" icon={<Plus className="size-4" />}>{isAr ? 'مشروع جديد' : 'New project'}</Button>
        </>}
      />

      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <KpiCard tone="feature" label={isAr ? 'مشاريع قائمة' : 'Live projects'} value={live.length} icon={<FolderKanban className="size-4" />} />
        <KpiCard label={isAr ? 'نشطة' : 'Active'} value={live.filter(p => p.status === 'active').length} icon={<Activity className="size-4" />} />
        <KpiCard label={isAr ? 'تحت المراقبة' : 'At risk'} value={live.filter(p => p.ragStatus === 'amber').length} icon={<TriangleAlert className="size-4" />} />
        <KpiCard label={isAr ? 'متعثرة' : 'Off track'} value={live.filter(p => p.ragStatus === 'red').length} icon={<AlertOctagon className="size-4" />} />
      </Stagger>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <PillTabs<Cls> value={cls} onChange={setCls} items={[
          { key: 'all', label: isAr ? 'الكل' : 'All', count: live.length },
          ...(Object.keys(CLS_LABEL) as ProjectClassification[]).map(k => ({ key: k as Cls, label: CLS_LABEL[k as keyof typeof CLS_LABEL][lang], count: count(k) })),
        ]} />
        <PillTabs<View> value={view} onChange={pickView} size="sm" items={[
          { key: 'table', label: <LayoutList className="size-4" aria-label={isAr ? 'جدول' : 'Table'} /> },
          { key: 'gallery', label: <LayoutGrid className="size-4" aria-label={isAr ? 'معرض' : 'Gallery'} /> },
        ]} />
      </div>

      <FilterBar lang={lang} search={search} onSearch={setSearch} active={active} onClear={clear}
        placeholder={isAr ? 'اسم المشروع، الرمز، أو العميل' : 'Name, code or client'}>
        <SelectPill value={status} onChange={setStatus} label={isAr ? 'الحالة' : 'Status'} options={[
          { value: 'all', label: isAr ? 'كل الحالات' : 'All statuses' },
          ...(['active', 'planned', 'delayed', 'on_hold', 'completed'] as ProjectStatus[]).map(s => ({ value: s, label: PROJECT_STATUS[s][lang] })),
        ]} />
        <SelectPill value={rag} onChange={setRag} label={isAr ? 'الصحة' : 'Health'} options={[
          { value: 'all', label: isAr ? 'كل الصحة' : 'Any health' },
          ...(['green', 'amber', 'red'] as RAGStatus[]).map(r => ({ value: r, label: RAG[r][lang] })),
        ]} />
        {clients.length > 0 && (
          <SelectPill value={client} onChange={setClient} label={isAr ? 'العميل' : 'Client'} options={[
            { value: 'all', label: isAr ? 'كل العملاء' : 'All clients' },
            ...clients.map(c => ({ value: c.id, label: tx(c.name, lang) })),
          ]} />
        )}
      </FilterBar>

      {live.length === 0 ? (
        <Card><EmptyState lang={lang} icon={<FolderKanban className="size-6" />}
          title={isAr ? 'لا توجد مشاريع بعد' : 'No projects yet'}
          body={isAr ? 'أنشئ أول مشروع أو استورد محفظتك من ملف Excel.' : 'Create your first project or import your portfolio from Excel.'}
          action={<div className="flex gap-2"><Button href="/projects/new" icon={<Plus className="size-4" />}>{isAr ? 'مشروع جديد' : 'New project'}</Button><Button variant="secondary" href="/clients" icon={<Building2 className="size-4" />}>{isAr ? 'العملاء' : 'Clients'}</Button></div>} />
        </Card>
      ) : view === 'table' ? (
        <Rise><Card>
          <DataTable lang={lang} rows={filtered} columns={columns} rowKey={p => p.id} onRowClick={p => router.push(`/projects/${p.id}`)}
            exportName="projects" initialSort={{ key: 'rag', dir: 'asc' }}
            empty={<EmptyState lang={lang} compact title={isAr ? 'لا نتائج مطابقة' : 'No matches'} action={<Button variant="secondary" onClick={clear}>{isAr ? 'مسح الفلاتر' : 'Clear filters'}</Button>} />} />
        </Card></Rise>
      ) : (
        filtered.length === 0
          ? <Card><EmptyState lang={lang} compact title={isAr ? 'لا نتائج مطابقة' : 'No matches'} action={<Button variant="secondary" onClick={clear}>{isAr ? 'مسح الفلاتر' : 'Clear filters'}</Button>} /></Card>
          : <Stagger className="grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {filtered.map(p => <Rise key={p.id}><ProjectTile p={p} client={tx(clientMap[p.clientId ?? '']?.name, lang)} lang={lang} onOpen={() => router.push(`/projects/${p.id}`)} /></Rise>)}
            </Stagger>
      )}
    </>
  );
}

const GLYPH_BG = ['from-brand to-brand-mid', 'from-info to-violet', 'from-warn to-bad', 'from-night to-brand', 'from-violet to-info'];

function ProjectGlyph({ p }: { p: Project }) {
  const id = p.id || 'x';
  let sum = 0; for (let k = 0; k < id.length; k++) sum += id.charCodeAt(k);
  const i = sum % GLYPH_BG.length;
  const ch = (p.name?.ar || p.name?.en || '?').trim().slice(0, 1);
  return <span className={cn('grid place-items-center size-10 rounded-2xl bg-gradient-to-br text-white font-semibold shrink-0', GLYPH_BG[i])}>{ch}</span>;
}

/** Gallery tile with a status-tinted cover (ref 2) */
function ProjectTile({ p, client, lang, onOpen }: { p: Project; client: string; lang: Lang; onOpen: () => void }) {
  const isAr = lang === 'ar';
  const pct = Math.round(p.progressPercentage ?? p.completionPercentage ?? 0);
  const cover = p.ragStatus === 'red' ? 'from-bad/85 to-warn/70' : p.ragStatus === 'amber' ? 'from-warn/85 to-accent/70' : p.status === 'completed' ? 'from-night to-brand' : 'from-brand to-brand-mid';
  return (
    <motion.button type="button" onClick={onOpen} whileHover={{ y: -4 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      className="w-full text-start rounded-card bg-surface border border-line/70 shadow-card hover:shadow-lift overflow-hidden transition-shadow">
      <div className={cn('relative h-32 bg-gradient-to-br p-4 text-white', cover)}>
        <div className="absolute inset-0 hatch-light opacity-40" />
        <div className="relative flex items-start justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-white/90 text-night text-[11px]">
            <span className={cn('size-1.5 rounded-full', p.ragStatus === 'red' ? 'bg-bad' : p.ragStatus === 'amber' ? 'bg-warn' : 'bg-ok')} />
            {PROJECT_STATUS[p.status]?.[lang] ?? p.status}
          </span>
          <span className="num text-[11px] bg-black/25 rounded-full px-2 py-0.5">{p.ref}</span>
        </div>
        <div className="absolute bottom-3 start-4 end-4 font-semibold text-[15px] leading-snug line-clamp-2">{tx(p.name, lang)}</div>
      </div>
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between text-[12px] text-ink-3 gap-2">
          <span className="inline-flex items-center gap-1.5 truncate"><Building2 className="size-3.5 shrink-0" />{client || (isAr ? 'بدون عميل' : 'No client')}</span>
          <span className="inline-flex items-center gap-1.5 num shrink-0"><CalendarDays className="size-3.5" />{fmtDate(p.endDate, lang, { day: 'numeric', month: 'short' })}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-2 flex-1 rounded-full bg-surface-3 overflow-hidden"><motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: EASE }} className="h-full bg-brand rounded-full" /></div>
          <span className="num text-[12px] font-medium">{pct}%</span>
        </div>
        <div className="flex items-center justify-between">
          <StepDots total={4} current={stageOf(p)} labels={STAGES[lang]} />
          {p.budget ? <Chip size="xs">{fmtBudget(p.budget, lang)} {isAr ? 'ر.س' : 'SAR'}</Chip> : null}
        </div>
      </div>
    </motion.button>
  );
}
