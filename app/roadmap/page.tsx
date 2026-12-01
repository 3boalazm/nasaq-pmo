'use client';

/**
 * Roadmap — UI v2. Ref 6: lime accent KPI, week strip with the selected day
 * expanded, phase legend with shares, and a side panel for the selected
 * project, on top of a quarter-by-quarter gantt. See docs/ui-v2/references.md.
 */

import React, { useMemo, useState } from 'react';
import { GanttChart, LayoutList, FolderKanban, Activity, CircleCheckBig, AlertOctagon, CalendarRange } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  PageHeader, Card, CardHead, Chip, StatusChip, PillTabs, Stagger, Rise, KpiCard, WeekStrip, Legend, StackedBar,
  DataTable, Modal, Ring, PillDots, StatStrip, EmptyState,
  PROJECT_STATUS, C, tx, cn, motion, EASE,
  type Column, type Lang, type Tone,
} from '@/components/nq';

/* ─── Page title ─────────────────────────────────────────────────── */
const PAGE_TITLE = { ar: 'الخارطة الزمنية', en: 'Project roadmap' };

/* ─── Quarters ───────────────────────────────────────────────────── */
const QUARTERS = [
  'Q1 2025', 'Q2 2025', 'Q3 2025', 'Q4 2025',
  'Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026',
];

/* Approximate current quarter index */
const now         = new Date();
const currentYear = now.getFullYear();
const currentQ    = Math.floor(now.getMonth() / 3) + 1;
const CURRENT_QTR_IDX = QUARTERS.findIndex(
  q => q === `Q${currentQ} ${currentYear}`
);

/* ─── Roadmap items (built-in sample set, unchanged) ─────────────── */
interface RoadmapItem {
  id:         string;
  name:       { ar: string; en: string };
  start:      number;   /* quarter index (0-based) */
  end:        number;
  status:     string;
  completion: number;   /* 0–100 */
}

const PROJECTS: RoadmapItem[] = [
  { id: 'P01', name: { ar: 'منصة الخدمات الرقمية الموحدة', en: 'Unified digital services platform' }, start: 0, end: 5, status: 'active',    completion: 72  },
  { id: 'P02', name: { ar: 'نظام إدارة الهوية الرقمية',    en: 'Digital identity management system' }, start: 1, end: 4, status: 'active',    completion: 45  },
  { id: 'P03', name: { ar: 'بوابة الحوكمة الإلكترونية',    en: 'E-governance portal' },                start: 0, end: 2, status: 'completed', completion: 100 },
  { id: 'P04', name: { ar: 'تحليل البيانات الحكومية',       en: 'Government data analytics' },          start: 2, end: 6, status: 'delayed',   completion: 30  },
  { id: 'P05', name: { ar: 'نظام إدارة الموارد البشرية',   en: 'HR management system' },               start: 1, end: 3, status: 'on_hold',   completion: 60  },
  { id: 'P06', name: { ar: 'تكامل الأنظمة المالية',        en: 'Financial systems integration' },      start: 3, end: 7, status: 'planned',   completion: 20  },
];

const LEGEND_STATUSES = ['active', 'completed', 'delayed', 'on_hold', 'planned'] as const;

/* Status tone → Tailwind classes (full literals so Tailwind keeps them) */
const BAR: Record<Tone, { track: string; fill: string; text: string; dot: string }> = {
  ok:      { track: 'bg-ok/12 border-ok/30',         fill: 'bg-ok/70',      text: 'text-ok',     dot: 'bg-ok' },
  info:    { track: 'bg-info/12 border-info/30',     fill: 'bg-info/70',    text: 'text-info',   dot: 'bg-info' },
  warn:    { track: 'bg-warn/14 border-warn/35',     fill: 'bg-warn/70',    text: 'text-warn',   dot: 'bg-warn' },
  bad:     { track: 'bg-bad/12 border-bad/30',       fill: 'bg-bad/70',     text: 'text-bad',    dot: 'bg-bad' },
  brand:   { track: 'bg-brand-soft border-brand/30', fill: 'bg-brand/80',   text: 'text-brand',  dot: 'bg-brand' },
  violet:  { track: 'bg-violet/12 border-violet/30', fill: 'bg-violet/70',  text: 'text-violet', dot: 'bg-violet' },
  neutral: { track: 'bg-surface-3 border-line-strong', fill: 'bg-ink-3/60', text: 'text-ink-2', dot: 'bg-ink-3' },
  accent:  { track: 'bg-accent/40 border-accent',    fill: 'bg-accent',     text: 'text-accent-ink', dot: 'bg-accent' },
  dark:    { track: 'bg-night/15 border-night/30',   fill: 'bg-night/80',   text: 'text-ink',    dot: 'bg-night' },
};
const TONE_COLOR: Record<Tone, string> = {
  ok: C.ok, info: C.info, warn: C.warn, bad: C.bad, brand: C.brand, violet: C.violet, neutral: C.ink3, accent: C.accent, dark: C.night,
};
const toneOf = (status: string): Tone => PROJECT_STATUS[status]?.tone ?? 'neutral';

