/**
 * Ask the نسق engine to research this project's client: it reads the
 * client's website and searches about the client with its own web tool, then
 * keeps a sourced company profile in the project's context.
 */
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { caller, projectInCallersOrg } from '@/lib/nasaq/access';
import { nasaqConfigured, nasaqFetch } from '@/lib/nasaq/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

type Ctx = { params: { projectId: string } };

export async function POST(req: NextRequest, { params }: Ctx) {
  const who = await caller(req);
  if (who instanceof NextResponse) return who;
  if (!nasaqConfigured()) return NextResponse.json({ error: 'nasaq_not_configured' }, { status: 503 });
  const me = await projectInCallersOrg(who.uid, params.projectId);
  if (me instanceof NextResponse) return me;
  const db = adminDb();
  const nasaqProjectId = db ? String((await db.doc(`nasaqLinks/${params.projectId}`).get()).data()?.nasaqProjectId || '') : '';
  if (!nasaqProjectId) return NextResponse.json({ error: 'not_linked' }, { status: 409 });
  const r = await nasaqFetch(`/api/projects/${encodeURIComponent(nasaqProjectId)}/research`, { method: 'POST' });
  const body = await r.json().catch(() => ({}));
  return NextResponse.json({ sources: (body.sources || []).length, error: body.error, detail: body.detail },
                           { status: r.ok ? 200 : r.status === 422 ? 422 : 502 });
}
