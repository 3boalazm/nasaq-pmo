/**
 * Who may do what with optimization runs — server only (API routes).
 *
 * Narrower than CAN_START in lib/nasaq/access.ts on purpose: a run shows every
 * project's budget and score, not one project. And the organization is always
 * the caller's own, taken from their profile: a request never names it, and
 * platform_admin gets no way into another organization here.
 */
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { caller } from '@/lib/nasaq/access';

export type OptimizationAction = 'view' | 'run' | 'decide' | 'apply' | 'edit_profiles';

const DIRECTORS: readonly string[] = ['org_admin', 'pmo_director'];

/** The roles each action is open to. Nobody else, and nothing by default. */
export const OPTIMIZATION_ROLES: Record<OptimizationAction, readonly string[]> = {
  view: [...DIRECTORS, 'platform_admin'],
  run: DIRECTORS,
  decide: DIRECTORS,
  apply: DIRECTORS,
  edit_profiles: DIRECTORS,
};

export type Authorized = { ok: true; orgId: string; role: string } | { ok: false };

/** Whether the holder of this profile may take this action, and for which organization. */
export function authorize(profile: unknown, action: OptimizationAction): Authorized {
  if (typeof profile !== 'object' || profile === null) return { ok: false };
  const p = profile as { orgId?: unknown; role?: unknown; isActive?: unknown };
  if (p.isActive !== true) return { ok: false };
  if (typeof p.orgId !== 'string' || !p.orgId || p.orgId.includes('/')) return { ok: false };
  if (typeof p.role !== 'string') return { ok: false };
  const roles = Object.prototype.hasOwnProperty.call(OPTIMIZATION_ROLES, action) ? OPTIMIZATION_ROLES[action] : [];
  if (!roles.includes(p.role)) return { ok: false };
  return { ok: true, orgId: p.orgId, role: p.role };
}

/** The signed-in caller, if they may take this action; otherwise the response to send. */
export async function optimizationCaller(req: NextRequest, action: OptimizationAction):
    Promise<{ uid: string; orgId: string; role: string; name: string } | NextResponse> {
  const who = await caller(req);
  if (who instanceof NextResponse) return who;
  const db = adminDb();
  if (!db) return NextResponse.json({ error: 'firebase_admin_not_configured' }, { status: 503 });
  const profile = (await db.collection('users').doc(who.uid).get()).data();
  const allowed = authorize(profile, action);
  if (!allowed.ok) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  // The name kept beside a decision, so the record reads without a second lookup. The engine takes 200 characters.
  const name = String(profile?.displayName || profile?.displayNameEn || '').slice(0, 200);
  return { uid: who.uid, orgId: allowed.orgId, role: allowed.role, name };
}
