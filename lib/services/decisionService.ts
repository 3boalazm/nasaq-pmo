/**
 * Decision Service — full CRUD for PMO Decisions
 * 
 * Decisions track choices made during project execution with:
 * - Status workflow: pending → decided | deferred | cancelled
 * - Overdue detection (requiredByDate < today)
 * - Linked projects and action items
 */

import {
  collection, doc, addDoc, getDocs, getDoc,
  updateDoc, query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { Decision } from '@/lib/types';

// ─── Date hydration ───────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Date) return v;
  if (v && typeof v === 'object' && 'toDate' in v) return (v as Timestamp).toDate();
  if (typeof v === 'string' || typeof v === 'number') return new Date(v);
  return new Date();
}
function toOptDate(v: unknown): Date | undefined {
  if (!v) return undefined;
  return toDate(v);
}

function hydrateDecision(id: string, data: Record<string, unknown>): Decision {
  return {
    ...(data as Omit<Decision, 'id' | 'createdAt' | 'updatedAt' | 'requiredByDate' | 'decidedAt' | 'date'>),
    id,
    createdAt:      toDate(data.createdAt),
    updatedAt:      toDate(data.updatedAt),
    requiredByDate: toOptDate(data.requiredByDate),
    decidedAt:      toOptDate(data.decidedAt),
    date:           toOptDate(data.date),
  } as Decision;
}

// ─── Create input ─────────────────────────────────────────────────────────────

export interface CreateDecisionInput {
  title:           string;    // Arabic label
  titleEn?:        string;
  context:         string;
  options:         string[];
  recommendation?: string;
  approver:        string;    // approver name
  requiredByDate?: Date;
  impact:          string;    // 'low' | 'medium' | 'high' | 'critical'
  linkedProjectId?: string;
  linkedProjectName?: string;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function getDecisions(orgId: string): Promise<Decision[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.decisions(orgId)),
      where('isDeleted', '==', false),
    )
  );
  const list = snap.docs.map(d => hydrateDecision(d.id, d.data() as Record<string, unknown>));
  // Sort client-side: pending first, then by requiredByDate
  list.sort((a, b) => {
    const order = { pending: 0, deferred: 1, decided: 2, cancelled: 3 };
    const oa = order[a.status as keyof typeof order] ?? 4;
    const ob = order[b.status as keyof typeof order] ?? 4;
    if (oa !== ob) return oa - ob;
    const da = a.requiredByDate?.getTime() ?? 0;
    const db_ = b.requiredByDate?.getTime() ?? 0;
    return da - db_;
  });
  return list;
}

export async function getDecisionsByProject(orgId: string, projectId: string): Promise<Decision[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.decisions(orgId)),
      where('linkedProjectId', '==', projectId),
      where('isDeleted', '==', false),
    )
  );
  return snap.docs.map(d => hydrateDecision(d.id, d.data() as Record<string, unknown>));
}

export async function getDecision(orgId: string, id: string): Promise<Decision | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.decisions(orgId), id));
  if (!snap.exists()) return null;
  return hydrateDecision(snap.id, snap.data() as Record<string, unknown>);
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export async function createDecision(
  orgId: string,
  userId: string,
  email: string,
  input: CreateDecisionInput,
): Promise<string> {
  const now = serverTimestamp();
  const ref = await addDoc(collection(db, COLLECTIONS.decisions(orgId)), {
    orgId,
    title:            input.title,
    titleEn:          input.titleEn ?? input.title,
    context:          input.context,
    options:          input.options,
    recommendation:   input.recommendation ?? '',
    approver:         input.approver,
    requiredByDate:   input.requiredByDate ?? null,
    impact:           input.impact,
    linkedProjectId:  input.linkedProjectId ?? '',
    linkedProjectName:input.linkedProjectName ?? '',
    status:           'pending',
    decision:         '',
    decidedBy:        '',
    decidedRationale: '',
    isDeleted:        false,
    createdAt:        now,
    updatedAt:        now,
    createdBy:        userId,
    updatedBy:        userId,
  });
  return ref.id;
}

export async function updateDecision(
  orgId: string,
  id: string,
  userId: string,
  updates: Partial<CreateDecisionInput>,
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.decisions(orgId), id), {
    ...updates,
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  });
}

/** Mark decision as decided */
export async function closeDecision(
  orgId: string,
  id: string,
  userId: string,
  decisionText: string,
  rationale: string,
  decidedBy: string,
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.decisions(orgId), id), {
    status:           'decided',
    decision:         decisionText,
    decidedBy,
    decidedRationale: rationale,
    decidedAt:        serverTimestamp(),
    updatedAt:        serverTimestamp(),
    updatedBy:        userId,
  });
}

export async function deferDecision(orgId: string, id: string, userId: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.decisions(orgId), id), {
    status:    'deferred',
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  });
}

export async function cancelDecision(orgId: string, id: string, userId: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.decisions(orgId), id), {
    status:    'cancelled',
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  });
}

export async function reopenDecision(orgId: string, id: string, userId: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.decisions(orgId), id), {
    status:    'pending',
    decision:  '',
    decidedBy: '',
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  });
}

export async function deleteDecision(orgId: string, id: string, userId: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.decisions(orgId), id), {
    isDeleted: true,
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  });
}

/** Check if a decision is overdue */
export function isOverdue(d: Decision): boolean {
  if (d.status !== 'pending') return false;
  if (!d.requiredByDate) return false;
  return d.requiredByDate < new Date();
}
