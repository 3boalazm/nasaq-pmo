'use client';

/**
 * NasaqExecutionCard — where this PMO project stands in نسق, the execution
 * engine that runs the AI agents. UI v2.
 *
 * Governance (budget, sponsor, risks, gates) stays here in نسق PMO; نسق runs
 * the work. The card reads the linked execution project's summary through
 * /api/nasaq/projects/[id] (the engine's key never reaches the browser), or
 * offers to open one.
 */

import { useCallback, useEffect, useState } from 'react';
import { Cpu, ExternalLink, Search, Check, PenLine, Rocket } from 'lucide-react';
import { auth } from '@/lib/firebase/config';
import {
  Card, CardHead, Button, Chip, Alert, Textarea, ProgressRow, Skeleton, C, type Tone,
} from '@/components/nq';

interface NasaqDeliverable {
  id: string; title: string; description: string; status: string; version: number; nasaqKey: string;
  rejectionFeedback: string | null;
  feedback: { decision: string; comment: string; by: string; forwarded?: boolean } | null;
}

const STATUS_META: Record<string, { ar: string; en: string; tone: Tone }> = {
  defined:  { ar: 'بانتظار مراجعتك', en: 'Awaiting your review', tone: 'warn' },
  accepted: { ar: 'معتمد', en: 'Accepted', tone: 'ok' },
  rejected: { ar: 'مطلوب إجراء تعديلات', en: 'Changes requested', tone: 'bad' },
};

interface Summary {
  project_id: string;
  stage: string;
  status: string;
  stages_total: number;
  stages_done: number;
  progress_pct: number;
  awaiting_approval: string[];
  cost_usd: number;
  research_at?: number | null;
}

type State =
  | { kind: 'loading' }
  | { kind: 'not_linked'; nasaqUrl: string }
  | { kind: 'linked'; summary: Summary; nasaqUrl: string }
  | { kind: 'unavailable' }
  | { kind: 'error'; message: string };

interface Props {
  projectId: string;
  projectName: string;
  projectGoal?: string;
  isAr: boolean;
}

// Stage names come from the engine in English.
const STAGE_AR: Record<string, string> = {
  Discover: 'الاستكشاف', Research: 'البحث', Synthesize: 'التحليل', Decide: 'القرار',
  Plan: 'التخطيط', Execute: 'التنفيذ', Review: 'المراجعة', Ship: 'التسليم',
};

