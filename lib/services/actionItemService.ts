/**
 * Action Item Service — Tasks with RACI Matrix
 *
 * Each action item carries a mini RACI:
 *   R (Responsible) — who does the work
 *   A (Accountable) — who is ultimately accountable
 *   C (Consulted)   — who is consulted beforehand
 *   I (Informed)    — who is informed afterwards
 */

import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { ActionItem, ActionItemStatus, Priority, RACIAssignment } from '@/lib/types';

// ─── Date hydration ───────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Date) return v;
  if (v && typeof v === 'object' && 'toDate' in v) return (v as Timestamp).toDate();
  if (typeof v === 'string' || typeof v === 'number') return new Date(v);
  return new Date();
}

function hydrateItem(id: string, data: Record<string, unknown>): ActionItem {
  return {
    ...(data as Omit<ActionItem, 'id' | 'createdAt' | 'updatedAt' | 'dueDate' | 'completedAt'>),
    id,
    createdAt:   toDate(data.createdAt),
    updatedAt:   toDate(data.updatedAt),
    dueDate:     data.dueDate ? toDate(data.dueDate) : undefined,
    completedAt: data.completedAt ? toDate(data.completedAt) : undefined,
  } as ActionItem;
}

// ─── Input ────────────────────────────────────────────────────────────────────

export interface CreateActionItemInput {
  titleAr:     string;
  titleEn?:    string;
  description?: { ar: string; en: string };

  responsible:  RACIAssignment;
  accountable?: RACIAssignment;
  consulted?:   RACIAssignment[];
  informed?:    RACIAssignment[];

  priority:  Priority;
  dueDate?:  Date;
  notes?:    string;

  linkedDecisionId?:    string;
  linkedProjectId?:     string;
  linkedDeliverableId?: string;
}

// ─── Auto-generate ref ────────────────────────────────────────────────────────

let _counter = 1;
function genRef(): string {
  return `AI-${String(_counter++).padStart(3, '0')}`;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function getActionItems(
  orgId: string,
  opts?: { decisionId?: string; projectId?: string }
): Promise<ActionItem[]> {
  let q = query(
    collection(db, COLLECTIONS.actionItems(orgId)),
    where('isDeleted', '==', false),
  );
  if (opts?.decisionId) {
    q = query(
      collection(db, COLLECTIONS.actionItems(orgId)),
      where('linkedDecisionId', '==', opts.decisionId),
      where('isDeleted', '==', false),
    );
  } else if (opts?.projectId) {
    q = query(
      collection(db, COLLECTIONS.actionItems(orgId)),
      where('linkedProjectId', '==', opts.projectId),
      where('isDeleted', '==', false),
    );
  }
  const snap = await getDocs(q);
  const items = snap.docs.map(d => hydrateItem(d.id, d.data() as Record<string, unknown>));
  // Sort: open first, by dueDate
  items.sort((a, b) => {
    const order: Record<ActionItemStatus, number> = { open: 0, in_progress: 1, done: 2, cancelled: 3 };
    const oa = order[a.status] ?? 4;
    const ob = order[b.status] ?? 4;
    if (oa !== ob) return oa - ob;
    return (a.dueDate?.getTime() ?? 0) - (b.dueDate?.getTime() ?? 0);
  });
  return items;
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export async function createActionItem(
  orgId: string,
  userId: string,
  input: CreateActionItemInput,
): Promise<string> {
  const now = serverTimestamp();
  const ref = await addDoc(collection(db, COLLECTIONS.actionItems(orgId)), {
    orgId,
    ref:         genRef(),
    title:       { ar: input.titleAr, en: input.titleEn ?? input.titleAr },
    description: input.description ?? { ar: '', en: '' },
    responsible: input.responsible,
    accountable: input.accountable ?? null,
    consulted:   input.consulted ?? [],
    informed:    input.informed ?? [],
    priority:    input.priority,
    status:      'open' as ActionItemStatus,
    dueDate:     input.dueDate ?? null,
    notes:       input.notes ?? '',
    linkedDecisionId:    input.linkedDecisionId ?? '',
    linkedProjectId:     input.linkedProjectId ?? '',
    linkedDeliverableId: input.linkedDeliverableId ?? '',
    completedAt:  null,
    completedBy:  '',
    isDeleted:    false,
    createdAt:    now,
    updatedAt:    now,
    createdBy:    userId,
    updatedBy:    userId,
  });
  return ref.id;
}

export async function updateActionItemStatus(
  orgId: string,
  id: string,
  userId: string,
  status: ActionItemStatus,
): Promise<void> {
  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  };
  if (status === 'done') {
    patch.completedAt = serverTimestamp();
    patch.completedBy = userId;
  }
  await updateDoc(doc(db, COLLECTIONS.actionItems(orgId), id), patch);
}

export async function updateActionItem(
  orgId: string,
  id: string,
  userId: string,
  updates: Partial<CreateActionItemInput>,
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  };
  if (updates.titleAr) patch.title = { ar: updates.titleAr, en: updates.titleEn ?? updates.titleAr };
  if (updates.responsible) patch.responsible = updates.responsible;
  if (updates.accountable !== undefined) patch.accountable = updates.accountable;
  if (updates.consulted !== undefined) patch.consulted = updates.consulted;
  if (updates.informed !== undefined) patch.informed = updates.informed;
  if (updates.priority) patch.priority = updates.priority;
  if (updates.dueDate !== undefined) patch.dueDate = updates.dueDate;
  if (updates.notes !== undefined) patch.notes = updates.notes;
  await updateDoc(doc(db, COLLECTIONS.actionItems(orgId), id), patch);
}

export async function deleteActionItem(orgId: string, id: string, userId: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.actionItems(orgId), id), {
    isDeleted: true,
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  });
}

/** Returns true if action item is overdue */
export function isActionItemOverdue(item: ActionItem): boolean {
  if (item.status === 'done' || item.status === 'cancelled') return false;
  if (!item.dueDate) return false;
  return item.dueDate < new Date();
}
