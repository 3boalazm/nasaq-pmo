/**
 * The shape every Decision Intelligence API route shares — server only.
 *
 * Who is calling (a verified token and their own profile), then the body if the
 * method has one, then the operation with the real database and engine.
 */
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { optimizationCaller, type OptimizationAction } from './access';
import { nasaqEngine } from './engine';
import { approvalWindowDays } from './eventReceiver';
import type { Out, RunDeps, Who } from './runs';

export async function optimizationRoute(
  req: NextRequest, action: OptimizationAction, body: 'json' | 'none',
  operation: (deps: RunDeps, who: Who, body: unknown) => Promise<Out>,
): Promise<NextResponse> {
  const me = await optimizationCaller(req, action);
  if (me instanceof NextResponse) return me;
  const db = adminDb();
  if (!db) return NextResponse.json({ error: 'firebase_admin_not_configured' }, { status: 503 });

  let given: unknown;
  if (body === 'json') {
    try { given = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  }
  const r = await operation(
    { db, engine: nasaqEngine, approvalWindowDays: approvalWindowDays() },
    { uid: me.uid, orgId: me.orgId, name: me.name }, given);
  return NextResponse.json(r.body, { status: r.status, headers: { 'cache-control': 'no-store' } });
}
