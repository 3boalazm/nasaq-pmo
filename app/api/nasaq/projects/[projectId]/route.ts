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
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase/admin';
import { NASAQ_SOURCE, NASAQ_URL, nasaqConfigured, nasaqFetch } from '@/lib/nasaq/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CAN_START = new Set(['platform_admin', 'org_admin', 'pmo_director', 'project_manager', 'consultant']);

type Ctx = { params: { projectId: string } };

async function caller(req: NextRequest): Promise<{ uid: string } | NextResponse> {
  const auth = adminAuth();
  if (!auth) {
    return NextResponse.json({ error: 'firebase_admin_not_configured' }, { status: 503 });
  }
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  try {
    const decoded = await auth.verifyIdToken(token);
    return { uid: decoded.uid };
  } catch {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }
}

/**
 * The caller's profile, if the project belongs to their organisation; and
 * records nasaqLinks/{projectId} -> orgId so events from نسق can find the
 * project later (api/nasaq/events). Platform admins may open any org's project
 * only through their own org, like everyone else.
 */
async function projectInCallersOrg(uid: string, projectId: string):
    Promise<{ role: string; orgId: string } | NextResponse> {
  const db = adminDb();
  if (!db) return NextResponse.json({ error: 'firebase_admin_not_configured' }, { status: 503 });
  if (!projectId || projectId.includes('/')) return NextResponse.json({ error: 'bad_project' }, { status: 400 });
  const profile = (await db.collection('users').doc(uid).get()).data();
  const orgId = String(profile?.orgId || '');
  if (!profile || !orgId || profile.isActive !== true) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const project = await db.doc(`organizations/${orgId}/projects/${projectId}`).get();
  if (!project.exists) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await db.doc(`nasaqLinks/${projectId}`).set(
    { orgId, projectId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { role: String(profile.role || ''), orgId };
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
  return NextResponse.json({ linked: true, summary: await r.json(), nasaqUrl: NASAQ_URL });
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

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, '');
  const r = await nasaqFetch('/api/projects', {
    method: 'POST',
    body: JSON.stringify({
      name,
      goal: (body.goal || '').trim(),
      source: NASAQ_SOURCE,
      external_id: params.projectId,
      external_url: `${appUrl}/projects/${params.projectId}`,
    }),
  });
  if (!r.ok) return NextResponse.json({ error: 'nasaq_error', status: r.status }, { status: 502 });
  return NextResponse.json({ linked: true, summary: await r.json(), nasaqUrl: NASAQ_URL },
                           { status: r.status });
}
