'use client';

/**
 * One run: its state, its verified result, the decision on it, and what may be
 * done next. Reading a run that is not finished asks the engine what it holds
 * (the API route does that), so the page re-reads while a run is in flight and
 * when the tab regains focus.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GitCompareArrows, RefreshCw } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { ApiError, errorCode, listAllProjects, runs as runApi, type RunView } from '@/lib/optimization/client';
import type { OptimizationRun } from '@/lib/optimization/types';
import {
  actionsFor, canAct, engineNotice, EXPIRED_SENTENCE, failureSentence, noResponse, readResult, STATE_MESSAGE, type RunAction,
} from '@/lib/optimization/view';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Card, CardHead, Button, Alert, Spinner, StatusChip, ErrorState, PageSkeleton,
  OPTIMIZATION_RUN_STATUS, SOLVER_STATUS, fmtDate, fmtNum, relDays, useLoad, type Lang,
} from '@/components/nq';
import {
  ApiAlert, PAGE_ROLES, ViewOnlyNote, runTitle, useProjectLabels,
} from '@/components/optimization/common';
import { InfeasibleView, ResultView, SnapshotInfo } from '@/components/optimization/ResultView';
import { ReadinessList } from '@/components/optimization/Readiness';
import { ApplyModal, ConfirmModal, DecisionModal, type Dialog, type Freshness } from '@/components/optimization/Dialogs';

const PAGE_TITLE = { ar: 'نتيجة التشغيل', en: 'Run' };
const POLL_MS = 6000;
const NO_PROJECTS: Parameters<typeof useProjectLabels>[0] = [];

export default function RunPage({ params }: { params: { runId: string } }) {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const [projects] = useLoad(profile?.orgId ? () => listAllProjects(profile.orgId) : null, [profile?.orgId]);
  return (
    <AppShell pageTitle={PAGE_TITLE} requiredRoles={PAGE_ROLES}>
      {projects.status === 'error'
        ? <ErrorState lang={lang} message={projects.message} />
        : <RunDetails runId={params.runId} projects={projects.status === 'ready' ? projects.data : null} lang={lang} role={profile?.role} />}
    </AppShell>
  );
}

/** `projects` is null while it loads: until then no project can be called missing. */
function RunDetails({ runId, projects, lang, role }: { runId: string; projects: Parameters<typeof useProjectLabels>[0] | null; lang: Lang; role: string | undefined }) {
  const router = useRouter();
  const isAr = lang === 'ar';
  const acts = canAct(role);
  const [view, setView] = useState<RunView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [fresh, setFresh] = useState<Freshness | null>(null);
  const asked = useRef(0);

  const refresh = useCallback(async () => {
    try { setView(await runApi.get(runId)); setLoadError(null); } catch (e) { setLoadError(errorCode(e)); }
  }, [runId]);

  useEffect(() => { refresh(); }, [refresh]);

  const run = view?.run ?? null;
  const status = run?.status;
  const waiting = status === 'validating' || status === 'queued' || status === 'running' || !!run?.pendingDecision;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(refresh, POLL_MS);
    return () => clearInterval(t);
  }, [waiting, refresh]);

  // The portfolio is compared with today's when a decision or an apply is next: when the run is read,
  // when the tab is returned to (a project may have been edited meanwhile), and when either is opened.
  const checkable = status === 'awaiting_approval' || status === 'approved';
  /** Only the answer to the newest question is kept. */
  const compare = useCallback(async () => {
    const mine = ++asked.current;
    const answer: Freshness = await runApi.staleCheck(runId).then(
      r => ({ state: 'checked', stale: r.stale, changes: r.changes }), () => ({ state: 'failed' }));
    if (mine === asked.current) setFresh(answer);
  }, [runId]);
  useEffect(() => {
    if (!checkable) { asked.current++; setFresh(null); return; }
    compare();
  }, [checkable, compare, run?.updatedAt]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState !== 'visible') return;
      refresh();
      if (checkable) compare();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => { window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus); };
  }, [refresh, checkable, compare]);

  // A dialog does not outlive what it offers: after a refusal the run may no longer allow it.
  useEffect(() => {
    if (dialog && run && !actionsFor(run).includes(dialog)) setDialog(null);
  }, [dialog, run]);

  const labels = useProjectLabels(projects ?? NO_PROJECTS, run?.snapshot, lang);

  /** Opens a dialog with no earlier error in it. An approval or an apply asks about today's data again. */
  const open = (next: Exclude<Dialog, null>) => {
    setActionError(null);
    if (next === 'approve' || next === 'apply') { setFresh({ state: 'checking' }); compare(); }
    setDialog(next);
  };

  /** Runs an action; whatever the server answers with becomes the run on the page. */
  const act = useCallback(async (fn: () => Promise<{ run: OptimizationRun }>, then?: (r: OptimizationRun) => void) => {
    setBusy(true); setActionError(null);
    try {
      const r = await fn();
      setView({ run: r.run, engine: 'ok' });
      then?.(r.run);
      setDialog(null);
    } catch (e) {
      setActionError(errorCode(e));
      const sent = e instanceof ApiError ? (e.body.run as OptimizationRun | undefined) : undefined;
      // The error says why; it is not also a report that the engine could not be reached.
      if (sent) setView({ run: sent, engine: 'not_needed' }); else refresh();
      if (e instanceof ApiError && typeof e.body.runId === 'string' && !sent) refresh();
    } finally { setBusy(false); }
  }, [refresh]);

  if (loadError && !run) {
    return <ErrorState lang={lang} message={loadError === 'not_found' ? (isAr ? 'التشغيل غير موجود.' : 'The run was not found.') : undefined} onRetry={refresh} />;
  }
  if (!run || !projects) return <PageSkeleton kpis={0} />;

  const result = readResult(run);
  const allowed = actionsFor(run);
  const notice = engineNotice(view?.engine);
  const label = (a: RunAction): { text: string; variant: 'primary' | 'secondary' | 'danger' | 'ghost'; href?: string; onClick?: () => void; write: boolean } => {
    switch (a) {
      case 'edit': return { text: isAr ? 'تعديل' : 'Edit', variant: 'secondary', href: `/optimization/new?draft=${run.id}`, write: true };
      case 'start': return { text: isAr ? 'بدء التشغيل' : 'Start', variant: 'primary', onClick: () => act(() => runApi.start({ draftId: run.id })), write: true };
      case 'recheck': return { text: isAr ? 'إعادة الفحص' : 'Check again', variant: 'primary', onClick: () => act(() => runApi.start({ draftId: run.id })), write: true };
      case 'resend': return { text: isAr ? 'إعادة الإرسال' : 'Send again', variant: 'primary', onClick: () => act(() => runApi.start({ draftId: run.id })), write: true };
      case 'discard': return { text: isAr ? 'حذف المسودة' : 'Discard', variant: 'danger', onClick: () => open('discard'), write: true };
      case 'cancel': return { text: isAr ? 'إلغاء التشغيل' : 'Cancel the run', variant: 'danger', onClick: () => open('cancel'), write: true };
      case 'check': return { text: isAr ? 'تحقق من المحرك' : 'Check with the engine', variant: 'secondary', onClick: refresh, write: false };
      case 'approve': return { text: isAr ? 'اعتماد' : 'Approve', variant: 'primary', onClick: () => open('approve'), write: true };
      case 'reject': return { text: isAr ? 'رفض' : 'Reject', variant: 'danger', onClick: () => open('reject'), write: true };
      case 'apply': return { text: isAr ? 'تطبيق على المشاريع' : 'Apply to projects', variant: 'primary', onClick: () => open('apply'), write: true };
      case 'scenario': return { text: isAr ? 'سيناريو جديد' : 'New scenario', variant: 'secondary', href: `/optimization/new?scenario=${run.id}`, write: true };
      case 'edit_as_new': return { text: isAr ? 'تعديل كتشغيل جديد' : 'Edit as a new run', variant: 'secondary', href: `/optimization/new?copy=${run.id}`, write: true };
    }
  };

  const decisionBy = run.decision;
  const sentBy = run.pendingDecision;
  return (
    <>
      <PageHeader back="/optimization" title={runTitle(run, lang)} meta={<StatusChip map={OPTIMIZATION_RUN_STATUS} value={run.status} lang={lang} />}
        subtitle={STATE_MESSAGE[run.status][lang]}
        actions={<>
          {allowed.map((a) => {
            const b = label(a);
            const disabled = (b.write && !acts) || busy;
            return b.href && !disabled
              ? <Button key={a} href={b.href} variant={b.variant === 'primary' ? 'primary' : 'secondary'}>{b.text}</Button>
              : <Button key={a} variant={b.variant} disabled={disabled} onClick={b.onClick}
                  {...(a === 'check' ? { icon: <RefreshCw className="size-4" /> } : {})}>{b.text}</Button>;
          })}
          {run.snapshot && <Button href={`/optimization/runs/${encodeURIComponent(run.id)}/scenarios`} variant="ghost" icon={<GitCompareArrows className="size-4" />}>{isAr ? 'السيناريوهات' : 'Scenarios'}</Button>}
        </>} />

      {!acts && <ViewOnlyNote lang={lang} />}
      <ApiAlert code={actionError} lang={lang} className="mb-4" />
      {loadError && <ApiAlert code={loadError} lang={lang} className="mb-4" />}
      {notice && <Alert tone="warn" className="mb-4">{notice[lang]}</Alert>}
      {noResponse(run, new Date()) && (
        <Alert tone="warn" className="mb-4">{isAr ? 'لا رد من المحرك ضمن المهلة المتوقعة. اضغط «تحقق من المحرك».' : 'No response from the engine within the expected time. Use "Check with the engine".'}</Alert>
      )}
      {(status === 'validating' || status === 'queued' || status === 'running') && (
        <Card className="mb-4"><div className="flex items-center gap-3 text-[13.5px] text-ink-2"><Spinner />{run.engineStage ? `${isAr ? 'المرحلة' : 'Stage'}: ${run.engineStage}` : STATE_MESSAGE[run.status][lang]}</div></Card>
      )}
      {sentBy && (
        <Alert tone="info" className="mb-4">
          {isAr ? `أرسل ${sentBy.byName || sentBy.by} قرارًا (${sentBy.outcome === 'approved' ? 'اعتماد' : 'رفض'}) ولم يؤكده المحرك بعد. لا يُعد معتمدًا قبل تأكيده.`
            : `${sentBy.byName || sentBy.by} sent a decision (${sentBy.outcome}) that the engine has not confirmed yet. It does not count until it does.`}
        </Alert>
      )}
      {checkable && fresh?.state === 'failed' && (
        <Alert tone="warn" className="mb-4">{isAr ? 'تعذّرت مقارنة المحفظة ببيانات اليوم. قد تكون تغيّرت منذ اللقطة.' : 'The portfolio could not be compared with today\'s data. It may have changed since the snapshot.'}</Alert>
      )}
      {checkable && fresh?.state === 'checked' && fresh.stale && (
        <Alert tone="warn" className="mb-4">
          <div className="font-semibold">{isAr ? 'تغيّرت بيانات المحفظة منذ أُخذت اللقطة' : 'The portfolio changed since the snapshot was taken'}</div>
          <div className="mt-0.5">{status === 'approved'
            ? (isAr ? 'سيُرفض التطبيق إن بقيت البيانات مختلفة.' : 'Applying will be refused if the data is still different.')
            : (isAr ? 'يمكن الاعتماد، لكن التطبيق سيُرفض إن بقيت البيانات مختلفة.' : 'You can still approve, but applying will be refused if the data is still different.')}</div>
          {fresh.changes.length > 0 && <div className="mt-1 text-ink-3">{fresh.changes.map(c => labels(c.projectId).ref).join(', ')}</div>}
          {acts && <Link href={`/optimization/new?copy=${run.id}`} className="inline-block mt-2 text-brand underline underline-offset-2">{isAr ? 'شغّل من جديد بالبيانات الحالية' : 'Run again with current data'}</Link>}
        </Alert>
      )}

      {status === 'failed' && <Alert tone="bad" className="mb-4">{failureSentence(run.reason)[lang]}</Alert>}
      {status === 'cancelled' && (
        <Alert tone="info" className="mb-4">
          {run.cancelled ? (isAr ? `ألغاه ${run.cancelled.byName || run.cancelled.by} في ${fmtDate(run.cancelled.at, lang)}.` : `Cancelled by ${run.cancelled.byName || run.cancelled.by} on ${fmtDate(run.cancelled.at, lang)}.`) : STATE_MESSAGE.cancelled[lang]}
        </Alert>
      )}
      {status === 'expired' && run.expiredReason && <Alert tone="warn" className="mb-4">{EXPIRED_SENTENCE[run.expiredReason][lang]}</Alert>}
      {status === 'blocked' && (
        <ReadinessList blockers={run.blockers} total={run.blockersTotal} inputErrors={run.inputErrors} labels={labels} currency={String((run.inputs as { currency?: string } | null)?.currency ?? 'SAR')} lang={lang} />
      )}

      {result?.kind === 'solved' && <ResultView run={run} result={result} labels={labels} lang={lang} />}
      {result?.kind === 'infeasible' && <InfeasibleView run={run} result={result} labels={labels} lang={lang} />}
      {!result && run.snapshot && <SnapshotInfo run={run} lang={lang} />}
      {!run.snapshot && run.inputs && (
        <Card className="mb-4"><CardHead title={isAr ? 'الإعدادات المحفوظة' : 'Saved settings'} /><pre dir="ltr" className="text-[11.5px] bg-surface-2 rounded-xl p-3 overflow-x-auto">{JSON.stringify(run.inputs, null, 2)}</pre></Card>
      )}

      {(!!decisionBy || !!run.applied || !!run.expiresAt) && (
        <Card className="mb-4">
          <CardHead title={isAr ? 'سجل القرار' : 'Decision record'} />
          <dl className="grid sm:grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-[13px]">
            <dt className="text-ink-3">{isAr ? 'طُلب بواسطة' : 'Requested by'}</dt><dd>{run.requestedByName || '—'}</dd>
            {decisionBy && <>
              <dt className="text-ink-3">{isAr ? 'القرار' : 'Decision'}</dt>
              <dd>{decisionBy.outcome === 'approved' ? (isAr ? 'اعتماد' : 'Approved') : (isAr ? 'رفض' : 'Rejected')} · {decisionBy.byName || decisionBy.by} · <span className="num">{fmtDate(decisionBy.at, lang, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></dd>
              {decisionBy.rationale && <><dt className="text-ink-3">{isAr ? 'السبب' : 'Rationale'}</dt><dd className="whitespace-pre-wrap">{decisionBy.rationale}</dd></>}
              {decisionBy.acknowledgedNotOptimal && <><dt className="text-ink-3">{isAr ? 'إقرار' : 'Acknowledged'}</dt><dd>{isAr ? 'أُقرّ بأن الخطة لم يثبت أنها المثلى.' : 'Acknowledged that the plan is not proven optimal.'}</dd></>}
            </>}
            {!!run.expiresAt && (status === 'awaiting_approval' || status === 'approved') && <>
              <dt className="text-ink-3">{isAr ? 'تنتهي المهلة' : 'Expires'}</dt>
              <dd><span className="num">{fmtDate(run.expiresAt, lang)}</span> · {relDays(run.expiresAt, lang)}</dd>
            </>}
            {run.applied && <>
              <dt className="text-ink-3">{isAr ? 'طُبّق بواسطة' : 'Applied by'}</dt>
              <dd>{run.applied.byName || run.applied.by} · <span className="num">{fmtDate(run.applied.at, lang, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></dd>
              <dt className="text-ink-3">{isAr ? 'المشاريع المكتوب عليها' : 'Projects written'}</dt>
              <dd className="space-y-1">{run.applied.changes.map(c => (
                <div key={c.projectId}>{labels(c.projectId).name} — {c.outcome === 'selected' ? (isAr ? 'مختار' : 'selected') : (isAr ? 'غير مختار' : 'not selected')}</div>
              ))}</dd>
            </>}
          </dl>
        </Card>
      )}

      <ConfirmModal dialog={dialog} lang={lang} busy={busy} error={actionError} onClose={() => setDialog(null)}
        onConfirm={() => dialog === 'cancel' ? act(() => runApi.cancel(run.id)) : act(async () => { await runApi.discard(run.id); return { run }; }, () => router.push('/optimization'))} />
      <DecisionModal dialog={dialog} run={run} result={result?.kind === 'solved' ? result : null} fresh={fresh} lang={lang} busy={busy} error={actionError}
        onClose={() => setDialog(null)} onDecide={body => act(() => runApi.decide(run.id, body))} />
      <ApplyModal dialog={dialog} run={run} result={result?.kind === 'solved' ? result : null} fresh={fresh} lang={lang} busy={busy} error={actionError}
        onClose={() => setDialog(null)} onApply={() => act(() => runApi.apply(run.id))} />
    </>
  );
}
