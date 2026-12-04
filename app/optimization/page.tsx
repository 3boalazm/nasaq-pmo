'use client';

/** Decision Intelligence — overview: the latest run, and what waits for a person. */
import React from 'react';
import { Scale, ClipboardCheck, Hourglass, Plus, Layers } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { listRuns, settings } from '@/lib/optimization/client';
import type { OptimizationRun } from '@/lib/optimization/types';
import { canAct, STATE_MESSAGE, waitingForDecision, waitingToApply } from '@/lib/optimization/view';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Card, CardHead, Stagger, Rise, KpiCard, Button, StatusChip, EmptyState, ErrorState, PageSkeleton,
  OPTIMIZATION_RUN_STATUS, useLoad, type Lang,
} from '@/components/nq';
import { EngineNote, LimitNote, PAGE_ROLES, RunsTable, ViewOnlyNote, runHref, runTitle } from '@/components/optimization/common';

const PAGE_TITLE = { ar: 'ذكاء القرار', en: 'Decision Intelligence' };

export default function OptimizationOverviewPage() {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const [state, reload] = useLoad(profile?.orgId
    ? () => Promise.all([listRuns(profile.orgId), settings.get().catch(() => null)])
    : null, [profile?.orgId]);
  return (
    <AppShell pageTitle={PAGE_TITLE} requiredRoles={PAGE_ROLES}>
      {state.status === 'loading' && <PageSkeleton />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && (
        <Overview runs={state.data[0]} engineConfigured={state.data[1]?.engineConfigured ?? true} lang={lang} acts={canAct(profile?.role)} />
      )}
    </AppShell>
  );
}

function Overview({ runs, engineConfigured, lang, acts }: { runs: OptimizationRun[]; engineConfigured: boolean; lang: Lang; acts: boolean }) {
  const isAr = lang === 'ar';
  const deciding = waitingForDecision(runs);
  const applying = waitingToApply(runs);
  const latest = runs[0];
  const start = acts && engineConfigured
    ? <Button href="/optimization/new" icon={<Plus className="size-4" />}>{isAr ? 'تشغيل جديد' : 'Start a run'}</Button>
    : <Button disabled icon={<Plus className="size-4" />}>{isAr ? 'تشغيل جديد' : 'Start a run'}</Button>;

  return (
    <>
      <PageHeader title={isAr ? 'ذكاء القرار' : 'Decision Intelligence'} actions={start}
        subtitle={isAr
          ? 'اختيار محفظة المشاريع ضمن سقف ميزانية: يحسبه محرك رياضي، ويقرره ويطبقه شخص.'
          : 'Choosing a project portfolio within a budget cap: a solver computes it, a person decides and applies it.'} />
      {!acts && <ViewOnlyNote lang={lang} />}
      {!engineConfigured && <EngineNote lang={lang} />}
      <LimitNote count={runs.length} lang={lang} />

      {runs.length === 0 ? (
        <Card>
          <EmptyState lang={lang} icon={<Scale className="size-6" />} action={start}
            title={isAr ? 'لا توجد تشغيلات بعد' : 'No runs yet'}
            body={isAr
              ? 'التشغيل يأخذ لقطة من المشاريع المخططة والالتزامات القائمة، ويختار منها ما يعظّم الدرجة ضمن الميزانية. لا يتغيّر شيء في أي مشروع قبل الاعتماد ثم التطبيق.'
              : 'A run takes a snapshot of the planned projects and existing commitments and picks the set with the highest score within the budget. Nothing changes on any project until it is approved and then applied.'} />
        </Card>
      ) : (
        <>
          <Stagger className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <KpiCard tone="night" label={isAr ? 'التشغيلات' : 'Runs'} value={runs.length} icon={<Layers className="size-4" />} href="/optimization/history" />
            <KpiCard label={isAr ? 'بانتظار القرار' : 'Awaiting a decision'} value={deciding.length} icon={<Hourglass className="size-4" />} href="/optimization/approvals" />
            <KpiCard label={isAr ? 'معتمدة لم تُطبّق' : 'Approved, not applied'} value={applying.length} icon={<ClipboardCheck className="size-4" />} href="/optimization/approvals" />
          </Stagger>

          <Rise>
            <Card href={runHref(latest.id)} className="mb-4">
              <CardHead title={isAr ? 'آخر تشغيل' : 'Latest run'} subtitle={runTitle(latest, lang)}
                action={<StatusChip map={OPTIMIZATION_RUN_STATUS} value={latest.status} lang={lang} />} />
              <p className="text-[13.5px] text-ink-2">{STATE_MESSAGE[latest.status][lang]}</p>
            </Card>
          </Rise>

          {deciding.length > 0 && (
            <Rise><Card className="mb-4"><CardHead title={isAr ? 'بانتظار القرار' : 'Awaiting a decision'} /><RunsTable rows={deciding} lang={lang} expiry /></Card></Rise>
          )}
          {applying.length > 0 && (
            <Rise><Card><CardHead title={isAr ? 'معتمدة لم تُطبّق' : 'Approved, not applied'} /><RunsTable rows={applying} lang={lang} expiry /></Card></Rise>
          )}
        </>
      )}
    </>
  );
}
