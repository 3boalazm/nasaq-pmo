'use client';

/**
 * Clients — UI v2. Refs 11/13 (client cards with health), 4 (filter bar),
 * 17 (KPI row), 7 (table). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus, Building2, LayoutGrid, LayoutList, HeartPulse, Activity, TriangleAlert, AlertOctagon, Users2,
  FolderKanban, Target, ShieldAlert, Gavel, Save,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { getClients, createClient, type CreateClientInput } from '@/lib/services/clientService';
import type { Client, ClientSector, ClientType, ClientStatus, RAGStatus } from '@/lib/types';
import { AppShell } from '@/components/shell/Shell';
import { validateClient } from '@/lib/validation/forms';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  PageHeader, Button, PillTabs, FilterBar, SelectPill, DataTable, StatusChip, Chip, Card, Stagger, Rise, CornerArrow,
  KpiCard, EmptyState, ErrorState, PageSkeleton, Modal, Field, FormGrid, Input, Select, Textarea, Alert,
  CLIENT_STATUS, RAG, tx, fmtDate, fmtNum, cn, motion, type Column, type Lang, type StatusMeta,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'العملاء', en: 'Clients' };

// ─── Option lists ────────────────────────────────────────────────────────────

const SECTOR_OPTIONS: { value: ClientSector | 'all'; ar: string; en: string }[] = [
  { value: 'all',             ar: 'جميع القطاعات',  en: 'All sectors' },
  { value: 'government',      ar: 'حكومي',          en: 'Government' },
  { value: 'semi_government', ar: 'شبه حكومي',      en: 'Semi-government' },
  { value: 'healthcare',      ar: 'الرعاية الصحية', en: 'Healthcare' },
  { value: 'education',       ar: 'التعليم',        en: 'Education' },
  { value: 'private',         ar: 'خاص',            en: 'Private' },
  { value: 'technology',      ar: 'التقنية',        en: 'Technology' },
  { value: 'energy',          ar: 'الطاقة',         en: 'Energy' },
  { value: 'finance',         ar: 'المالية',        en: 'Finance' },
  { value: 'infrastructure',  ar: 'البنية التحتية', en: 'Infrastructure' },
  { value: 'other',           ar: 'أخرى',           en: 'Other' },
];

const CLIENT_TYPES: { value: ClientType; ar: string; en: string }[] = [
  { value: 'government',      ar: 'حكومي',           en: 'Government' },
  { value: 'semi_gov',        ar: 'شبه حكومي',       en: 'Semi-government' },
  { value: 'semi_government', ar: 'شبه حكومي',       en: 'Semi-government' },
  { value: 'private',         ar: 'خاص',             en: 'Private' },
  { value: 'internal',        ar: 'داخلي',           en: 'Internal' },
  { value: 'ngo',             ar: 'منظمة غير ربحية', en: 'Non-profit' },
  { value: 'other',           ar: 'أخرى',            en: 'Other' },
];

/** Relationship health uses the shared RAG tones with relationship wording */
const HEALTH: Record<string, StatusMeta> = {
  green: { ...RAG.green, ar: 'علاقة جيدة', en: 'Healthy' },
  amber: { ...RAG.amber, ar: 'تحتاج إلى انتباه', en: 'Needs attention' },
  red:   { ...RAG.red, ar: 'علاقة حرجة', en: 'Critical' },
};

const EMPTY_FORM: CreateClientInput = {
  name: { ar: '', en: '' }, type: 'government', sector: 'other',
  status: 'draft', relationshipHealth: 'green',
  strategicPriorities: [], painPoints: [], successCriteria: [],
};

type PageState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'data'; items: Client[] };

type View = 'cards' | 'table';

