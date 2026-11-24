/**
 * Firebase Admin — server only (API routes). Never import from a client component.
 *
 * Used to verify the signed-in user's ID token before a server route acts for
 * them, and to read their profile (role). Credentials come from
 * FIREBASE_ADMIN_PROJECT_ID / FIREBASE_ADMIN_CLIENT_EMAIL / FIREBASE_ADMIN_PRIVATE_KEY.
 */
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

function ensureApp(): boolean {
  if (getApps().length) return true;
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  // Vercel stores the key on one line with literal \n sequences.
  const privateKey = (process.env.FIREBASE_ADMIN_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) return false;
  initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  return true;
}

/** null when the admin credentials are not configured. */
export function adminAuth(): Auth | null {
  return ensureApp() ? getAuth() : null;
}

export function adminDb(): Firestore | null {
  return ensureApp() ? getFirestore() : null;
}
