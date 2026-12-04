/**
 * نسق -> نسق PMO: what happened on a linked execution project.
 *
 *   progress           -> project progressPercentage + a `nasaq` status block
 *   deliverable        -> a deliverable in "defined" state for the PM to review;
 *                         with data.replace, a new version of the same one
 *                         (the PM's review is kept in nasaqPrevious)
 *   approval_needed    -> a pending decision linked to the project
 *   approval_resolved  -> that decision closed as approved / rejected in نسق
 *
 * Signed by نسق (lib/nasaq/webhook.ts). Writes go through the Admin SDK; the
 * PMO project is found via nasaqLinks/{projectId}, written when someone in
 * that project's org opens or starts it (api/nasaq/projects/[projectId]).
 * Every write is idempotent on the event key, so a retried event is harmless.
 *
 * An event with target_type "optimization_run" is about a portfolio
 * optimization run, not a project. It takes its own path
 * (lib/optimization/eventReceiver.ts) and touches nothing below. An event
 * without target_type is a project event, handled exactly as before.
 */
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { NASAQ_URL, nasaqFetch } from '@/lib/nasaq/server';
import { docIdFor, verifyAnySignature, webhookSecrets, type NasaqEvent } from '@/lib/nasaq/webhook';
import { approvalWindowDays, receiveRunEvent } from '@/lib/optimization/eventReceiver';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v : '').slice(0, max);

/** The engine's own record of a run, result included. The result never travels in an event. */
async function fetchRun(runId: string, orgId: string) {
  const r = await nasaqFetch(`/api/pmo/optimization-runs/${encodeURIComponent(runId)}?org_id=${encodeURIComponent(orgId)}`);
  return { status: r.status, body: await r.json().catch(() => null) };
}