const NAME_COL_W = 260;

/* Cumulative completion reached by the end of quarter `qi` (same rule as before) */
function cellFrac(item: RoadmapItem, qi: number) {
  if (qi < item.start || qi > item.end) return 0;
  const rangeLen = item.end - item.start + 1;
  return Math.max(0, Math.min(1, (item.completion / 100) * ((qi - item.start + 1) / rangeLen)));
}

function quarterLabel(q: string, lang: Lang) {
  if (lang === 'en') return q;
  const [k, y] = q.split(' ');
  return `${{ Q1: 'الربع الأول', Q2: 'الربع الثاني', Q3: 'الربع الثالث', Q4: 'الربع الرابع' }[k] ?? k} ${Number(y).toLocaleString('ar-EG-u-nu-latn', { useGrouping: false })}`;
}

/* ─── Page ───────────────────────────────────────────────────────── */

export default function RoadmapPage() {
  const { locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const [view, setView] = useState<'gantt' | 'list'>('gantt');
  const [openId, setOpenId] = useState<string | null>(null);

  /* Stats */
  const activeCount    = PROJECTS.filter(p => p.status === 'active').length;
  const completedCount = PROJECTS.filter(p => p.status === 'completed').length;
  const delayedCount   = PROJECTS.filter(p => p.status === 'delayed').length;

  /* Week strip: the current week, today selected */
  const week = useMemo(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const start = new Date(t); start.setDate(t.getDate() - t.getDay());
    return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, []);
  const [day, setDay] = useState(() => new Date().getDay());
  const runningIn = (d: Date) => {
    const qi = QUARTERS.indexOf(`Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`);
    return { qi, items: qi < 0 ? [] : PROJECTS.filter(p => qi >= p.start && qi <= p.end) };
  };

  const open = PROJECTS.find(p => p.id === openId) ?? null;

  const columns: Column<RoadmapItem>[] = [
    { key: 'id', header: isAr ? 'المعرّف' : 'ID', sort: p => p.id, width: '80px', cell: p => <span className="num text-[12px] text-ink-3 bg-surface-2 rounded-md px-1.5 py-0.5">{p.id}</span> },
    { key: 'name', header: isAr ? 'المشروع' : 'Project', sort: p => tx(p.name, lang), cell: p => <span className="font-medium truncate block max-w-[300px]">{tx(p.name, lang)}</span> },
    { key: 'start', header: isAr ? 'البداية' : 'Start', sort: p => p.start, hideBelow: 'md', cell: p => <span className="num text-ink-2 whitespace-nowrap">{quarterLabel(QUARTERS[p.start], lang)}</span> },
    { key: 'end', header: isAr ? 'النهاية' : 'End', sort: p => p.end, hideBelow: 'md', cell: p => <span className="num text-ink-2 whitespace-nowrap">{quarterLabel(QUARTERS[p.end], lang)}</span> },
    { key: 'dur', header: isAr ? 'المدة (أرباع)' : 'Duration (qtrs)', sort: p => p.end - p.start + 1, hideBelow: 'lg', className: 'text-center',
      cell: p => <span className="num inline-grid place-items-center min-w-8 h-7 px-2 rounded-lg bg-surface-2 font-medium">{p.end - p.start + 1}</span> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: p => p.status, cell: p => <StatusChip map={PROJECT_STATUS} value={p.status} lang={lang} size="xs" /> },
    { key: 'pct', header: isAr ? 'الإنجاز' : 'Completion', sort: p => p.completion,
      cell: p => (
        <div className="flex items-center gap-2 min-w-[130px]">
          <div className="h-1.5 flex-1 rounded-full bg-surface-3 overflow-hidden">
            <motion.div initial={{ width: 0 }} animate={{ width: `${p.completion}%` }} transition={{ duration: 0.8, ease: EASE }} className={cn('h-full rounded-full', BAR[toneOf(p.status)].dot)} />
          </div>
          <span className={cn('num text-[12px] font-medium w-9 text-end', BAR[toneOf(p.status)].text)}>{p.completion}%</span>
        </div>
      ) },
  ];

  return (
    <AppShell pageTitle={PAGE_TITLE} wide>
      <PageHeader
        title={PAGE_TITLE[lang]}
        subtitle={isAr
          ? `جدول المشاريع على مستوى الأرباع · ${quarterLabel(QUARTERS[0], lang)} إلى ${quarterLabel(QUARTERS[QUARTERS.length - 1], lang)}`
          : `Projects on a quarterly timeline · ${QUARTERS[0]} to ${QUARTERS[QUARTERS.length - 1]}`}
        actions={
          <PillTabs<'gantt' | 'list'> value={view} onChange={setView} items={[
            { key: 'gantt', label: isAr ? 'مخطط جانت' : 'Gantt', icon: <GanttChart className="size-4" /> },
            { key: 'list', label: isAr ? 'قائمة' : 'List', icon: <LayoutList className="size-4" /> },
          ]} />
        }
      />

      {/* KPIs (ref 6 — lime accent first) */}
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <KpiCard tone="accent" label={isAr ? 'إجمالي المشاريع' : 'All projects'} value={PROJECTS.length} icon={<FolderKanban className="size-4" />}
          hint={isAr ? '٢٠٢٥ — ٢٠٢٦' : '2025 — 2026'} />
        <KpiCard label={isAr ? 'نشطة' : 'Active'} value={activeCount} icon={<Activity className="size-4" />} />
        <KpiCard label={isAr ? 'مكتملة' : 'Completed'} value={completedCount} icon={<CircleCheckBig className="size-4" />} />
        <KpiCard tone={delayedCount > 0 ? 'night' : 'default'} label={isAr ? 'متأخرة' : 'Delayed'} value={delayedCount} icon={<AlertOctagon className="size-4" />} />
      </Stagger>

      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-5">
        {/* Week strip (ref 6) */}
        <Rise className="xl:col-span-7 min-w-0">
          <Card className="h-full">
            <CardHead icon={<CalendarRange className="size-4" />} title={isAr ? 'هذا الأسبوع' : 'This week'}
              subtitle={isAr ? 'المشاريع الجارية في ربع اليوم المحدد' : 'Projects running in the selected day’s quarter'} />
            <WeekStrip days={week} selected={day} onSelect={setDay} lang={lang}
              renderSelected={d => {
                const r = runningIn(d);
                return (
                  <span className="leading-tight">
                    <span className="block font-semibold">{r.qi >= 0 ? quarterLabel(QUARTERS[r.qi], lang) : (isAr ? 'خارج الخارطة' : 'Off the roadmap')}</span>
                    <span className="block opacity-75">{isAr ? `${r.items.length.toLocaleString('ar-EG-u-nu-latn')} مشاريع جارية` : `${r.items.length} running`}</span>
                  </span>
                );
              }} />
            <div className="flex flex-wrap gap-1.5 mt-4">
              {runningIn(week[day] ?? new Date()).items.map(p => (
                <button key={p.id} type="button" onClick={() => setOpenId(p.id)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface-2 border border-line text-[12px] text-ink-2 hover:border-brand hover:text-brand transition-colors">
                  <span className={cn('size-1.5 rounded-full', BAR[toneOf(p.status)].dot)} />{tx(p.name, lang)}
                </button>
              ))}
              {runningIn(week[day] ?? new Date()).items.length === 0 && <span className="text-[12px] text-ink-3">{isAr ? 'لا مشاريع جارية في هذا الربع' : 'No projects running in this quarter'}</span>}
            </div>
          </Card>
        </Rise>

        {/* Phase legend with shares (ref 6) */}
        <Rise className="xl:col-span-5 min-w-0">
          <Card className="h-full">
            <CardHead title={isAr ? 'توزيع المشاريع حسب الحالة' : 'Projects by status'} subtitle={isAr ? 'حصة كل حالة من المحفظة' : 'Each status’s share of the portfolio'} />
            <StackedBar segments={LEGEND_STATUSES.map(s => ({ value: PROJECTS.filter(p => p.status === s).length, color: TONE_COLOR[toneOf(s)], label: PROJECT_STATUS[s][lang] }))} />
            <Legend className="mt-4" items={LEGEND_STATUSES.map(s => ({
              label: PROJECT_STATUS[s][lang], color: TONE_COLOR[toneOf(s)],
              value: `${Math.round((PROJECTS.filter(p => p.status === s).length / Math.max(1, PROJECTS.length)) * 100)}%`,
            }))} />
          </Card>
        </Rise>
      </Stagger>

      {/* ── Gantt view ── */}
      {view === 'gantt' && (
        <Rise>
          <Card>
            <CardHead title={PAGE_TITLE[lang]} subtitle={`${quarterLabel(QUARTERS[0], lang)} ${isAr ? '←' : '→'} ${quarterLabel(QUARTERS[QUARTERS.length - 1], lang)}`}
              action={CURRENT_QTR_IDX >= 0 ? <Chip tone="accent" size="xs">{isAr ? 'الربع الحالي:' : 'Current quarter:'} {quarterLabel(QUARTERS[CURRENT_QTR_IDX], lang)}</Chip> : undefined} />
            {PROJECTS.length === 0 ? (
              <EmptyState lang={lang} icon={<GanttChart className="size-6" />} title={isAr ? 'لا توجد مشاريع لعرضها' : 'No projects to display'} />
            ) : (
              <div className="overflow-x-auto -mx-1 px-1 pb-1">
                <div style={{ minWidth: NAME_COL_W + QUARTERS.length * 88 }}>
                  {/* Header */}
                  <div className="grid sticky top-0 z-[2] bg-surface pb-2 mb-2 border-b border-line" style={{ gridTemplateColumns: `${NAME_COL_W}px repeat(${QUARTERS.length}, minmax(0,1fr))` }}>
                    <div className="px-3 py-1.5 text-[11.5px] text-ink-3">{isAr ? 'المشروع' : 'Project'}</div>
                    {QUARTERS.map((q, i) => {
                      const [k, y] = q.split(' ');
                      const cur = i === CURRENT_QTR_IDX;
                      return (
                        <div key={q} className={cn('mx-0.5 rounded-xl text-center py-1.5', cur ? 'bg-accent text-accent-ink' : 'text-ink-2')}>
                          <div className={cn('text-[12px] num', cur ? 'font-semibold' : 'font-medium')}>{k}</div>
                          <div className={cn('text-[10px] num', cur ? 'text-accent-ink/70' : 'text-ink-3')}>{y}</div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Rows */}
                  <div className="space-y-1">
                    {PROJECTS.map((p, ri) => {
                      const tone = toneOf(p.status);
                      return (
                        <motion.button key={p.id} type="button" onClick={() => setOpenId(p.id)}
                          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE, delay: ri * 0.04 }}
                          className="grid w-full text-start rounded-2xl hover:bg-surface-2 transition-colors"
                          style={{ gridTemplateColumns: `${NAME_COL_W}px repeat(${QUARTERS.length}, minmax(0,1fr))` }}>
                          {/* Name column */}
                          <div className="flex items-center gap-2.5 px-3 py-2.5 min-w-0 border-e border-line" style={{ gridRow: 1, gridColumn: 1 }}>
                            <span className={cn('size-2 rounded-full shrink-0 ring-4 ring-surface-2', BAR[tone].dot)} />
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-medium truncate">{tx(p.name, lang)}</div>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className="num text-[10.5px] text-ink-3">{p.id}</span>
                                <StatusChip map={PROJECT_STATUS} value={p.status} lang={lang} size="xs" dot={false} />
                              </div>
                            </div>
                            <span className={cn('num text-[12px] font-semibold shrink-0', BAR[tone].text)}>{p.completion}%</span>
                          </div>

                          {/* Current-quarter column tint */}
                          {CURRENT_QTR_IDX >= 0 && (
                            <span aria-hidden className="mx-0.5 rounded-xl bg-accent/15" style={{ gridRow: 1, gridColumn: CURRENT_QTR_IDX + 2 }} />
                          )}

                          {/* Bar spanning start → end */}
                          <span className="relative z-[1] self-center py-1.5 px-0.5" style={{ gridRow: 1, gridColumn: `${p.start + 2} / ${p.end + 3}` }}
                            title={`${QUARTERS[p.start]} → ${QUARTERS[p.end]} · ${p.completion}%`}>
                            <span className={cn('relative block h-8 rounded-full border overflow-hidden', BAR[tone].track)}>
                              <motion.span className={cn('absolute inset-y-0 start-0 rounded-full', BAR[tone].fill)}
                                initial={{ width: 0 }} animate={{ width: `${p.completion}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.15 + ri * 0.05 }} />
                              <span className={cn('relative z-[1] flex h-full items-center px-3 text-[11px] font-semibold num', p.completion >= 50 ? 'text-white' : BAR[tone].text)}>
                                {p.completion}%
                              </span>
                            </span>
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Legend */}
                  <div className="flex flex-wrap items-center gap-3 mt-5 pt-4 border-t border-line">
                    <span className="text-[11.5px] font-medium text-ink-3">{isAr ? 'الدلالات' : 'Legend'}</span>
                    <Legend items={LEGEND_STATUSES.map(s => ({ label: PROJECT_STATUS[s][lang], color: TONE_COLOR[toneOf(s)] }))} />
                  </div>
                </div>
              </div>
            )}
          </Card>
        </Rise>
      )}

      {/* ── List view ── */}
      {view === 'list' && (
        <Rise>
          <Card>
            <DataTable lang={lang} rows={PROJECTS} columns={columns} rowKey={p => p.id} onRowClick={p => setOpenId(p.id)}
              empty={<EmptyState lang={lang} compact title={isAr ? 'لا توجد مشاريع لعرضها' : 'No projects to display'} />} />
          </Card>
        </Rise>
      )}

      {/* ── Side panel for the selected project (ref 6) ── */}
      <Modal side open={!!open} onOpenChange={v => { if (!v) setOpenId(null); }}
        title={open ? tx(open.name, lang) : ''}
        subtitle={open ? `${open.id} · ${quarterLabel(QUARTERS[open.start], lang)} — ${quarterLabel(QUARTERS[open.end], lang)}` : undefined}>
        {open && (() => {
          const tone = toneOf(open.status);
          const dur = open.end - open.start + 1;
          const elapsed = CURRENT_QTR_IDX < 0 ? 0 : Math.max(0, Math.min(dur, CURRENT_QTR_IDX - open.start + 1));
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip map={PROJECT_STATUS} value={open.status} lang={lang} />
                {open.start <= CURRENT_QTR_IDX && CURRENT_QTR_IDX <= open.end && <Chip tone="accent" size="xs">{isAr ? 'جارٍ هذا الربع' : 'Running this quarter'}</Chip>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-inner bg-surface-2 p-4 flex items-center gap-4">
                  <Ring value={open.completion} size={64} stroke={7} color={TONE_COLOR[tone]} />
                  <div>
                    <div className="text-[11.5px] text-ink-3">{isAr ? 'الإنجاز' : 'Completion'}</div>
                    <div className="num text-[40px] leading-none font-light mt-1">{open.completion}<span className="text-xl text-ink-3">%</span></div>
                  </div>
                </div>
                <div className="rounded-inner bg-night text-white p-4">
                  <div className="text-[11.5px] text-white/60">{isAr ? 'المدة' : 'Duration'}</div>
                  <div className="num text-[40px] leading-none font-light mt-1">{dur}</div>
                  <div className="text-[11.5px] text-white/60 mt-1">{isAr ? 'أرباع' : 'quarters'}</div>
                </div>
              </div>

              <StatStrip items={[
                { label: isAr ? 'البداية' : 'Start', value: quarterLabel(QUARTERS[open.start], lang) },
                { label: isAr ? 'النهاية' : 'End', value: quarterLabel(QUARTERS[open.end], lang) },
              ]} />

              <div>
                <div className="flex items-center justify-between text-[12px] mb-2">
                  <span className="text-ink-2 font-medium">{isAr ? 'الأرباع المنقضية' : 'Quarters elapsed'}</span>
                  <span className="num text-ink-3">{elapsed}/{dur}</span>
                </div>
                <PillDots total={dur} done={elapsed} />
              </div>

              <div>
                <div className="text-[12px] text-ink-2 font-medium mb-2">{isAr ? 'التقدم التراكمي بنهاية كل ربع' : 'Cumulative progress by quarter end'}</div>
                <ul className="space-y-2">
                  {QUARTERS.slice(open.start, open.end + 1).map((q, i) => {
                    const qi = open.start + i;
                    const frac = cellFrac(open, qi);
                    return (
                      <li key={q} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2', qi === CURRENT_QTR_IDX ? 'bg-accent/40' : 'bg-surface-2')}>
                        <span className="w-28 shrink-0 text-[12px] num">{quarterLabel(q, lang)}</span>
                        <div className="h-2 flex-1 rounded-full bg-surface-3 overflow-hidden">
                          <motion.div initial={{ width: 0 }} animate={{ width: `${frac * 100}%` }} transition={{ duration: 0.7, ease: EASE, delay: i * 0.05 }} className={cn('h-full rounded-full', BAR[tone].dot)} />
                        </div>
                        <span className="num text-[12px] w-10 text-end">{Math.round(frac * 100)}%</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          );
        })()}
      </Modal>
    </AppShell>
  );
}
