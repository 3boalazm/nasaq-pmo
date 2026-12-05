'use client';

/** History: every run, filterable. Nothing is deletable. */
import React, { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { listRuns, LIST_LIMIT } from '@/lib/optimization/client';
import type { OptimizationRun } from '@/lib/optimization/types';
import { filterRuns, NO_FILTER, type HistoryFilter } from '@/lib/optimization/view';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Card, Rise, FilterBar, SelectPill, Input, EmptyState, ErrorState, PageSkeleton,
  OPTIMIZATION_RUN_STATUS, SOLVER_STATUS, fmtNum, useLoad, type Lang,
} from '@/components/nq';
import { PAGE_ROLES, RunsTable, runTitle } from '@/components/optimization/common';

const PAGE_TITLE = { ar: 'سجل التشغيلات', en: 'Run history' };

export default function HistoryPage() {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const [state, reload] = useLoad(profile?.orgId ? () => listRuns(profile.orgId) : null, [profile?.orgId]);
  return (
    <AppShell pageTitle={PAGE_TITLE} requiredRoles={PAGE_ROLES}>
      <PageHeader title={PAGE_TITLE[lang]} subtitle={lang === 'ar' ? 'كل التشغيلات. لا يُحذف منها شيء.' : 'Every run. None of them can be deleted.'} />
      {state.status === 'loading' && <PageSkeleton kpis={0} panels={1} />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && <Table runs={state.data} lang={lang} />}
    </AppShell>
  );
}

function Table({ runs, lang }: { runs: OptimizationRun[]; lang: Lang }) {
  const isAr = lang === 'ar';
  const [filter, setFilter] = useState<HistoryFilter>(NO_FILTER);
  const set = (patch: Partial<HistoryFilter>) => setFilter(f => ({ ...f, ...patch }));
  const requesters = useMemo(() => Array.from(new Map(runs.map(r => [r.requestedBy, r.requestedByName || r.requestedBy]))), [runs]);
  const parents = useMemo(() => {
    const ids = new Set(runs.map(r => r.parentRunId).filter(Boolean));
    return runs.filter(r => ids.has(r.id));
  }, [runs]);
  const rows = filterRuns(runs, filter);
  const any = isAr ? 'الكل' : 'All';

  return (
    <>
      <FilterBar lang={lang} active={Object.values(filter).filter(Boolean).length} onClear={() => setFilter(NO_FILTER)}>
        <SelectPill label={isAr ? 'الحالة' : 'State'} value={filter.status} onChange={v => set({ status: v })}
          options={[{ value: '', label: `${isAr ? 'الحالة' : 'State'}: ${any}` }, ...Object.entries(OPTIMIZATION_RUN_STATUS).map(([value, m]) => ({ value, label: m[lang] }))]} />
        <SelectPill label={isAr ? 'حالة المحرك' : 'Solver'} value={filter.solverStatus} onChange={v => set({ solverStatus: v })}
          options={[{ value: '', label: `${isAr ? 'المحرك' : 'Solver'}: ${any}` }, ...Object.entries(SOLVER_STATUS).map(([value, m]) => ({ value, label: m[lang] }))]} />
        <SelectPill label={isAr ? 'طالب التشغيل' : 'Requester'} value={filter.requestedBy} onChange={v => set({ requestedBy: v })}
          options={[{ value: '', label: `${isAr ? 'الطالب' : 'Requester'}: ${any}` }, ...requesters.map(([value, label]) => ({ value, label }))]} />
        {parents.length > 0 && (
          <SelectPill label={isAr ? 'التشغيل الأصلي' : 'Parent run'} value={filter.parentRunId} onChange={v => set({ parentRunId: v })}
            options={[{ value: '', label: `${isAr ? 'الأصل' : 'Parent'}: ${any}` }, ...parents.map(r => ({ value: r.id, label: runTitle(r, lang) }))]} />
        )}
        <Input type="date" aria-label={isAr ? 'منذ تاريخ' : 'Since date'} value={filter.from} onChange={e => set({ from: e.target.value })} className="h-10 w-44 rounded-full" />
      </FilterBar>
      <Rise>
        <Card>
          <RunsTable rows={rows} lang={lang} empty={<EmptyState lang={lang} compact icon={<History className="size-6" />}
            title={runs.length ? (isAr ? 'لا تشغيلات بهذه الفلاتر' : 'No runs match these filters') : (isAr ? 'لا توجد تشغيلات بعد' : 'No runs yet')} />} />
          {runs.length >= LIST_LIMIT && (
            <p className="text-[11.5px] text-ink-3 mt-3">
              {isAr ? `تُعرض أحدث ${fmtNum(LIST_LIMIT, lang)} تشغيل.` : `The newest ${LIST_LIMIT} runs are shown.`}
            </p>
          )}
        </Card>
      </Rise>
    </>
  );
}
