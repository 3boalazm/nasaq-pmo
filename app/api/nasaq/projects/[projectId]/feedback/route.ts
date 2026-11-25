/**
 * Review نسق's deliverables from the PMO, and send the review back to نسق.
 *
 *   GET  -> this project's deliverables that came from نسق (latest version)
 *   POST -> { deliverableId, decision: accepted | changes_requested | comment, comment }
 *           updates the deliverable here (accepted / rejected with the
 *           feedback, BR-D02) and tells نسق, which keeps it in the project
 *           context and can rework the deliverable; the new version replaces
 *           this one (api/nasaq/events, "replace").
 */
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { CAN_START, caller, projectInCallersOrg } from '@/lib/nasaq/access';
import { nasaqConfigured, nasaqFetch } from '@/lib/nasaq/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { projectId: string } };
const DECISIONS = new Set(['accepted', 'changes_requested', 'comment']);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v : '').trim().slice(0, max);
const ar = (v: unknown) => (v && typeof v === 'object' ? String((v as { ar?: string }).ar || (v as { en?: string }).en || '') : String(v || ''));
const millis = (v: unknown) => (v && typeof (v as { toMillis?: () => number }).toMillis === 'function'
  ? (v as { toMillis: () => number }).toMillis() : null);

export async function GET(req: NextRequest, { params }: Ctx) {
  const who = await caller(req);
  if (who instanceof NextResponse) return who;
  const me = await projectInCallersOrg(who.uid, params.projectId);
  if (me instanceof NextResponse) return me;
  const db = adminDb()!;
  const snap = await db.collection(`organizations/${me.orgId}/deliverables`)
    .where('projectId', '==', params.projectId).where('source', '==', 'nasaq').get();
  const items = snap.docs
    .map((d) => {
      const x = d.data();
      return {
        id: d.id, title: ar(x.name), description: ar(x.description).slice(0, 4000), status: String(x.status || ''),
        version: Number(x.version) || 1, nasaqKey: String(x.nasaqKey || ''), rejectionFeedback: x.rejectionFeedback ?? null,
        feedback: x.nasaqFeedback ? { ...x.nasaqFeedback, at: millis(x.nasaqFeedback.at) } : null,
        updatedAt: millis(x.updatedAt), isDeleted: Boolean(x.isDeleted),
      };
    })
    .filter((x) => !x.isDeleted)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return NextResponse.json({ items, canReview: CAN_START.has(me.role) });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const who = await caller(req);
  if (who instanceof NextResponse) return who;
  const me = await projectInCallersOrg(who.uid, params.projectId);
  if (me instanceof NextResponse) return me;
  if (!CAN_START.has(me.role)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const decision = text(body.decision, 40);
  const comment = text(body.comment, 4000);
  const deliverableId = text(body.deliverableId, 200);
  if (!DECISIONS.has(decision)) return NextResponse.json({ error: 'bad_decision' }, { status: 422 });
  if (decision !== 'accepted' && !comment) return NextResponse.json({ error: 'comment_required' }, { status: 422 });
  if (!deliverableId || deliverableId.includes('/')) return NextResponse.json({ error: 'bad_deliverable' }, { status: 400 });

  const db = adminDb()!;
  const ref = db.doc(`organizations/${me.orgId}/deliverables/${deliverableId}`);
  const doc = await ref.get();
  const d = doc.data();
  if (!doc.exists || !d || d.projectId !== params.projectId || d.source !== 'nasaq' || d.isDeleted) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const profile = (await db.collection('users').doc(who.uid).get()).data() || {};
  const name = String(profile.displayName || profile.email || 'PMO');
  const now = FieldValue.serverTimestamp();
  const update: Record<string, unknown> = {
    nasaqFeedback: { decision, comment, by: name, byId: who.uid, at: now, version: Number(d.version) || 1 },
    updatedBy: who.uid, updatedAt: now,
  };
  if (decision === 'accepted') {
    update.status = 'accepted';
    update.signOff = { acceptedAt: new Date(), acceptedBy: name, acceptedById: who.uid, role: me.role };
    update.rejectionFeedback = null;
  } else if (decision === 'changes_requested') {
    update.status = 'rejected';
    update.rejectionFeedback = comment;
  }
  await ref.update(update);

  let forwarded = false;
  const link = (await db.doc(`nasaqLinks/${params.projectId}`).get()).data();
  const nasaqProjectId = String(link?.nasaqProjectId || '');
  if (nasaqConfigured() && nasaqProjectId && d.nasaqKey) {
    try {
      const r = await nasaqFetch(`/api/projects/${encodeURIComponent(nasaqProjectId)}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ key: d.nasaqKey, decision, comment, by: name, title: ar(d.name) }),
      });
      forwarded = r.ok;
    } catch {
      forwarded = false;
    }
  }
  await ref.update({ 'nasaqFeedback.forwarded': forwarded });
  return NextResponse.json({ ok: true, forwarded });
}
