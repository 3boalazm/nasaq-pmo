'use client';

/**
 * Risks — UI v2. Refs 9 (type × month heat grid), 14 (KPIs with trend bars),
 * 2 (mini stats), 17 (register table with tabs). See docs/ui-v2/references.md.
 */

import React, { useMemo, useState } from 'react';
import { ShieldAlert, Flame, TriangleAlert, CircleDot } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { useAuth } from '@/lib/auth/AuthContext';
import { fetchRisks } from '@/lib/services/pmoServices';
import type { Risk, RiskStatus } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Stagger, Rise, KpiCard, MicroBars, HeatGrid, PillTabs, DataTable, StatusChip, Chip,
  EmptyState, ErrorState, PageSkeleton, MiniStat, Legend, C, PRIORITY, RISK_STATUS, RISK_TYPE, tx, toDate, fmtNum, cn, useLoad,
  motion, EASE, type Column, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'إدارة المخاطر', en: 'Risk management' };

export default function RisksPage() {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const [state, reload] = useLoad(profile?.orgId ? () => fetchRisks(profile.orgId) : null, [profile?.orgId]);
  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {state.status === 'loading' && <PageSkeleton />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && <RisksView risks={state.data} lang={lang} />}
    </AppShell>
  );
}

/** counts per month for the last n months */
function monthly(risks: Risk[], n = 6) {
  const now = new Date();
  const starts = Array.from({ length: n }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1));
  return (pick: (r: Risk) => boolean) => starts.map((s, i) => {
    const e = starts[i + 1] ?? new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return risks.filter(r => { const d = toDate(r.createdAt); return d && d >= s && d < e && pick(r); }).length;
  });
}

function RisksView({ risks, lang }: { risks: Risk[]; lang: Lang }) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<'all' | RiskStatus>('open');

  const open = risks.filter(r => r.status === 'open');
  const critical = risks.filter(r => r.riskLevel === 'critical');
  const high = risks.filter(r => r.riskLevel === 'high');
  const per = monthly(risks);
  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i));
    return d.toLocaleDateString(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'short' });
  }), [isAr]);

  const types = Object.keys(RISK_TYPE);
  const heat = types.map(t => ({ label: RISK_TYPE[t][lang], values: per(r => r.type === t) })).filter(r => r.values.some(Boolean));

  const rows = tab === 'all' ? risks : risks.filter(r => r.status === tab);
  const columns: Column<Risk>[] = [
    {
      key: 'score', header: isAr ? 'الدرجة' : 'Score', sort: r => r.score, width: '72px',
      cell: r => (
        <span className={cn('grid place-items-center size-9 rounded-xl num text-[13px] font-semibold',
          r.riskLevel === 'critical' ? 'bg-bad text-white' : r.riskLevel === 'high' ? 'bg-warn/20 text-warn' : r.riskLevel === 'medium' ? 'bg-info/12 text-info' : 'bg-surface-3 text-ink-2')}>{r.score}</span>
      ),
    },
    {
      key: 'desc', header: isAr ? 'الخطر' : 'Risk', sort: r => tx(r.description, lang),
      cell: r => (
        <div className="min-w-[240px]">
          <div className="font-medium line-clamp-1">{r.title || tx(r.description, lang)}</div>
          <div className="text-[11.5px] text-ink-3 num">{r.ref} · {r.owner || '—'}</div>
        </div>
      ),
    },
    { key: 'type', header: isAr ? 'النوع' : 'Type', hideBelow: 'md', sort: r => r.type, cell: r => <StatusChip map={RISK_TYPE} value={r.type} lang={lang} size="xs" dot={false} /> },
    { key: 'pi', header: isAr ? 'احتمال × أثر' : 'P × I', hideBelow: 'lg', cell: r => <span className="num text-ink-2">{r.probability} × {r.impact}</span> },
    { key: 'level', header: isAr ? 'المستوى' : 'Level', sort: r => ({ critical: 0, high: 1, medium: 2, low: 3 } as Record<string, number>)[r.riskLevel], cell: r => <StatusChip map={PRIORITY} value={r.riskLevel} lang={lang} size="xs" /> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: r => r.status, cell: r => <StatusChip map={RISK_STATUS} value={r.status} lang={lang} size="xs" /> },
  ];

  return (
    <>
      <PageHeader title={isAr ? 'المخاطر' : 'Risks'} subtitle={isAr ? 'سجل المخاطر ومصفوفة التقييم واتجاهها خلال ستة أشهر.' : 'The risk register, the assessment matrix and the six-month trend.'} />

      {risks.length === 0 ? (
        <Card><EmptyState lang={lang} icon={<ShieldAlert className="size-6" />} title={isAr ? 'لا توجد مخاطر مسجلة' : 'No risks recorded'} body={isAr ? 'تُضاف المخاطر من صفحة كل مشروع.' : 'Risks are added from each project page.'} /></Card>
      ) : (
        <>
          {/* KPIs with trend bars (ref 14) */}
          <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
            <KpiCard tone="night" label={isAr ? 'إجمالي المخاطر' : 'All risks'} value={risks.length} icon={<ShieldAlert className="size-4" />}
              foot={<MicroBars data={per(() => true)} color="rgb(var(--accent))" />} />
            <KpiCard label={isAr ? 'مفتوحة' : 'Open'} value={open.length} icon={<CircleDot className="size-4" />} foot={<MicroBars data={per(r => r.status === 'open')} color={C.warn} />} />
            <KpiCard label={isAr ? 'حرجة' : 'Critical'} value={critical.length} icon={<Flame className="size-4" />} foot={<MicroBars data={per(r => r.riskLevel === 'critical')} color={C.bad} />} />
            <KpiCard label={isAr ? 'عالية' : 'High'} value={high.length} icon={<TriangleAlert className="size-4" />} foot={<MicroBars data={per(r => r.riskLevel === 'high')} color={C.warn} />} />
          </Stagger>

          <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-4">
            <Rise className="xl:col-span-5">
              <Card className="h-full">
                <CardHead title={isAr ? 'مصفوفة التقييم' : 'Assessment matrix'} subtitle={isAr ? 'الاحتمال × الأثر للمخاطر المفتوحة' : 'Probability × impact of open risks'} />
                <Matrix risks={open} lang={lang} />
              </Card>
            </Rise>
            <Rise className="xl:col-span-7">
              <Card className="h-full">
                <CardHead title={isAr ? 'المخاطر حسب النوع والشهر' : 'Risks by type and month'} subtitle={isAr ? 'عدد المخاطر المسجلة' : 'Number of risks raised'} />
                {heat.length ? <HeatGrid rows={heat} cols={months} /> : <EmptyState lang={lang} compact title={isAr ? 'لا مخاطر خلال ستة أشهر' : 'None in six months'} />}
                <div className="grid grid-cols-3 gap-2 mt-4">
                  <MiniStat label={isAr ? 'تمت معالجتها' : 'Mitigated'} value={fmtNum(risks.filter(r => r.status === 'mitigated').length, lang)} tone="warn" />
                  <MiniStat label={isAr ? 'مقبولة' : 'Accepted'} value={fmtNum(risks.filter(r => r.status === 'accepted').length, lang)} tone="info" />
                  <MiniStat label={isAr ? 'مغلقة' : 'Closed'} value={fmtNum(risks.filter(r => r.status === 'closed').length, lang)} tone="ok" />
                </div>
              </Card>
            </Rise>
          </Stagger>

          <Rise>
            <Card>
              <CardHead title={isAr ? 'سجل المخاطر' : 'Risk register'} action={
                <PillTabs<'all' | RiskStatus> size="sm" value={tab} onChange={setTab} items={[
                  { key: 'open', label: RISK_STATUS.open[lang], count: open.length },
                  { key: 'mitigated', label: RISK_STATUS.mitigated[lang] },
                  { key: 'closed', label: RISK_STATUS.closed[lang] },
                  { key: 'all', label: isAr ? 'الكل' : 'All', count: risks.length },
                ]} />
              } />
              <DataTable lang={lang} rows={rows} columns={columns} rowKey={r => r.id} initialSort={{ key: 'score', dir: 'desc' }} exportName="risks"
                empty={<EmptyState lang={lang} compact title={isAr ? 'لا مخاطر في هذا التبويب' : 'Nothing in this tab'} />} />
            </Card>
          </Rise>
        </>
      )}
    </>
  );
}

