/**
 * نسق PMO ↔ نسق engine, for one PMO project.
 *
 *   GET  → { linked: false } or { linked: true, summary, nasaqUrl }
 *   POST → open (or return) the execution project for this PMO project
 *
 * The caller sends their Firebase ID token (Authorization: Bearer …); it is
 * verified here before anything reaches the engine. Opening an execution
 * project is limited to roles that run delivery.
 */
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { CAN_START, appUrlOf, caller, projectInCallersOrg } from '@/lib/nasaq/access';
import { NASAQ_SOURCE, NASAQ_URL, nasaqConfigured, nasaqFetch } from '@/lib/nasaq/server';
import { buildBrief, briefHash } from '@/lib/nasaq/brief';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { projectId: string } };

/** Push the project file to نسق when it differs from what was sent last. */
async function syncBrief(orgId: string, projectId: string, nasaqProjectId: string, appUrl: string) {
  const db = adminDb();
  if (!db || !nasaqProjectId) return;
  const brief = await buildBrief(db, orgId, projectId, appUrl);
  if (!brief) return;
  const hash = briefHash(brief);
  const link = db.doc(`nasaqLinks/${projectId}`);
  if ((await link.get()).data()?.briefHash === hash) return;
  const r = await nasaqFetch(`/api/projects/${encodeURIComponent(nasaqProjectId)}/brief`, {
    method: 'PUT', body: JSON.stringify({ brief }),
  });
  if (r.ok) await link.set({ briefHash: hash, nasaqProjectId }, { merge: true });
}

function notConnected() {
  return NextResponse.json({ error: 'nasaq_not_configured' }, { status: 503 });
}

export async function GET(req: NextRequest, { params }: Ctx) {
  const who = await caller(req);
  if (who instanceof NextResponse) return who;
  if (!nasaqConfigured()) return notConnected();
  const me = await projectInCallersOrg(who.uid, params.projectId);
  if (me instanceof NextResponse) return me;

  const r = await nasaqFetch(`/api/links/${NASAQ_SOURCE}/${encodeURIComponent(params.projectId)}`);
  if (r.status === 404) return NextResponse.json({ linked: false, nasaqUrl: NASAQ_URL });
  if (!r.ok) return NextResponse.json({ error: 'nasaq_error', status: r.status }, { status: 502 });
  const summary = await r.json();
  try {
    await syncBrief(me.orgId, params.projectId, summary.project_id, appUrlOf(req));
  } catch { /* the card still shows; the file is sent next time */ }
  return NextResponse.json({ linked: true, summary, nasaqUrl: NASAQ_URL });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const who = await caller(req);
  if (who instanceof NextResponse) return who;
  if (!nasaqConfigured()) return notConnected();

  const me = await projectInCallersOrg(who.uid, params.projectId);
  if (me instanceof NextResponse) return me;
  if (!CAN_START.has(me.role)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { name?: string; goal?: string };
  const name = (body.name || '').trim();
  if (!name) return NextResponse.json({ error: 'name_required' }, { status: 422 });

  const appUrl = appUrlOf(req);
  const db = adminDb();
  const brief = db ? await buildBrief(db, me.orgId, params.projectId, appUrl) : null;
  const r = await nasaqFetch('/api/projects', {
    method: 'POST',
    body: JSON.stringify({
      name,
      goal: (body.goal || '').trim(),
      source: NASAQ_SOURCE,
      external_id: params.projectId,
      external_url: `${appUrl}/projects/${params.projectId}`,
      brief,
    }),
  });
  if (!r.ok) return NextResponse.json({ error: 'nasaq_error', status: r.status }, { status: 502 });
  const created = await r.json();
  if (db && brief) {
    await db.doc(`nasaqLinks/${params.projectId}`)
      .set({ briefHash: briefHash(brief), nasaqProjectId: created.project_id }, { merge: true });
  }
  return NextResponse.json({ linked: true, summary: created, nasaqUrl: NASAQ_URL },
                           { status: r.status });
}
