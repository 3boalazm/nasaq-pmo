/**
 * Draft Service — per-user form drafts in Firestore.
 *
 * Drafts live at users/{uid}/drafts/{orgId}__{formKey}. They sit under the
 * user's own document (not under organizations/{orgId}) because the org
 * catch-all rule would otherwise let every member of the org read them;
 * firestore.rules makes this path owner-only.
 *
 * The form value is stored as a JSON string so any shape round-trips
 * (undefined fields, nested arrays, Dates).
 */

import { doc, getDoc, setDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

export interface StoredDraft<T> {
  value:     T;
  updatedAt: Date;
}

function draftDocId(orgId: string, formKey: string): string {
  // Firestore IDs cannot contain '/', and must stay under 1500 bytes
  return `${orgId}__${formKey}`.replace(/[^A-Za-z0-9_\-:.]/g, '-').slice(0, 400);
}

function draftRef(uid: string, orgId: string, formKey: string) {
  return doc(db, 'users', uid, 'drafts', draftDocId(orgId, formKey));
}

export function serializeDraft(value: unknown): string {
  return JSON.stringify(value, function (this: Record<string, unknown>, key, val) {
    const raw = this[key];
    if (raw instanceof Date) return { __date: raw.toISOString() };
    return val;
  });
}

export function deserializeDraft<T>(payload: string): T {
  return JSON.parse(payload, (_key, val) => {
    if (val && typeof val === 'object' && typeof val.__date === 'string' && Object.keys(val).length === 1) {
      return new Date(val.__date);
    }
    return val;
  }) as T;
}

export async function loadDraft<T>(uid: string, orgId: string, formKey: string): Promise<StoredDraft<T> | null> {
  const snap = await getDoc(draftRef(uid, orgId, formKey));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (typeof data.payload !== 'string') return null;
  return {
    value:     deserializeDraft<T>(data.payload),
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : new Date(),
  };
}

export async function saveDraft(uid: string, orgId: string, formKey: string, payload: string): Promise<void> {
  await setDoc(draftRef(uid, orgId, formKey), {
    uid,
    orgId,
    formKey,
    path:      typeof window !== 'undefined' ? window.location.pathname : '',
    payload,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteDraft(uid: string, orgId: string, formKey: string): Promise<void> {
  await deleteDoc(draftRef(uid, orgId, formKey));
}
