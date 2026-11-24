/**
 * Deliverable Service — Firestore CRUD + Status Transitions
 *
 * Status flow:
 *   defined → in_progress → ready_for_review → under_client_review
 *     → accepted  (records signOff)
 *     → rejected  (requires feedback, next resubmit increments version)
 *
 * Business rules enforced:
 *   BR-D01: Cannot submit for review without acceptance criteria
 *   BR-D02: Rejection requires written feedback
 *   BR-D03: Acceptance records reviewer name, role, timestamp
 *   BR-D04: Rejected deliverable increments version on resubmission
 */

import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  Deliverable, DeliverableStatus, AcceptanceCriteria,
  ClientSignOff, DeliverableVersion, LocalizedText,
} from '@/lib/types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return new Date();
}

function toOptDate(v: unknown): Date | undefined {
  if (!v) return undefined;
  return toDate(v);
}

function toLocalizedText(v: unknown): LocalizedText {
  if (v && typeof v === 'object' && 'ar' in v) return v as LocalizedText;
  const s = (v as string) ?? '';
  return { ar: s, en: s };
}

function hydrateCriteria(raw: unknown[]): AcceptanceCriteria[] {
  return (raw ?? []).map((c: any) => ({
    id:      c.id ?? '',
    text:    toLocalizedText(c.text),
    checked: Boolean(c.checked),
  }));
}

function hydrateDeliverable(id: string, data: Record<string, unknown>): Deliverable {
  const rawSignOff = data.signOff as any;
  return {
    id,
    orgId:     data.orgId as string,
    clientId:  data.clientId as string,
    projectId: data.projectId as string,
    name:        toLocalizedText(data.name),
    description: toLocalizedText(data.description),
    ownerId:     (data.ownerId as string) ?? '',
    clientReviewerStakeholderId: (data.clientReviewerStakeholderId as string) ?? undefined,
    dueDate:  toOptDate(data.dueDate),
    status:   (data.status as DeliverableStatus) ?? 'defined',
    acceptanceCriteria: hydrateCriteria(data.acceptanceCriteria as any[] ?? []),
    version:  Number(data.version ?? 1),
    signOff:  rawSignOff ? {
      acceptedAt:   toDate(rawSignOff.acceptedAt),
      acceptedBy:   rawSignOff.acceptedBy ?? '',
      acceptedById: rawSignOff.acceptedById ?? '',
      role:         rawSignOff.role ?? undefined,
    } : undefined,
    rejectionFeedback: (data.rejectionFeedback as string) ?? undefined,
    createdBy: data.createdBy as string,
    updatedBy: data.updatedBy as string,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    isDeleted: Boolean(data.isDeleted ?? false),
  };
}

// ─── READ ─────────────────────────────────────────────────────────────────────

export async function getDeliverables(orgId: string): Promise<Deliverable[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.deliverables(orgId)),
      where('isDeleted', '==', false),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateDeliverable(d.id, d.data()));
}

export async function getDeliverablesByProject(
  orgId: string,
  projectId: string
): Promise<Deliverable[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.deliverables(orgId)),
      where('isDeleted', '==', false),
      where('projectId', '==', projectId),
      orderBy('createdAt', 'asc')
    )
  );
  return snap.docs.map(d => hydrateDeliverable(d.id, d.data()));
}

export async function getDeliverable(orgId: string, id: string): Promise<Deliverable | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.deliverables(orgId), id));
  if (!snap.exists()) return null;
  return hydrateDeliverable(snap.id, snap.data());
}

// ─── CREATE ───────────────────────────────────────────────────────────────────

export type CreateDeliverableInput = {
  clientId:   string;
  projectId:  string;
  name:       LocalizedText;
  description?: LocalizedText;
  ownerId?:   string;
  clientReviewerStakeholderId?: string;
  dueDate?:   Date;
  acceptanceCriteria?: AcceptanceCriteria[];
};

