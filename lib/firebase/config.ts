/**
 * Firebase Client Configuration
 *
 * SECURITY NOTE:
 * - These keys are public (client-side) — they are NOT secrets
 * - All security is enforced via Firestore Security Rules + Firebase Auth
 * - Server-side admin credentials MUST ONLY exist in env vars on Vercel/Cloud Functions
 * - Never expose FIREBASE_ADMIN_SDK credentials to the browser
 *
 * DATA RESIDENCY NOTE (Saudi PDPL / NDMO):
 * - Firebase currently has no KSA region (closest: europe-west1 or asia-southeast1)
 * - This config includes an abstraction layer (FirestoreAdapter) to enable
 *   future migration to KSA-hosted infrastructure (STC Cloud, Alibaba Cloud KSA)
 * - Non-sensitive data: Firebase is acceptable
 * - PII / classified data: route through Cloud Functions → KSA-hosted backend
 */

import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, Auth } from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  Firestore,
  enableNetwork,
  disableNetwork,
} from 'firebase/firestore';
import { getStorage, connectStorageEmulator, FirebaseStorage } from 'firebase/storage';
import { getFunctions, connectFunctionsEmulator, Functions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET!,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Singleton initialization — safe for Next.js hot reload
let app: FirebaseApp;
let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;
let functions: Functions;

function initFirebase() {
  if (getApps().length === 0) {
    app = initializeApp(firebaseConfig);
  } else {
    app = getApps()[0];
  }

  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
  functions = getFunctions(app, 'europe-west1'); // region: closest to KSA

  // Connect to emulators in local dev
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === 'true') {
    if (!auth.emulatorConfig) {
      connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
    }
    // @ts-ignore — Firestore emulator connection guard
    if (!db._settings?.host?.includes('localhost')) {
      connectFirestoreEmulator(db, 'localhost', 8080);
      connectStorageEmulator(storage, 'localhost', 9199);
      connectFunctionsEmulator(functions, 'localhost', 5001);
    }
  }

  return { app, auth, db, storage, functions };
}

// Initialize once on module load
const { app: _app, auth: _auth, db: _db, storage: _storage, functions: _functions } = initFirebase();

export { _app as app, _auth as auth, _db as db, _storage as storage, _functions as functions };

// ─── Network / Offline helpers ─────────────────────────────────────────────

/** Disable Firestore network (for explicit offline mode) */
export const goOffline = () => disableNetwork(_db);

/** Re-enable Firestore network */
export const goOnline = () => enableNetwork(_db);

// ─── Abstraction Layer (Data Residency Migration Shim) ─────────────────────
/**
 * FirestoreAdapter: thin wrapper that currently delegates to Firebase Firestore.
 * In a future migration to KSA-hosted infrastructure:
 * 1. Implement a new adapter (e.g. KsaAdapter) that calls your REST/gRPC backend
 * 2. Swap the adapter reference below — zero changes to service files
 * 3. Route sensitive collections (PII, classified) to KsaAdapter immediately
 *
 * Usage in services: import { firestoreAdapter } from '@/lib/firebase/config'
 */
export interface IFirestoreAdapter {
  getDb: () => Firestore;
  isKsaResident: () => boolean;
}

export const firestoreAdapter: IFirestoreAdapter = {
  getDb: () => _db,
  isKsaResident: () => false, // flip to true when migrated
};
