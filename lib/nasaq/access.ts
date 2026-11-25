/**
 * Who may reach the نسق engine from this app, and for which project.
 * Server only (API routes).
 */
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase/admin';

export const CAN_START = new Set(['platform_admin', 'org_admin', 'pmo_director', 'project_manager', 'consultant']);

export async function caller(req: NextRequest): Promise<{ uid: string } | NextResponse> {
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
export async function projectInCallersOrg(uid: string, projectId: string):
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

export const appUrlOf = (req: NextRequest) =>
  (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, '');

