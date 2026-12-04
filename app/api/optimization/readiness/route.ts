/**
 * Readiness check for a portfolio optimization run.
 *
 *   POST → { status: 'ready' | 'blocked', inputErrors, blockers, portfolio, snapshotHash }
 *
 * Answers whether the request could be run, and if not, what stops it and
 * where. It reads the caller's own organization and nothing else, writes
 * nothing, and does not contact the engine: no run exists after this call,
 * ready or not.
 *
 * The caller sends their Firebase ID token (Authorization: Bearer …). The
 * organization is the one on their profile; a body that names one is refused.
 * Open to the roles that may start a run (lib/optimization/access.ts).
 */
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { optimizationCaller } from '@/lib/optimization/access';
import { loadOrgProjects } from '@/lib/optimization/projects';
import { assessReadiness } from '@/lib/optimization/readiness';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const me = await optimizationCaller(req, 'run');
  if (me instanceof NextResponse) return me;
  const db = adminDb();
  if (!db) return NextResponse.json({ error: 'firebase_admin_not_configured' }, { status: 503 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const projects = await loadOrgProjects(db, me.orgId);
  return NextResponse.json(assessReadiness(projects, body).report);
}
