'use client';

/** Approval center: what waits for a decision, and what is approved and not applied. Nothing is approved from here. */
import React from 'react';
import { ClipboardCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { listRuns } from '@/lib/optimization/client';
import { canAct, waitingForDecision, waitingToApply } from '@/lib/optimization/view';
import { AppShell } from '@/components/shell/Shell';
import { PageHeader, Card, CardHead, Rise, EmptyState, ErrorState, PageSkeleton, useLoad, type Lang } from '@/components/nq';
import { LimitNote, PAGE_ROLES, RunsTable, ViewOnlyNote } from '@/components/optimization/common';

const PAGE_TITLE = { ar: 'مركز الاعتماد', en: 'Approval center' };

export default function ApprovalsPage() {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const [state, reload] = useLoad(profile?.orgId ? () => listRuns(profile.orgId) : null, [profile?.orgId]);

  const list = (rows: Parameters<typeof RunsTable>[0]['rows'], title: string, subtitle: string, emptyTitle: string) => (
    <Rise>
      <Card className="mb-4">
        <CardHead title={title} subtitle={subtitle} />
        <RunsTable rows={rows} lang={lang} expiry empty={<EmptyState lang={lang} compact icon={<ClipboardCheck className="size-6" />} title={emptyTitle} />} />
      </Card>
    </Rise>
  );

  return (
    <AppShell pageTitle={PAGE_TITLE} requiredRoles={PAGE_ROLES}>
      <PageHeader title={PAGE_TITLE[lang]}
        subtitle={isAr ? 'الاعتماد والتطبيق خطوتان منفصلتان، وكلتاهما من صفحة التشغيل.' : 'Approving and applying are two separate steps, both taken on the run\'s page.'} />
      {profile && !canAct(profile.role) && <ViewOnlyNote lang={lang} />}
      {state.status === 'loading' && <PageSkeleton kpis={0} />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && (
        <>
          <LimitNote count={state.data.length} lang={lang} />
          {list(waitingForDecision(state.data), isAr ? 'بانتظار القرار' : 'Awaiting a decision',
            isAr ? 'نتائج وصلت ولم يُقرَّر فيها.' : 'Results that have arrived and not been decided.', isAr ? 'لا شيء ينتظر قرارًا' : 'Nothing awaits a decision')}
          {list(waitingToApply(state.data), isAr ? 'معتمدة لم تُطبّق' : 'Approved, not applied',
            isAr ? 'لم يتغيّر شيء في المشاريع بعد.' : 'Nothing has changed on any project yet.', isAr ? 'لا شيء ينتظر التطبيق' : 'Nothing waits to be applied')}
        </>
      )}
    </AppShell>
  );
}