export async function createDeliverable(
  orgId: string,
  userId: string,
  input: CreateDeliverableInput
): Promise<string> {
  const ref = await addDoc(collection(db, COLLECTIONS.deliverables(orgId)), {
    orgId,
    clientId:   input.clientId,
    projectId:  input.projectId,
    name:       input.name,
    description: input.description ?? { ar: '', en: '' },
    ownerId:    input.ownerId    ?? userId,
    clientReviewerStakeholderId: input.clientReviewerStakeholderId ?? null,
    dueDate:    input.dueDate ?? null,
    status:     'defined' as DeliverableStatus,
    acceptanceCriteria: input.acceptanceCriteria ?? [],
    version:    1,
    signOff:    null,
    rejectionFeedback: null,
    isDeleted:  false,
    createdBy:  userId,
    updatedBy:  userId,
    createdAt:  serverTimestamp(),
    updatedAt:  serverTimestamp(),
  });
  return ref.id;
}

// ─── UPDATE ───────────────────────────────────────────────────────────────────

export type UpdateDeliverableInput = Partial<{
  name:        LocalizedText;
  description: LocalizedText;
  ownerId:     string;
  clientReviewerStakeholderId: string;
  dueDate:     Date;
  acceptanceCriteria: AcceptanceCriteria[];
}>;

export async function updateDeliverable(
  orgId: string,
  id: string,
  userId: string,
  input: UpdateDeliverableInput
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.deliverables(orgId), id), {
    ...input,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

// ─── CRITERIA ────────────────────────────────────────────────────────────────

export async function updateCriteria(
  orgId: string,
  id: string,
  userId: string,
  criteria: AcceptanceCriteria[]
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.deliverables(orgId), id), {
    acceptanceCriteria: criteria,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

// ─── STATUS TRANSITIONS ───────────────────────────────────────────────────────

/**
 * Submit for review.
 * BR-D01: at least one acceptance criterion required.
 */
export async function submitForReview(
  orgId: string,
  id: string,
  userId: string,
  deliverable: Deliverable
): Promise<void> {
  if (!deliverable.acceptanceCriteria || deliverable.acceptanceCriteria.length === 0) {
    throw new Error('BR-D01: Cannot submit for review without acceptance criteria');
  }
  const newStatus: DeliverableStatus =
    deliverable.status === 'ready_for_review' ? 'under_client_review' : 'ready_for_review';

  await updateDoc(doc(db, COLLECTIONS.deliverables(orgId), id), {
    status:    newStatus,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Move to in_progress (from defined, or resubmit after rejection).
 * BR-D04: Increments version on resubmission after rejection.
 */
export async function startWork(
  orgId: string,
  id: string,
  userId: string,
  currentStatus: DeliverableStatus,
  currentVersion: number
): Promise<void> {
  const isResubmission = currentStatus === 'rejected';
  await updateDoc(doc(db, COLLECTIONS.deliverables(orgId), id), {
    status:           'in_progress',
    version:          isResubmission ? currentVersion + 1 : currentVersion,
    rejectionFeedback: isResubmission ? null : undefined,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Accept a deliverable.
 * BR-D03: Records reviewer name, role, and timestamp.
 */
export async function acceptDeliverable(
  orgId: string,
  id: string,
  userId: string,
  reviewer: { name: string; role?: string; stakeholderId: string }
): Promise<void> {
  const signOff: ClientSignOff = {
    acceptedAt:   new Date(),
    acceptedBy:   reviewer.name,
    acceptedById: reviewer.stakeholderId,
    role:         reviewer.role,
  };
  await updateDoc(doc(db, COLLECTIONS.deliverables(orgId), id), {
    status:    'accepted' as DeliverableStatus,
    signOff,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Reject a deliverable.
 * BR-D02: Rejection requires written feedback.
 */
export async function rejectDeliverable(
  orgId: string,
  id: string,
  userId: string,
  feedback: string
): Promise<void> {
  if (!feedback.trim()) {
    throw new Error('BR-D02: Rejection requires written feedback');
  }
  await updateDoc(doc(db, COLLECTIONS.deliverables(orgId), id), {
    status:            'rejected' as DeliverableStatus,
    rejectionFeedback: feedback,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Archive (soft delete).
 */
export async function archiveDeliverable(
  orgId: string,
  id: string,
  userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.deliverables(orgId), id), {
    isDeleted: true,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}