async function call(path: string, init: RequestInit = {}) {
  const token = await auth.currentUser?.getIdToken();
  return fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}`, ...(init.headers || {}) },
  });
}

export default function NasaqExecutionCard({ projectId, projectName, projectGoal, isAr }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [starting, setStarting] = useState(false);
  const [research, setResearch] = useState<'idle' | 'running' | 'done' | 'no_sources' | 'failed'>('idle');
  const [deliverables, setDeliverables] = useState<NasaqDeliverable[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const read = useCallback(async (r: Response) => {
    const j = await r.json().catch(() => ({}));
    if (r.status === 503) return setState({ kind: 'unavailable' });
    if (r.status === 403) return setState({ kind: 'error', message: t('لا تسمح صلاحيات دورك ببدء التنفيذ في نسق.', 'Your role cannot start execution in Nasaq.') });
    if (!r.ok) return setState({ kind: 'error', message: t('لا يستجيب نسق حاليًا، يُرجى المحاولة مرة أخرى.', 'Nasaq is not responding, try again.') });
    if (j.linked) setState({ kind: 'linked', summary: j.summary, nasaqUrl: j.nasaqUrl });
    else setState({ kind: 'not_linked', nasaqUrl: j.nasaqUrl });
  }, [isAr]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    call(`/api/nasaq/projects/${encodeURIComponent(projectId)}`)
      .then(r => { if (alive) read(r); })
      .catch(() => { if (alive) setState({ kind: 'error', message: t('تعذّر الاتصال بنسق.', 'Could not reach Nasaq.') }); });
    return () => { alive = false; };
  }, [projectId, read]); // eslint-disable-line react-hooks/exhaustive-deps

  // First time a linked project is opened: نسق reads the client's website and
  // searches about the client, so its chats and agents start from real facts.
  useEffect(() => {
    if (state.kind !== 'linked' || state.summary.research_at || research !== 'idle') return;
    setResearch('running');
    call(`/api/nasaq/projects/${encodeURIComponent(projectId)}/research`, { method: 'POST' })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        setResearch(r.ok ? 'done' : j.error === 'no_sources' ? 'no_sources' : 'failed');
      })
      .catch(() => setResearch('failed'));
  }, [state, research, projectId]);

  // نسق's deliverables for this project, with a review that goes back to نسق.
  const loadDeliverables = useCallback(() => {
    call(`/api/nasaq/projects/${encodeURIComponent(projectId)}/feedback`)
      .then(async (r) => {
        if (!r.ok) return;
        const j = await r.json();
        setDeliverables(j.items || []);
        setCanReview(Boolean(j.canReview));
      })
      .catch(() => {});
  }, [projectId]);
  useEffect(() => { if (state.kind === 'linked') loadDeliverables(); }, [state.kind, loadDeliverables]);

  const review = async (d: NasaqDeliverable, decision: 'accepted' | 'changes_requested') => {
    const comment = (drafts[d.id] || '').trim();
    if (decision === 'changes_requested' && !comment) {
      setNote({ ...note, [d.id]: t('يُرجى كتابة التعديلات المطلوبة أولًا.', 'Write the changes you need first.') });
      return;
    }
    setSending(d.id);
    try {
      const r = await call(`/api/nasaq/projects/${encodeURIComponent(projectId)}/feedback`, {
        method: 'POST', body: JSON.stringify({ deliverableId: d.id, decision, comment }),
      });
      const j = await r.json().catch(() => ({}));
      setNote({ ...note, [d.id]: !r.ok ? t('لم تُرسَل المراجعة، يُرجى المحاولة مرة أخرى.', 'Not sent, try again.')
        : j.forwarded ? t('أُرسلت إلى نسق، وستظهر في محادثة هذا المخرج.', "Sent to Nasaq; it will appear in this deliverable's chat.")
        : t('سُجّلت هنا، ولم يستلمها نسق بعد.', 'Saved here; Nasaq did not receive it yet.') });
      if (r.ok) { setDrafts({ ...drafts, [d.id]: '' }); loadDeliverables(); }
    } finally {
      setSending(null);
    }
  };

  const start = async () => {
    setStarting(true);
    try {
      await read(await call(`/api/nasaq/projects/${encodeURIComponent(projectId)}`, {
        method: 'POST', body: JSON.stringify({ name: projectName, goal: projectGoal ?? '' }),
      }));
    } finally {
      setStarting(false);
    }
  };

  const researchTone = research === 'done' ? 'ok' : research === 'running' ? 'info' : 'warn';

  return (
    <Card>
      <CardHead
        icon={<Cpu className="size-4" />}
        title={t('التنفيذ في نسق', 'Execution in Nasaq')}
        subtitle={t('ينفّذ وكلاء نسق أعمال المشروع، وتبقى الحوكمة والميزانية هنا.', 'Nasaq agents run the work; governance and budget stay here.')}
      />

      {state.kind === 'loading' && (
        <div className="space-y-2" aria-busy="true" aria-label={t('جارٍ التحميل…', 'Loading…')}>
          <Skeleton className="h-4 w-2/3" /><Skeleton className="h-2 w-full" />
        </div>
      )}

      {state.kind === 'unavailable' && (
        <p className="text-[13px] text-ink-3">
          {t('لم يُفعَّل الربط مع نسق على الخادم بعد.', 'The Nasaq connection is not configured on the server yet.')}
        </p>
      )}

      {state.kind === 'error' && (
        <div role="alert"><Alert tone="bad">{state.message}</Alert></div>
      )}

      {state.kind === 'not_linked' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ink-2">
            {t('لم يبدأ تنفيذ هذا المشروع في نسق بعد.', 'This project has not started execution in Nasaq.')}
          </p>
          <Button onClick={start} loading={starting} icon={<Rocket className="size-4" />}>
            {starting ? t('جارٍ الفتح…', 'Opening…') : t('بدء التنفيذ في نسق', 'Start execution in Nasaq')}
          </Button>
        </div>
      )}

      {state.kind === 'linked' && (() => {
        const s = state.summary;
        return (
          <div className="space-y-4">
            <div role="progressbar" aria-valuenow={s.progress_pct} aria-valuemin={0} aria-valuemax={100}>
              <ProgressRow
                label={`${t('المرحلة', 'Stage')}: ${isAr ? (STAGE_AR[s.stage] ?? s.stage) : s.stage}`}
                value={s.progress_pct}
                count={<span className="text-[11.5px] text-ink-3">{s.stages_done}/{s.stages_total}</span>}
                color={C.brand}
              />
            </div>

            {s.awaiting_approval.length > 0 && (
              <Alert tone="warn">
                <div className="font-semibold text-warn mb-0.5">{t('بانتظار الموافقة', 'Awaiting approval')}</div>
                {s.awaiting_approval.map(a => (isAr ? (STAGE_AR[a] ?? a) : a)).join('، ')}
              </Alert>
            )}

            {research !== 'idle' && (
              <div role="status">
                <Alert tone={researchTone} icon={research === 'done' ? <Check className="size-4" /> : <Search className="size-4" />}>
                  {research === 'running' && t('يجمع نسق معلومات عن العميل من موقعه الإلكتروني والويب…', 'Nasaq is researching the client on the web…')}
                  {research === 'done' && t('جمع نسق نبذة عن العميل من الويب، وأُضيفت إلى سياق المشروع.', 'Nasaq gathered a client profile from the web.')}
                  {research === 'no_sources' && t('أضف الموقع الإلكتروني للعميل في بياناته ليتمكّن نسق من الاطلاع عليه.', "Add the client's website so Nasaq can read about it.")}
                  {research === 'failed' && t('لم يكتمل البحث عن العميل، وستُعاد المحاولة في المرة القادمة.', 'Client research did not finish; it will retry next time.')}
                </Alert>
              </div>
            )}

            {deliverables.length > 0 && (
              <div className="border-t border-line pt-4">
                <div className="text-[13px] font-semibold mb-2">{t('مخرجات نسق', 'Nasaq deliverables')}</div>
                <ul className="space-y-2.5">
                  {deliverables.map((d) => {
                    const st = STATUS_META[d.status] ?? { ar: d.status, en: d.status, tone: 'neutral' as Tone };
                    return (
                      <li key={d.id} className="rounded-inner border border-line bg-surface-2/60 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[13px] font-medium leading-snug">{d.title}</span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            <Chip tone={st.tone} size="xs" dot>{isAr ? st.ar : st.en}</Chip>
                            <Chip size="xs" className="num">v{d.version}</Chip>
                          </span>
                        </div>
                        <details className="mt-2">
                          <summary className="text-[12px] text-ink-3 cursor-pointer hover:text-ink select-none">{t('التفاصيل', 'Details')}</summary>
                          <p className="whitespace-pre-wrap text-[12px] text-ink-2 mt-1.5 leading-relaxed">{d.description}</p>
                        </details>
                        {d.feedback && (
                          <p className="text-[12px] text-ink-3 mt-2">
                            {t('آخر مراجعة', 'Last review')}: {d.feedback.by}{d.feedback.comment ? ` — ${d.feedback.comment}` : ''}
                          </p>
                        )}
                        {canReview && d.status !== 'accepted' && (
                          <div className="mt-3">
                            <Textarea
                              value={drafts[d.id] || ''} rows={2} dir="auto"
                              onChange={(e) => setDrafts({ ...drafts, [d.id]: e.target.value })}
                              placeholder={t('ملاحظاتك إلى نسق (مطلوبة عند طلب تعديلات)', 'Your notes for Nasaq (required for changes)')}
                              aria-label={t('ملاحظاتك إلى نسق', 'Your notes for Nasaq')}
                              className="min-h-[64px] bg-surface"
                            />
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              <Button size="sm" onClick={() => review(d, 'accepted')} disabled={sending === d.id} icon={<Check className="size-3.5" />}>
                                {t('اعتماد', 'Accept')}
                              </Button>
                              <Button size="sm" variant="danger" onClick={() => review(d, 'changes_requested')} disabled={sending === d.id} icon={<PenLine className="size-3.5" />}>
                                {t('طلب تعديلات', 'Request changes')}
                              </Button>
                              {note[d.id] && <span role="status" className="text-[12px] text-ink-3">{note[d.id]}</span>}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-[12px] text-ink-3">
                {t('تكلفة الذكاء الاصطناعي', 'AI cost')}: <bdi dir="ltr" className="num text-ink-2">${s.cost_usd.toFixed(2)}</bdi>
              </span>
              <a href={`${state.nasaqUrl}/projects`} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand hover:underline">
                {t('فتح في نسق', 'Open in Nasaq')}<ExternalLink className="size-3.5" />
              </a>
            </div>
          </div>
        );
      })()}
    </Card>
  );
}
