'use client';

/**
 * NasaqExecutionCard — where this PMO project stands in نسق, the execution
 * engine that runs the AI agents.
 *
 * Governance (budget, sponsor, risks, gates) stays here in نسق PMO; نسق runs
 * the work. The card reads the linked execution project's summary through
 * /api/nasaq/projects/[id] (the engine's key never reaches the browser), or
 * offers to open one.
 */

import { useCallback, useEffect, useState } from 'react';
import { auth } from '@/lib/firebase/config';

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
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const read = useCallback(async (r: Response) => {
    const j = await r.json().catch(() => ({}));
    if (r.status === 503) return setState({ kind: 'unavailable' });
    if (r.status === 403) return setState({ kind: 'error', message: t('مش مسموح لدورك تبدأ تنفيذ في نسق.', 'Your role cannot start execution in Nasaq.') });
    if (!r.ok) return setState({ kind: 'error', message: t('نسق مش بيرد دلوقتي، جرّب تاني.', 'Nasaq is not responding, try again.') });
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

  return (
    <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 24, marginTop: 20 }}>
      <div style={{ marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: '#111827' }}>
          {t('⚙️ التنفيذ في نسق', '⚙️ Execution in Nasaq')}
        </h3>
        <p style={{ margin: '3px 0 0', fontSize: 12, color: '#9ca3af' }}>
          {t('وكلاء نسق بينفذوا المشروع، والحوكمة والميزانية بتفضل هنا', 'Nasaq agents run the work; governance and budget stay here')}
        </p>
      </div>

      {state.kind === 'loading' && (
        <p style={{ margin: 0, fontSize: 13, color: '#9ca3af' }}>{t('جاري التحميل…', 'Loading…')}</p>
      )}

      {state.kind === 'unavailable' && (
        <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
          {t('الربط مع نسق مش متفعّل على السيرفر لسه.', 'The Nasaq connection is not configured on the server yet.')}
        </p>
      )}

      {state.kind === 'error' && (
        <p role="alert" style={{ margin: 0, fontSize: 13, color: '#b91c1c' }}>{state.message}</p>
      )}

      {state.kind === 'not_linked' && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <p style={{ margin: 0, fontSize: 13, color: '#374151' }}>
            {t('المشروع ده لسه ما بدأش تنفيذ في نسق.', 'This project has not started execution in Nasaq.')}
          </p>
          <button onClick={start} disabled={starting} style={{
            padding: '8px 16px', background: '#0f1f3d', color: '#fff', border: 'none',
            borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: starting ? 'wait' : 'pointer', opacity: starting ? 0.7 : 1,
          }}>
            {starting ? t('جاري الفتح…', 'Opening…') : t('ابدأ التنفيذ في نسق', 'Start execution in Nasaq')}
          </button>
        </div>
      )}

      {state.kind === 'linked' && (() => {
        const s = state.summary;
        return (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
              <span style={{ color: '#374151', fontWeight: 600 }}>
                {t('المرحلة', 'Stage')}: {isAr ? (STAGE_AR[s.stage] ?? s.stage) : s.stage}
              </span>
              <span style={{ color: '#6b7280' }}>
                {s.stages_done}/{s.stages_total} · {s.progress_pct}%
              </span>
            </div>
            <div role="progressbar" aria-valuenow={s.progress_pct} aria-valuemin={0} aria-valuemax={100}
                 style={{ height: 8, background: '#f1f5f9', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{ width: `${s.progress_pct}%`, height: '100%', background: '#c9983a' }} />
            </div>

            {s.awaiting_approval.length > 0 && (
              <div style={{ marginTop: 14, padding: '10px 12px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#92400e', marginBottom: 4 }}>
                  {t('مستني موافقة', 'Awaiting approval')}
                </div>
                <div style={{ fontSize: 13, color: '#78350f' }}>
                  {s.awaiting_approval.map(a => (isAr ? (STAGE_AR[a] ?? a) : a)).join('، ')}
                </div>
              </div>
            )}

            {research !== 'idle' && (
              <p role="status" style={{ margin: '12px 0 0', fontSize: 12,
                color: research === 'done' ? '#15803d' : research === 'running' ? '#6b7280' : '#92400e' }}>
                {research === 'running' && t('🔎 نسق بيجمع معلومات عن العميل من موقعه والويب…', '🔎 Nasaq is researching the client on the web…')}
                {research === 'done' && t('✓ نسق جمع نبذة عن العميل من الويب، وبقت في سياق المشروع.', '✓ Nasaq gathered a client profile from the web.')}
                {research === 'no_sources' && t('ضيف موقع العميل في بيانات العميل عشان نسق يقرا عنه.', "Add the client's website so Nasaq can read about it.")}
                {research === 'failed' && t('البحث عن العميل ما كملش، هيتجرب تاني المرة الجاية.', 'Client research did not finish; it will retry next time.')}
              </p>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
              <span style={{ fontSize: 12, color: '#6b7280' }}>
                {t('تكلفة الذكاء الاصطناعي', 'AI cost')}: <bdi dir="ltr">${s.cost_usd.toFixed(2)}</bdi>
              </span>
              <a href={`${state.nasaqUrl}/projects`} target="_blank" rel="noopener noreferrer"
                 style={{ fontSize: 13, color: '#0f1f3d', fontWeight: 600 }}>
                {t('افتح في نسق ↗', 'Open in Nasaq ↗')}
              </a>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
