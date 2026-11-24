/**
 * Goal Service — Firestore CRUD for Client Goals
 * Updated for Foundation Data Model: LocalizedText, flat KPI fields, ownerStakeholderId
 */

import {
  collection, doc, getDocs, addDoc, updateDoc,
  serverTimestamp, query, orderBy, Timestamp, increment,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { ClientGoal, KPI, LocalizedText } from '@/lib/types';

// ─── Helpers ───────────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return new Date();
}

function toLocalizedText(v: unknown): LocalizedText {
  if (v && typeof v === 'object' && 'ar' in v) return v as LocalizedText;
  const s = (v as string) ?? '';
  return { ar: s, en: s };
}

/** Calculate progress — works with both new flat model and legacy KPI array */
function calcProgress(data: Record<string, unknown>): number {
  // New flat model
  if (data.targetValue && Number(data.targetValue) > 0) {
    return Math.min(100, Math.round((Number(data.currentValue ?? 0) / Number(data.targetValue)) * 100));
  }
  // Legacy KPI array
  const kpis = (data.kpis as KPI[]) ?? [];
  if (!kpis.length) return 0;
  const pcts = kpis.map(k =>
    k.targetValue > 0 ? Math.min(100, (k.currentValue / k.targetValue) * 100) : 0
  );
  return Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
}

function hydrateGoal(id: string, data: Record<string, unknown>): ClientGoal {
  return {
    id,
    orgId:    data.orgId    as string,
    clientId: data.clientId as string,
    // New bilingual fields
    name:        toLocalizedText(data.name),
    description: toLocalizedText(data.description),
    kpiName:     toLocalizedText(data.kpiName ?? (Array.isArray(data.kpis) && data.kpis.length > 0 ? (data.kpis[0] as any)?.name : '') ?? ''),
    targetValue:  Number(data.targetValue  ?? 0),
    currentValue: Number(data.currentValue ?? 0),
    unit:         (data.unit as string) ?? '',
    // New owner field
    ownerStakeholderId: (data.ownerStakeholderId as string) ?? '',
    // Legacy fields preserved for backward compat
    nameEn:    (data.nameEn    as string) ?? undefined,
    ownerName: (data.ownerName as string) ?? undefined,
    ownerRole: (data.ownerRole as string) ?? undefined,
    kpis:      (data.kpis as KPI[]) ?? undefined,
    priority:          (data.priority as ClientGoal['priority']) ?? 'medium',
    status:            (data.status   as ClientGoal['status'])   ?? 'draft',
    linkedProjectIds:  (data.linkedProjectIds as string[]) ?? [],
    progressPercentage: calcProgress(data),
    targetDate: data.targetDate ? toDate(data.targetDate) : undefined,
    createdBy:  data.createdBy as string,
    updatedBy:  data.updatedBy as string,
    createdAt:  toDate(data.createdAt),
    updatedAt:  toDate(data.updatedAt),
    isDeleted:  Boolean(data.isDeleted ?? false),
  };
}

// ─── Goal CRUD ─────────────────────────────────────────────────────────────

export async function getGoals(orgId: string, clientId: string): Promise<ClientGoal[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.goals(orgId, clientId)),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs
    .map(d => hydrateGoal(d.id, d.data()))
    .filter(g => !g.isDeleted);
}

export type CreateGoalInput = {
  clientId: string;
  name:        LocalizedText;
  description?: LocalizedText;
  kpiName?:    LocalizedText;
  targetValue?:  number;
  currentValue?: number;
  unit?:         string;
  priority: ClientGoal['priority'];
  /** Defaults to 'draft'; only 'active' goals can be linked to projects */
  status?:  ClientGoal['status'];
  ownerStakeholderId?: string;
  /** @deprecated use ownerStakeholderId */
  ownerName?: string;
  ownerRole?: string;
  targetDate?: Date;
};

export async function createGoal(
  orgId: string,
  userId: string,
  input: CreateGoalInput
): Promise<string> {
  const progressPercentage =
    input.targetValue && input.targetValue > 0
      ? Math.min(100, Math.round(((input.currentValue ?? 0) / input.targetValue) * 100))
      : 0;

  const ref = await addDoc(
    collection(db, COLLECTIONS.goals(orgId, input.clientId)),
    {
      orgId,
      clientId:    input.clientId,
      name:        input.name,
      description: input.description ?? { ar: '', en: '' },
      kpiName:     input.kpiName     ?? { ar: '', en: '' },
      targetValue:  input.targetValue  ?? 0,
      currentValue: input.currentValue ?? 0,
      unit:         input.unit         ?? '',
      ownerStakeholderId: input.ownerStakeholderId ?? '',
      ownerName:   input.ownerName ?? '',
      ownerRole:   input.ownerRole ?? '',
      priority:    input.priority,
      status:      input.status ?? 'draft',
      linkedProjectIds:  [],
      progressPercentage,
      targetDate:  input.targetDate ?? null,
      isDeleted:   false,
      createdBy:   userId,
      updatedBy:   userId,
      createdAt:   serverTimestamp(),
      updatedAt:   serverTimestamp(),
    }
  );

  // Increment denormalised goalsCount on client
  try {
    await updateDoc(
      doc(db, COLLECTIONS.clients(orgId), input.clientId),
      { goalsCount: increment(1), updatedAt: serverTimestamp() }
    );
  } catch {
    // Non-critical — count sync failure doesn't block goal creation
  }

  return ref.id;
}

export type UpdateGoalInput = Partial<Omit<CreateGoalInput, 'clientId'>> & {
  status?:           ClientGoal['status'];
  currentValue?:     number;
  progressPercentage?: number;
  linkedProjectIds?: string[];
};

export async function updateGoal(
  orgId: string,
  clientId: string,
  goalId: string,
  userId: string,
  input: UpdateGoalInput
): Promise<void> {
  const updateData: Record<string, unknown> = {
    ...input,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };

  // Recalculate progress if KPI values changed
  if (input.currentValue !== undefined || input.targetValue !== undefined) {
    // Will be recalculated on next hydrate; also store flat
  }

  await updateDoc(
    doc(db, COLLECTIONS.goals(orgId, clientId), goalId),
    updateData
  );
}

export async function archiveGoal(
  orgId: string,
  clientId: string,
  goalId: string,
  userId: string
): Promise<void> {
  await updateDoc(
    doc(db, COLLECTIONS.goals(orgId, clientId), goalId),
    {
      isDeleted: true,
      status:    'cancelled',
      updatedBy: userId,
      updatedAt: serverTimestamp(),
    }
  );
}