export async function POST(req: NextRequest) {
  const secret = process.env.NASAQ_API_KEY || '';
  const db = adminDb();
  // No engine address (lib/nasaq/server.ts): nothing here can link back to it.
  if (!secret || !db || !NASAQ_URL) return NextResponse.json({ error: 'not_configured' }, { status: 503 });

  const raw = await req.text();
  const ok = verifyAnySignature(webhookSecrets(), req.headers.get('x-nasaq-timestamp') || '', raw,
                                req.headers.get('x-nasaq-signature') || '');
  if (!ok) return NextResponse.json({ error: 'bad_signature' }, { status: 401 });

  let ev: NasaqEvent;
  try { ev = JSON.parse(raw); } catch { return NextResponse.json({ error: 'bad_json' }, { status: 400 }); }

  const target = (ev as { target_type?: unknown } | null)?.target_type;
  if (target === 'optimization_run') {
    const r = await receiveRunEvent(db, ev, { fetchRun, approvalWindowDays: approvalWindowDays() });
    return NextResponse.json(r.body, { status: r.status });
  }
  if (target !== undefined && target !== 'project') return NextResponse.json({ error: 'unknown_target' }, { status: 400 });
  const projectId = str(ev.external_id, 200);
  if (!projectId || projectId.includes('/')) return NextResponse.json({ error: 'bad_project' }, { status: 400 });

  const link = await db.doc(`nasaqLinks/${projectId}`).get();
  const orgId = link.exists ? String(link.data()?.orgId || '') : '';
  if (!orgId) return NextResponse.json({ error: 'unknown_project' }, { status: 404 });
  const projRef = db.doc(`organizations/${orgId}/projects/${projectId}`);
  const proj = await projRef.get();
  if (!proj.exists) return NextResponse.json({ error: 'unknown_project' }, { status: 404 });
  const p = proj.data() || {};
  const now = FieldValue.serverTimestamp();
  const data = ev.data || {};

  switch (ev.event) {
    case 'progress': {
      const s = ev.summary;
      if (!s) break;
      const pct = Math.max(0, Math.min(100, Math.round(Number(s.progress_pct) || 0)));
      await projRef.update({
        progressPercentage: pct,
        completionPercentage: pct,
        nasaq: {
          projectId: str(s.project_id, 120), stage: str(s.stage, 40),
          stagesDone: Number(s.stages_done) || 0, stagesTotal: Number(s.stages_total) || 0,
          progressPct: pct, awaitingApproval: (s.awaiting_approval || []).slice(0, 20).map((x) => str(x, 120)),
          costUsd: Number(s.cost_usd) || 0, updatedAt: now,
        },
        updatedAt: now, updatedBy: 'nasaq',
      });
      break;
    }
    case 'deliverable': {
      const key = str(data.key, 200);
      if (!key) break;
      const ref = db.doc(`organizations/${orgId}/deliverables/${docIdFor(key)}`);
      const title = str(data.title, 160) || 'مخرج من نسق';
      const description = str(data.description, 4000);
      const runId = str(data.run_id, 80);
      const existing = await ref.get();
      if (existing.exists) {
        if (!data.replace) break;                                // already recorded
        const prev = existing.data() || {};
        const prevText = typeof prev.description === 'object' ? String(prev.description?.ar || '') : '';
        if (prevText === description && !prev.isDeleted) break;  // a retried event: same content
        await ref.update({
          name: { ar: title, en: title }, description: { ar: description, en: description },
          version: (Number(prev.version) || 1) + 1, status: 'defined', signOff: null, rejectionFeedback: null,
          nasaqRunId: runId, nasaqFeedback: null, isDeleted: false,
          nasaqPrevious: {
            version: Number(prev.version) || 1, status: String(prev.status || ''),
            description: prevText.slice(0, 4000), rejectionFeedback: prev.rejectionFeedback ?? null,
            feedback: prev.nasaqFeedback ?? null,
          },
          updatedBy: 'nasaq', updatedAt: now,
        });
        break;
      }
      await ref.set({
        orgId, clientId: p.clientId ?? '', projectId,
        name: { ar: title, en: title }, description: { ar: description, en: description },
        ownerId: p.projectManagerId ?? '', clientReviewerStakeholderId: null, dueDate: null,
        status: 'defined', acceptanceCriteria: [], version: 1, signOff: null, rejectionFeedback: null,
        isDeleted: false, source: 'nasaq', nasaqKey: key, nasaqAgent: str(data.agent, 40), nasaqRunId: runId,
        createdBy: 'nasaq', updatedBy: 'nasaq', createdAt: now, updatedAt: now,
      });
      break;
    }
    case 'approval_needed': {
      const key = str(data.key, 200);
      if (!key) break;
      const ref = db.doc(`organizations/${orgId}/decisions/${docIdFor(key)}`);
      if ((await ref.get()).exists) break;
      const projectName = typeof p.name === 'object' ? (p.name?.ar || p.name?.en || '') : str(p.name, 200);
      await ref.set({
        orgId, title: str(data.title, 200), titleEn: str(data.title_en, 200) || str(data.title, 200),
        context: str(data.context, 2000), options: ['موافقة', 'رفض'], recommendation: '',
        approver: '', requiredByDate: null, impact: '',
        linkedProjectId: projectId, linkedProjectName: projectName,
        status: 'pending', decision: '', decidedBy: '', decidedRationale: '', isDeleted: false,
        source: 'nasaq', nasaqKey: key, nasaqKind: str(data.kind, 20), nasaqUrl: `${NASAQ_URL}/gates`,
        createdBy: 'nasaq', updatedBy: 'nasaq', createdAt: now, updatedAt: now,
      });
      break;
    }
    case 'approval_resolved': {
      const approved = data.decision === 'approved';
      const close = {
        status: 'decided', decision: approved ? 'تمت الموافقة في نسق' : 'تم الرفض في نسق',
        decidedBy: str(data.actor, 80) || 'نسق', decidedAt: now, updatedAt: now, updatedBy: 'nasaq',
      };
      const key = str(data.key, 200);
      if (key) {
        const ref = db.doc(`organizations/${orgId}/decisions/${docIdFor(key)}`);
        const d = await ref.get();
        if (d.exists && d.data()?.status === 'pending') await ref.update(close);
      } else if (data.kind === 'stage') {
        const open = await db.collection(`organizations/${orgId}/decisions`)
          .where('linkedProjectId', '==', projectId).where('nasaqKind', '==', 'stage')
          .where('status', '==', 'pending').get();
        await Promise.all(open.docs.map((d) => d.ref.update(close)));
      }
      break;
    }
    default:
      return NextResponse.json({ error: 'unknown_event' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