/** 5×5 probability × impact grid; cell color by score band, count in each cell */
function Matrix({ risks, lang }: { risks: Risk[]; lang: Lang }) {
  const isAr = lang === 'ar';
  const band = (s: number) => (s >= 15 ? 'bg-bad/85 text-white' : s >= 9 ? 'bg-warn/70 text-white' : s >= 4 ? 'bg-accent/70 text-accent-ink' : 'bg-brand-soft text-brand');
  return (
    <div>
      <div className="flex gap-2" dir="ltr">
        <div className="flex flex-col justify-between py-1 text-[10.5px] text-ink-3 num">{[5, 4, 3, 2, 1].map(n => <span key={n} className="h-12 grid place-items-center">{n}</span>)}</div>
        <div className="flex-1 grid grid-cols-5 gap-1.5">
          {[5, 4, 3, 2, 1].flatMap(p => [1, 2, 3, 4, 5].map(i => {
            const n = risks.filter(r => Math.round(r.probability) === p && Math.round(r.impact) === i).length;
            return (
              <motion.div key={`${p}-${i}`} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3, ease: EASE, delay: (5 - p) * 0.04 + i * 0.02 }}
                className={cn('h-12 rounded-xl grid place-items-center', band(p * i), n === 0 && 'opacity-45')}
                title={`${isAr ? 'احتمال' : 'P'} ${p} × ${isAr ? 'أثر' : 'I'} ${i}`}>
                {n > 0 && <span className="num text-[15px] font-semibold">{n}</span>}
              </motion.div>
            );
          }))}
        </div>
      </div>
      <div className="flex justify-between ps-6 mt-1.5 text-[10.5px] text-ink-3 num" dir="ltr">{[1, 2, 3, 4, 5].map(n => <span key={n} className="flex-1 text-center">{n}</span>)}</div>
      <div className="flex flex-wrap justify-between items-center gap-2 mt-3">
        <span className="text-[11px] text-ink-3">{isAr ? '↑ الاحتمال · الأثر →' : '↑ Probability · Impact →'}</span>
        <Legend items={[{ label: isAr ? 'منخفض' : 'Low', color: 'rgb(var(--brand-soft))' }, { label: isAr ? 'متوسط' : 'Medium', color: 'rgb(var(--accent))' }, { label: isAr ? 'عالي' : 'High', color: C.warn }, { label: isAr ? 'حرج' : 'Critical', color: C.bad }]} />
      </div>
      {risks.length === 0 && <Chip className="mt-3" tone="ok">{isAr ? 'لا مخاطر مفتوحة' : 'No open risks'}</Chip>}
    </div>
  );
}