function clientNameSub(c: Client, lang: Lang): string {
  if (typeof c.name === 'string') return '';
  return lang === 'ar' ? c.name.en : c.name.ar;
}
function sectorLabel(sector: string, lang: Lang): string {
  return SECTOR_OPTIONS.find(s => s.value === sector)?.[lang] ?? sector;
}
function typeLabel(type: string, lang: Lang): string {
  return CLIENT_TYPES.find(t => t.value === type)?.[lang] ?? type;
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function ClientsPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const router = useRouter();
  const lang: Lang = locale;
  const isAr = lang === 'ar';

  const [state,        setState]        = useState<PageState>({ status: 'loading' });
  const [search,       setSearch]       = useState('');
  const [sectorFilter, setSectorFilter] = useState<ClientSector | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ClientStatus | 'all'>('all');
  const [healthFilter, setHealthFilter] = useState<RAGStatus | 'all'>('all');
  const [view,         setView]         = useState<View>('cards');
  const [showCreate,   setShowCreate]   = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [form,         setForm]         = useState<CreateClientInput>(EMPTY_FORM);
  const [formError,    setFormError]    = useState('');

  const draft = useFormDraft<CreateClientInput>({
    formKey:   'client:new',
    value:     form,
    onRestore: setForm,
    open:      showCreate,
    onFound:   () => setShowCreate(true),
  });

  useEffect(() => {
    if (isLoading) return;
    if (!user || !profile) return;
    loadClients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile, isLoading]);

  async function loadClients() {
    if (!profile?.orgId) {
      setState({ status: 'error', message: isAr
        ? 'تعذّر تحميل البيانات: لم يُعثر على معرّف المؤسسة. يُرجى التواصل مع مدير النظام.'
        : 'Unable to load: the organisation ID is missing. Contact your admin.' });
      return;
    }
    setState({ status: 'loading' });
    try {
      const items = await getClients(profile.orgId);
      setState(items.length === 0 ? { status: 'empty' } : { status: 'data', items });
    } catch (e) {
      setState({ status: 'error', message: isAr
        ? 'حدث خطأ أثناء تحميل العملاء.'
        : `Failed to load clients: ${String(e)}` });
    }
  }

  const filtered = state.status === 'data'
    ? state.items.filter(c => {
        const q    = search.trim().toLowerCase();
        const name = tx(c.name, 'ar') + ' ' + tx(c.name, 'en');
        const matchSearch = !q || name.toLowerCase().includes(q);
        const matchSector = sectorFilter === 'all' || c.sector === sectorFilter;
        const matchStatus = statusFilter === 'all' || c.status === statusFilter;
        const matchHealth = healthFilter === 'all' || c.relationshipHealth === healthFilter;
        return matchSearch && matchSector && matchStatus && matchHealth;
      })
    : [];

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const nameErr = validateClient(form, isAr);
    if (nameErr) { setFormError(nameErr); return; }
    setSaving(true);
    try {
      const id = await createClient(profile!.orgId, user!.uid, form);
      void draft.clear();
      setShowCreate(false);
      setForm(EMPTY_FORM);
      router.push(`/clients/${id}`);
    } catch {
      setFormError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى.' : 'Failed to save, please retry.');
    } finally {
      setSaving(false);
    }
  }

  const activeFilters = [
    sectorFilter !== 'all', statusFilter !== 'all', healthFilter !== 'all', !!search.trim(),
  ].filter(Boolean).length;
  const clearFilters = () => { setSearch(''); setSectorFilter('all'); setStatusFilter('all'); setHealthFilter('all'); };

  const openCreate = () => { setShowCreate(true); setFormError(''); };

  const columns: Column<Client>[] = [
    {
      key: 'name', header: isAr ? 'العميل' : 'Client', sort: c => tx(c.name, lang),
      cell: c => (
        <div className="flex items-center gap-3 min-w-[220px]">
          <ClientGlyph c={c} lang={lang} />
          <div className="min-w-0">
            <div className="font-medium truncate">{tx(c.name, lang)}</div>
            {clientNameSub(c, lang) && <div className="text-[11.5px] text-ink-3 truncate">{clientNameSub(c, lang)}</div>}
          </div>
        </div>
      ),
    },
    { key: 'type', header: isAr ? 'النوع' : 'Type', hideBelow: 'md', sort: c => typeLabel(c.type, lang), cell: c => <Chip size="xs">{typeLabel(c.type, lang)}</Chip> },
    { key: 'sector', header: isAr ? 'القطاع' : 'Sector', hideBelow: 'lg', sort: c => sectorLabel(c.sector, lang), cell: c => <span className="text-ink-2">{sectorLabel(c.sector, lang)}</span> },
    { key: 'projects', header: isAr ? 'المشاريع' : 'Projects', sort: c => c.activeProjectsCount ?? 0, cell: c => <span className="num">{fmtNum(c.activeProjectsCount ?? 0, lang)}</span> },
    { key: 'risks', header: isAr ? 'المخاطر' : 'Risks', hideBelow: 'md', sort: c => c.openRisksCount ?? 0, cell: c => <span className={cn('num', (c.openRisksCount ?? 0) > 0 && 'text-bad font-medium')}>{fmtNum(c.openRisksCount ?? 0, lang)}</span> },
    { key: 'health', header: isAr ? 'صحة العلاقة' : 'Health', sort: c => ({ red: 0, amber: 1, green: 2 } as Record<string, number>)[c.relationshipHealth ?? 'green'], cell: c => <StatusChip map={HEALTH} value={c.relationshipHealth ?? 'green'} lang={lang} size="xs" /> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: c => c.status, cell: c => <StatusChip map={CLIENT_STATUS} value={c.status} lang={lang} size="xs" /> },
    { key: 'updated', header: isAr ? 'آخر تحديث' : 'Updated', hideBelow: 'lg', sort: c => new Date(c.updatedAt as unknown as string).getTime() || 0, cell: c => <span className="num text-[12.5px] text-ink-3">{fmtDate(c.updatedAt, lang)}</span> },
  ];

  const noMatches = (
    <EmptyState lang={lang} compact title={isAr ? 'لا توجد نتائج مطابقة للفلاتر المحددة' : 'No clients match the selected filters'}
      action={<Button variant="secondary" onClick={clearFilters}>{isAr ? 'مسح الفلاتر' : 'Clear filters'}</Button>} />
  );

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'العملاء' : 'Clients'}
        subtitle={isAr ? 'ملفات العملاء: الأساس الذي تُبنى عليه الأهداف والمشاريع والتقارير.' : 'Client profiles: the foundation of every goal, project and report.'}
        actions={<Button onClick={openCreate} icon={<Plus className="size-4" />}>{isAr ? 'عميل جديد' : 'New client'}</Button>}
      />

      {(isLoading || state.status === 'loading') && <PageSkeleton panels={1} />}

      {!isLoading && state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={loadClients} />}

      {!isLoading && state.status === 'empty' && (
        <Card>
          <EmptyState lang={lang} icon={<Building2 className="size-6" />}
            title={isAr ? 'لم يُضَف أي عميل بعد' : 'No clients added yet'}
            body={isAr ? 'ابدأ بإضافة أول عميل لربط الأهداف والمشاريع والتقارير به.' : 'Start by adding your first client to connect goals, projects and reports.'}
            action={<Button onClick={() => setShowCreate(true)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة أول عميل' : 'Add first client'}</Button>} />
        </Card>
      )}

      {!isLoading && state.status === 'data' && (
        <>
          <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
            <KpiCard tone="feature" label={isAr ? 'إجمالي العملاء' : 'Total clients'} value={filtered.length} icon={<Users2 className="size-4" />}
              hint={isAr ? `منهم ${fmtNum(filtered.filter(c => c.status === 'active').length, lang)} نشط` : `${filtered.filter(c => c.status === 'active').length} active`} />
            <KpiCard label={isAr ? 'علاقة جيدة' : 'Healthy'} value={filtered.filter(c => c.relationshipHealth === 'green').length} icon={<HeartPulse className="size-4" />} />
            <KpiCard label={isAr ? 'تحتاج إلى انتباه' : 'Needs attention'} value={filtered.filter(c => c.relationshipHealth === 'amber').length} icon={<TriangleAlert className="size-4" />} />
            <KpiCard label={isAr ? 'حرجة' : 'Critical'} value={filtered.filter(c => c.relationshipHealth === 'red').length} icon={<AlertOctagon className="size-4" />} />
          </Stagger>

          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <PillTabs<RAGStatus | 'all'> value={healthFilter} onChange={setHealthFilter} items={[
              { key: 'all', label: isAr ? 'الكل' : 'All', count: state.items.length },
              ...(['green', 'amber', 'red'] as RAGStatus[]).map(r => ({ key: r as RAGStatus | 'all', label: HEALTH[r][lang], count: state.items.filter(c => c.relationshipHealth === r).length })),
            ]} />
            <PillTabs<View> value={view} onChange={setView} size="sm" items={[
              { key: 'cards', label: <LayoutGrid className="size-4" aria-label={isAr ? 'بطاقات' : 'Cards'} /> },
              { key: 'table', label: <LayoutList className="size-4" aria-label={isAr ? 'جدول' : 'Table'} /> },
            ]} />
          </div>

          <FilterBar lang={lang} search={search} onSearch={setSearch} active={activeFilters} onClear={clearFilters}
            placeholder={isAr ? 'ابحث باسم العميل' : 'Search clients'}>
            <SelectPill value={sectorFilter} onChange={setSectorFilter} label={isAr ? 'القطاع' : 'Sector'}
              options={SECTOR_OPTIONS.map(s => ({ value: s.value, label: s[lang] }))} />
            <SelectPill value={statusFilter} onChange={setStatusFilter} label={isAr ? 'الحالة' : 'Status'} options={[
              { value: 'all', label: isAr ? 'جميع الحالات' : 'All statuses' },
              ...(['active', 'draft', 'on_hold', 'archived'] as ClientStatus[]).map(s => ({ value: s, label: CLIENT_STATUS[s][lang] })),
            ]} />
          </FilterBar>

          {filtered.length === 0 ? (
            <Card>{noMatches}</Card>
          ) : view === 'table' ? (
            <Rise><Card>
              <DataTable lang={lang} rows={filtered} columns={columns} rowKey={c => c.id} onRowClick={c => router.push(`/clients/${c.id}`)}
                exportName="clients" initialSort={{ key: 'health', dir: 'asc' }} empty={noMatches} />
            </Card></Rise>
          ) : (
            <Stagger className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map(client => (
                <Rise key={client.id}>
                  <ClientCard client={client} lang={lang} onClick={() => router.push(`/clients/${client.id}`)} />
                </Rise>
              ))}
            </Stagger>
          )}
        </>
      )}

      <Modal open={showCreate} onOpenChange={v => { setShowCreate(v); if (!v) setFormError(''); }} size="lg"
        title={isAr ? 'إضافة عميل جديد' : 'Add a new client'}
        subtitle={isAr ? 'يكفي الاسم بإحدى اللغتين لإنشاء الملف، ويمكن استكمال البقية لاحقًا.' : 'A name in either language is enough to create the profile; the rest can follow later.'}>
        <CreateForm lang={lang} form={form} setForm={setForm} error={formError} saving={saving} draft={draft}
          onSubmit={handleCreate} onCancel={() => { setShowCreate(false); setFormError(''); }} />
      </Modal>
    </AppShell>
  );
}

