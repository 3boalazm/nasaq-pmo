'use client';

/**
 * Scenario manager: the runs that came from one first run, side by side. Only
 * runs with a verified selection are compared; the others are listed with their
 * state and never as numbers. Approving one does nothing to the others.
 */
import React, { useMemo } from 'react';
import Link from 'next/link';
import { Check, Minus, Plus } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { listAllProjects, listRuns } from '@/lib/optimization/client';
import { canAct, compareRuns, costOf, familyOf, type Placement } from '@/lib/optimization/view';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Card, CardHead, Button, Chip, EmptyState, ErrorState, PageSkeleton, StatusChip,
  OPTIMIZATION_RUN_STATUS, SOLVER_STATUS, cn, fmtNum, tx, useLoad, type Lang,
} from '@/components/nq';
import { LimitNote, PAGE_ROLES, Ref, ViewOnlyNote, moneyIn, runHref, runTitle } from '@/components/optimization/common';
import { LIST_LIMIT } from '@/lib/optimization/client';

const PAGE_TITLE = { ar: 'السيناريوهات', en: 'Scenarios' };

export default function ScenariosPage({ params }: { params: { runId: string } }) {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const [state, reload] = useLoad(profile?.orgId ? () => Promise.all([listRuns(profile.orgId), listAllProjects(profile.orgId)]) : null, [profile?.orgId]);
  return (
    <AppShell pageTitle={PAGE_TITLE} requiredRoles={PAGE_ROLES}>
      {state.status === 'loading' && <PageSkeleton kpis={0} />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && <Comparison runId={params.runId} runs={state.data[0]} projects={state.data[1]} lang={lang} acts={canAct(profile?.role)} />}
    </AppShell>
  );
}

const MARK: Record<Placement, { ar: string; en: string }> = {
  selected: { ar: 'مختار', en: 'Selected' },
  not_selected: { ar: 'غير مختار', en: 'Not selected' },
  not_a_candidate: { ar: 'خارج هذا التشغيل', en: 'Not in this run' },
};