// ─── Client card ─────────────────────────────────────────────────────────────

const GLYPH_BG = ['from-brand to-brand-mid', 'from-info to-violet', 'from-warn to-bad', 'from-night to-brand', 'from-violet to-info'];

function ClientGlyph({ c, lang, size = 'md' }: { c: Client; lang: Lang; size?: 'md' | 'lg' }) {
  const id = c.id || 'x';
  let sum = 0; for (let k = 0; k < id.length; k++) sum += id.charCodeAt(k);
  const ch = (tx(c.name, lang) || '?').trim().slice(0, 1);
  return (
    <span className={cn('grid place-items-center rounded-2xl bg-gradient-to-br text-white font-semibold shrink-0', GLYPH_BG[sum % GLYPH_BG.length],
      size === 'lg' ? 'size-12 text-lg' : 'size-10')}>{ch}</span>
  );
}

function ClientCard({ client, lang, onClick }: { client: Client; lang: Lang; onClick: () => void }) {
  const isAr = lang === 'ar';
  const sub = clientNameSub(client, lang);
  const metrics = [
    { label: isAr ? 'المشاريع' : 'Projects', value: client.activeProjectsCount ?? 0, icon: <FolderKanban className="size-3.5" /> },
    { label: isAr ? 'الأهداف' : 'Goals', value: client.goalsCount ?? 0, icon: <Target className="size-3.5" /> },
    { label: isAr ? 'المخاطر' : 'Risks', value: client.openRisksCount ?? 0, icon: <ShieldAlert className="size-3.5" />, alert: 'text-bad' },
    { label: isAr ? 'القرارات' : 'Decisions', value: client.pendingDecisionsCount ?? 0, icon: <Gavel className="size-3.5" />, alert: 'text-warn' },
  ];
  return (
    <motion.button type="button" onClick={onClick} whileHover={{ y: -4 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      className="group w-full h-full text-start rounded-card bg-surface border border-line/70 shadow-card hover:shadow-lift transition-shadow p-5 flex flex-col">
      <div className="flex items-start gap-3">
        <ClientGlyph c={client} lang={lang} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[15px] leading-snug line-clamp-2">{tx(client.name, lang)}</div>
          {sub && <div className="text-[11.5px] text-ink-3 truncate mt-0.5">{sub}</div>}
        </div>
        <CornerArrow />
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mt-4">
        <StatusChip map={HEALTH} value={client.relationshipHealth ?? 'green'} lang={lang} size="xs" />
        <StatusChip map={CLIENT_STATUS} value={client.status} lang={lang} size="xs" dot={false} />
        <Chip size="xs">{typeLabel(client.type, lang)}</Chip>
      </div>
      <div className="flex items-center gap-1.5 text-[12px] text-ink-3 mt-2">
        <Building2 className="size-3.5" />{sectorLabel(client.sector, lang)}
      </div>

      <div className="grid grid-cols-4 gap-1 rounded-inner bg-surface-2 p-2.5 mt-4">
        {metrics.map((m, i) => (
          <div key={i} className={cn('text-center min-w-0', i > 0 && 'border-s border-line')}>
            <div className={cn('num text-[17px] font-medium leading-none', m.alert && m.value > 0 ? m.alert : 'text-ink')}>{fmtNum(m.value, lang)}</div>
            <div className="text-[10.5px] text-ink-3 mt-1 inline-flex items-center gap-1 truncate">{m.icon}<span className="truncate">{m.label}</span></div>
          </div>
        ))}
      </div>

      <div className="mt-auto pt-3 text-[11px] text-ink-3 text-end num">
        <Activity className="size-3 inline-block me-1 -mt-0.5" />
        {isAr ? 'آخر تحديث:' : 'Updated:'} {fmtDate(client.updatedAt, lang)}
      </div>
    </motion.button>
  );
}

// ─── Create form ─────────────────────────────────────────────────────────────

function CreateForm({ lang, form, setForm, error, saving, draft, onSubmit, onCancel }: {
  lang: Lang;
  form: CreateClientInput;
  setForm: (f: CreateClientInput) => void;
  error: string;
  saving: boolean;
  draft: FormDraft;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}) {
  const isAr = lang === 'ar';
  function toLines(items: { ar: string; en: string }[] | undefined): string {
    return (items ?? []).map(i => i.ar || i.en).join('\n');
  }
  function fromLines(text: string): { ar: string; en: string }[] {
    return text.split('\n').map((l: string) => l.trim()).filter(Boolean).map((l: string) => ({ ar: l, en: l }));
  }
  const STATUS_CREATE: ClientStatus[] = ['draft', 'active', 'on_hold'];
  const RAG_CREATE: RAGStatus[] = ['green', 'amber', 'red'];

  return (
    <>
      <DraftNotice draft={draft} />
      <form onSubmit={onSubmit} className="space-y-4">
        <FormGrid>
          <Field label={isAr ? 'الاسم بالعربية' : 'Name (Arabic)'} hint={isAr ? 'مطلوب إذا لم يُدخَل الاسم بالإنجليزية' : 'Required if no English name'}>
            <Input value={form.name.ar} dir="rtl" placeholder="مثال: وزارة الصحة"
              onChange={e => setForm({ ...form, name: { ar: e.target.value, en: form.name.en } })} />
          </Field>
          <Field label={isAr ? 'الاسم بالإنجليزية' : 'Name (English)'} hint={isAr ? 'مطلوب إذا لم يُدخَل الاسم بالعربية' : 'Required if no Arabic name'}>
            <Input value={form.name.en} dir="ltr" placeholder="e.g. Ministry of Health"
              onChange={e => setForm({ ...form, name: { ar: form.name.ar, en: e.target.value } })} />
          </Field>
        </FormGrid>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={isAr ? 'نوع العميل' : 'Client type'} required>
            <Select value={form.type} onChange={e => setForm({ ...form, type: e.target.value as ClientType })}>
              {CLIENT_TYPES.map(t => <option key={t.value} value={t.value}>{t[lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'القطاع' : 'Sector'} required>
            <Select value={form.sector} onChange={e => setForm({ ...form, sector: e.target.value as ClientSector })}>
              {SECTOR_OPTIONS.filter(s => s.value !== 'all').map(s => <option key={s.value} value={s.value}>{s[lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الحالة' : 'Status'}>
            <Select value={form.status ?? 'draft'} onChange={e => setForm({ ...form, status: e.target.value as ClientStatus })}>
              {STATUS_CREATE.map(s => <option key={s} value={s}>{CLIENT_STATUS[s][lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'صحة العلاقة' : 'Relationship health'}>
            <Select value={form.relationshipHealth ?? 'green'} onChange={e => setForm({ ...form, relationshipHealth: e.target.value as RAGStatus })}>
              {RAG_CREATE.map(r => <option key={r} value={r}>{HEALTH[r][lang]}</option>)}
            </Select>
          </Field>
        </div>

        <FormGrid cols={3}>
          <Field label={isAr ? 'الأولويات الاستراتيجية' : 'Strategic priorities'} hint={isAr ? 'سطر لكل أولوية' : 'One per line'}>
            <Textarea value={toLines(form.strategicPriorities)}
              onChange={e => setForm({ ...form, strategicPriorities: fromLines(e.target.value) })}
              placeholder={isAr ? 'رقمنة الخدمات…\nتطوير الكوادر…' : 'Digitise services…\nDevelop capabilities…'} />
          </Field>
          <Field label={isAr ? 'التحديات الرئيسية' : 'Pain points'} hint={isAr ? 'سطر لكل تحدٍّ' : 'One per line'}>
            <Textarea value={toLines(form.painPoints)}
              onChange={e => setForm({ ...form, painPoints: fromLines(e.target.value) })}
              placeholder={isAr ? 'تعدد الأنظمة…\nطول دورة الخدمة…' : 'Fragmented systems…\nSlow cycles…'} />
          </Field>
          <Field label={isAr ? 'معايير النجاح' : 'Success criteria'} hint={isAr ? 'سطر لكل معيار' : 'One per line'}>
            <Textarea value={toLines(form.successCriteria)}
              onChange={e => setForm({ ...form, successCriteria: fromLines(e.target.value) })}
              placeholder={isAr ? 'رفع رضا المستفيدين…\nخفض وقت الانتظار…' : 'Improve satisfaction…\nReduce wait time…'} />
          </Field>
        </FormGrid>

        <Field label={isAr ? 'الموقع الإلكتروني' : 'Website'}>
          <Input value={form.website ?? ''} dir="ltr" placeholder="https://…" onChange={e => setForm({ ...form, website: e.target.value })} />
        </Field>

        {error && <Alert tone="bad">{error}</Alert>}

        <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-line">
          <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
            {saving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'حفظ وفتح الملف' : 'Save & open profile')}
          </Button>
          <SaveDraftButton draft={draft} />
          <Button type="button" variant="ghost" onClick={onCancel}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
        </div>
      </form>
    </>
  );
}