function Comparison({ runId, runs, projects, lang, acts }: {
  runId: string; runs: Parameters<typeof familyOf>[0]; projects: { id: string; name?: { ar: string; en?: string }; isDeleted?: boolean }[]; lang: Lang; acts: boolean;
}) {
  const isAr = lang === 'ar';
  const family = useMemo(() => familyOf(runs, runId), [runs, runId]);
  const { columns, rows, others } = useMemo(() => compareRuns(family), [family]);
  const current = runs.find(r => r.id === runId);
  const nameOf = (id: string, ref: string) => {
    const p = projects.find(x => x.id === id);
    return !p || p.isDeleted ? (isAr ? `${ref} (لم يعد موجودًا)` : `${ref} (no longer exists)`) : tx(p.name, lang) || ref;
  };

  if (!current) {
    const message = runs.length < LIST_LIMIT ? (isAr ? 'التشغيل غير موجود.' : 'The run was not found.')
      : (isAr ? `التشغيل ليس ضمن أحدث ${fmtNum(LIST_LIMIT, lang)} تشغيل، فلا تُعرض سيناريوهاته.` : `The run is not among the newest ${LIST_LIMIT}, so its scenarios cannot be shown.`);
    return <ErrorState lang={lang} message={message} />;
  }

  return (
    <>
      <PageHeader back={runHref(runId)} title={isAr ? 'السيناريوهات' : 'Scenarios'}
        subtitle={isAr ? 'التشغيلات المنبثقة من التشغيل الأول نفسه. لكل منها لقطته ونتيجته واعتماده.' : 'Runs that came from the same first run. Each has its own snapshot, result and approval.'}
        actions={<Button href={acts ? `/optimization/new?scenario=${encodeURIComponent(runId)}` : undefined} disabled={!acts} icon={<Plus className="size-4" />}>{isAr ? 'سيناريو جديد' : 'New scenario'}</Button>} />
      {!acts && <ViewOnlyNote lang={lang} />}
      <LimitNote count={runs.length} lang={lang} />

      {columns.length === 0 ? (
        <Card><EmptyState lang={lang} title={isAr ? 'لا توجد نتائج محققة للمقارنة' : 'No verified results to compare'}
          body={isAr ? 'تُقارن التشغيلات التي لها اختيار محقق فقط.' : 'Only runs with a verified selection are compared.'} /></Card>
      ) : (
        <Card className="mb-4">
          <CardHead title={isAr ? 'المقارنة' : 'Comparison'} subtitle={isAr ? 'الفروق مظلّلة.' : 'Differences are highlighted.'} />
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full text-[13px] border-separate border-spacing-0 min-w-[560px]">
              <thead>
                <tr>
                  <th className="sticky start-0 z-10 bg-surface-2 text-start font-normal text-[12px] text-ink-3 py-2.5 px-3 rounded-s-xl min-w-[170px]" />
                  {columns.map((c, i) => (
                    <th key={c.run.id} className={cn('bg-surface-2 text-start font-normal py-2.5 px-3 min-w-[150px]', i === columns.length - 1 && 'rounded-e-xl')}>
                      <Link href={runHref(c.run.id)} className={cn('font-medium hover:text-brand', c.run.id === runId && 'text-brand')}>{runTitle(c.run, lang)}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  { k: 'state', label: isAr ? 'الحالة' : 'State', cell: (c: typeof columns[number]) => <StatusChip map={OPTIMIZATION_RUN_STATUS} value={c.run.status} lang={lang} size="xs" /> },
                  { k: 'solver', label: isAr ? 'حالة المحرك' : 'Solver', cell: (c: typeof columns[number]) => <StatusChip map={SOLVER_STATUS} value={c.run.solverStatus} lang={lang} size="xs" dot={false} /> },
                  { k: 'cap', label: isAr ? 'سقف الميزانية' : 'Budget cap', cell: (c: typeof columns[number]) => <span className="num">{moneyIn(c.snapshot.currency, lang)(c.snapshot.budget_cap_minor)}</span> },
                  { k: 'objective', label: isAr ? 'قيمة الهدف' : 'Objective', cell: (c: typeof columns[number]) => <span className="num">{c.result.objectiveValue === null ? '—' : fmtNum(c.result.objectiveValue, lang)}</span> },
                  { k: 'count', label: isAr ? 'عدد المختارة' : 'Selected', cell: (c: typeof columns[number]) => <span className="num">{fmtNum(c.result.selected.length, lang)}</span> },
                  { k: 'cost', label: isAr ? 'تكلفة المختارة' : 'Selected cost', cell: (c: typeof columns[number]) => <span className="num">{moneyIn(c.snapshot.currency, lang)(c.result.budget.selected)}</span> },
                  { k: 'slack', label: isAr ? 'المتبقي' : 'Left over', cell: (c: typeof columns[number]) => <span className="num">{moneyIn(c.snapshot.currency, lang)(c.result.budget.slack)}</span> },
                ].map(r => (
                  <tr key={r.k}>
                    <th className="sticky start-0 z-10 bg-surface text-start font-normal text-ink-3 py-2.5 px-3 border-b border-line">{r.label}</th>
                    {columns.map(c => <td key={c.run.id} className="py-2.5 px-3 border-b border-line">{r.cell(c)}</td>)}
                  </tr>
                ))}
                {rows.map(row => (
                  <tr key={row.projectId} className={row.differs ? 'bg-warn/8' : undefined}>
                    <th className={cn('sticky start-0 z-10 text-start font-normal py-2.5 px-3 border-b border-line', row.differs ? 'bg-warn/10' : 'bg-surface')}>
                      <div className="font-medium line-clamp-1">{nameOf(row.projectId, row.ref)}</div>
                      <Ref>{row.ref}</Ref>
                    </th>
                    {row.places.map((p, i) => (
                      <td key={columns[i].run.id} className="py-2.5 px-3 border-b border-line">
                        <span className={cn('inline-flex items-center gap-1.5', p === 'selected' ? 'text-ok font-medium' : 'text-ink-3')}>
                          {p === 'selected' ? <Check className="size-4" /> : <Minus className="size-4" />}{MARK[p][lang]}
                        </span>
                        <div className="num text-[11.5px] text-ink-3 mt-0.5">{moneyIn(columns[i].snapshot.currency, lang)(costOf(columns[i].snapshot, row.projectId))}</div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {others.length > 0 && (
        <Card>
          <CardHead title={isAr ? 'تشغيلات خارج المقارنة' : 'Runs left out of the comparison'} subtitle={isAr ? 'ليس لها اختيار محقق يُقارَن.' : 'They have no verified selection to compare.'} />
          <ul className="divide-y divide-line">
            {others.map(r => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <Link href={runHref(r.id)} className="font-medium hover:text-brand">{runTitle(r, lang)}</Link>
                <StatusChip map={OPTIMIZATION_RUN_STATUS} value={r.status} lang={lang} size="xs" />
                {r.solverStatus === 'INFEASIBLE' && <Chip size="xs" tone="bad">{SOLVER_STATUS.INFEASIBLE[lang]}</Chip>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
