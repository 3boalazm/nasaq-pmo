/**
 * Benefit Service — CRUD for Benefits Realization (Sprint 2E)
 *
 * Handles both new Sprint 2E format and existing legacy Benefit records.
 * Legacy records use:  baseline/target/actual, description.ar, type, achievementPercentage
 * New records use:     baselineValue/targetValue/actualValue, name, category
 *
 * Both formats coexist in organizations/{orgId}/benefits collection.
 * Backward compatibility is maintained via optional field aliasing.
 *
 * Also manages BenefitCheckpoint records in:
 *   organizations/{orgId}/benefitCheckpoints
 */

import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { Benefit, BenefitCheckpoint, BenefitStatus } from '@/lib/types';

// ─── Date helpers ─────────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Date) return v;
  if (v instanceof Timestamp) return v.toDate();
  return new Date();
}
function toOptDate(v: unknown): Date | undefined {
  if (!v) return undefined;
  return toDate(v);
}

// ─── Ref generator ────────────────────────────────────────────────────────────

async function generateBenefitRef(orgId: string): Promise<string> {
  const snap = await getDocs(collection(db, COLLECTIONS.benefits(orgId)));
  const num  = (snap.size + 1).toString().padStart(3, '0');
  return `BEN-${num}`;
}

// ─── Hydration — handles both legacy and new format ───────────────────────────

function hydrateBenefit(id: string, data: Record<string, unknown>): Benefit {
  // Support both new (Sprint 2E) and legacy field names
  const baseline = Number(data.baselineValue ?? data.baseline ?? 0);
  const target   = Number(data.targetValue   ?? data.target   ?? 0);
  const actual   = Number(data.actualValue   ?? data.actual   ?? 0);

  // Compute achievementPercentage for new records that don't have it pre-computed
  const storedPct = data.achievementPercentage != null
    ? Number(data.achievementPercentage)
    : (target > 0 ? Math.round((actual / target) * 100) : 0);

  // Description: support both LocalizedText and flat string
  let description: { ar: string; en: string };
  if (data.description && typeof data.description === 'object' && 'ar' in (data.description as object)) {
    description = data.description as { ar: string; en: string };
  } else {
    const nameStr = (data.name as string) ?? (data.title as string) ?? '';
    description = { ar: nameStr, en: nameStr };
  }

  return {
    id,
    orgId:                 (data.orgId as string) ?? '',
    ref:                   (data.ref   as string) ?? id.slice(0, 6).toUpperCase(),
    title:                 data.title  as string | undefined,
    description,
    owner:                 (data.owner as string) ?? (data.ownerName as string) ?? '',
    type:                  (data.type  as Benefit['type'])   ?? 'other',
    baseline,
    target,
    actual,
    achievementPercentage: storedPct,
    unit:                  (data.unit  as string) ?? '',
    status:                (data.status as BenefitStatus)    ?? 'planned',
    projectId:             data.projectId  as string | undefined,
    reviewDate:            toOptDate(data.reviewDate),
    measurementDate:       toOptDate(data.measurementDate),
    // Sprint 2E fields
    name:                    data.name                    as string | undefined,
    category:                data.category                as Benefit['category'],
    baselineValue:           data.baselineValue != null ? Number(data.baselineValue) : undefined,
    targetValue:             data.targetValue   != null ? Number(data.targetValue)   : undefined,
    actualValue:             data.actualValue   != null ? Number(data.actualValue)   : undefined,
    ownerId:                 data.ownerId                 as string | undefined,
    ownerName:               data.ownerName               as string | undefined,
    requestId:               data.requestId               as string | undefined,
    strategicObjectiveId:    data.strategicObjectiveId    as string | undefined,
    plannedRealizationDate:  toOptDate(data.plannedRealizationDate),
    actualRealizationDate:   toOptDate(data.actualRealizationDate),
    measurementMethod:       data.measurementMethod       as string | undefined,
    evidenceIds:             (data.evidenceIds as string[]) ?? undefined,
    notes:                   data.notes                   as string | undefined,
    // AuditFields
    createdAt:  toDate(data.createdAt),
    updatedAt:  toDate(data.updatedAt),
    createdBy:  (data.createdBy as string) ?? '',
    updatedBy:  (data.updatedBy as string) ?? '',
    isDeleted:  Boolean(data.isDeleted ?? false),
  };
}

function hydrateCheckpoint(id: string, data: Record<string, unknown>): BenefitCheckpoint {
  return {
    id,
    orgId:          (data.orgId      as string) ?? '',
    benefitId:      (data.benefitId  as string) ?? '',
    checkpointDate: toDate(data.checkpointDate),
    actualValue:    data.actualValue != null ? Number(data.actualValue) : undefined,
    status:         data.status      as BenefitStatus | undefined,
    comment:        data.comment     as string | undefined,
    evidenceIds:    (data.evidenceIds as string[]) ?? undefined,
    createdAt:      toOptDate(data.createdAt),
    updatedAt:      toOptDate(data.updatedAt),
    createdBy:      data.createdBy   as string | undefined,
    updatedBy:      data.updatedBy   as string | undefined,
  };
}

// ─── Input types ──────────────────────────────────────────────────────────────

export type CreateBenefitInput = {
  name:         string;
  projectId?:   string;
  requestId?:   string;
  strategicObjectiveId?: string;
  category?:    Benefit['category'];
  baselineValue?: number;
  targetValue?:   number;
  actualValue?:   number;
  unit?:          string;
  ownerId?:       string;
  ownerName?:     string;
  status?:        BenefitStatus;
  plannedRealizationDate?: Date;
  measurementMethod?: string;
  evidenceIds?: string[];
  notes?:       string;
};

export type UpdateBenefitInput = Partial<CreateBenefitInput> & {
  actualValue?:          number;
  actualRealizationDate?: Date;
  status?:               BenefitStatus;
};

export type CreateBenefitCheckpointInput = {
  benefitId:      string;
  checkpointDate: Date;
  actualValue?:   number;
  status?:        BenefitStatus;
  comment?:       string;
  evidenceIds?:   string[];
};

// ─── Filter type ──────────────────────────────────────────────────────────────

export type BenefitFilters = {
  status?:    BenefitStatus;
  category?:  Benefit['category'];
  projectId?: string;
};

// ─── Benefits CRUD ────────────────────────────────────────────────────────────

/** List benefits for org with optional filters */
export async function getBenefits(
  orgId:    string,
  filters?: BenefitFilters
): Promise<Benefit[]> {
  const col = collection(db, COLLECTIONS.benefits(orgId));

  let q;
  if (filters?.projectId) {
    // Backward compat: no isDeleted filter — old Benefit records may lack this field.
    // Add isDeleted filter only when deleteBenefit() function is implemented.
    q = query(col,
      where('projectId', '==', filters.projectId),
      orderBy('createdAt', 'desc')
    );
  } else {
    q = query(col,
      orderBy('createdAt', 'desc')
    );
  }

  const snap = await getDocs(q);
  let items = snap.docs.map(d => hydrateBenefit(d.id, d.data() as Record<string, unknown>));

  // Client-side filter for status/category (avoids composite index requirement)
  if (filters?.status)   items = items.filter(b => b.status   === filters.status);
  if (filters?.category) items = items.filter(b => b.category === filters.category);

  return items;
}

/** List benefits linked to a specific project */
export async function getBenefitsForProject(
  orgId:     string,
  projectId: string
): Promise<Benefit[]> {
  return getBenefits(orgId, { projectId });
}

/** Create a new benefit — writes both new and legacy fields for full compat */
export async function createBenefit(
  orgId:  string,
  userId: string,
  input:  CreateBenefitInput
): Promise<string> {
  const ref = await generateBenefitRef(orgId);

  const baseline = input.baselineValue ?? 0;
  const target   = input.targetValue   ?? 0;
  const actual   = input.actualValue   ?? 0;
  const pct      = target > 0 ? Math.round((actual / target) * 100) : 0;

  const payload: Record<string, unknown> = {
    orgId,
    ref,
    // Sprint 2E primary fields
    name:    input.name,
    status:  input.status  ?? 'planned',
    category: input.category ?? null,
    baselineValue: baseline,
    targetValue:   target,
    actualValue:   actual,
    unit:          input.unit ?? '',
    ownerId:       input.ownerId  ?? null,
    ownerName:     input.ownerName ?? null,
    projectId:     input.projectId ?? null,
    requestId:     input.requestId ?? null,
    strategicObjectiveId: input.strategicObjectiveId ?? null,
    measurementMethod: input.measurementMethod ?? null,
    evidenceIds:   input.evidenceIds ?? [],
    notes:         input.notes ?? null,
    plannedRealizationDate: input.plannedRealizationDate ?? null,
    // Legacy fields — populated for backward compat with existing pages
    description:          { ar: input.name, en: input.name },
    type:                 input.category ?? 'other',
    baseline,
    target,
    actual,
    achievementPercentage: pct,
    owner:                input.ownerName ?? '',
    isDeleted:            false,
    createdBy:            userId,
    updatedBy:            userId,
    createdAt:            serverTimestamp(),
    updatedAt:            serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, COLLECTIONS.benefits(orgId)), payload);
  return docRef.id;
}

/** Update an existing benefit */
export async function updateBenefit(
  orgId:     string,
  benefitId: string,
  userId:    string,
  input:     UpdateBenefitInput
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };

  if (input.name         !== undefined) { patch.name = input.name; patch.description = { ar: input.name, en: input.name }; }
  if (input.status       !== undefined) patch.status       = input.status;
  if (input.category     !== undefined) { patch.category = input.category; patch.type = input.category; }
  if (input.unit         !== undefined) patch.unit         = input.unit;
  if (input.ownerName    !== undefined) { patch.ownerName = input.ownerName; patch.owner = input.ownerName; }
  if (input.ownerId      !== undefined) patch.ownerId      = input.ownerId;
  if (input.notes        !== undefined) patch.notes        = input.notes;
  if (input.measurementMethod !== undefined) patch.measurementMethod = input.measurementMethod;
  if (input.actualRealizationDate !== undefined) patch.actualRealizationDate = input.actualRealizationDate;
  if (input.plannedRealizationDate !== undefined) patch.plannedRealizationDate = input.plannedRealizationDate;

  // Value updates — keep both formats in sync
  if (input.baselineValue !== undefined) { patch.baselineValue = input.baselineValue; patch.baseline = input.baselineValue; }
  if (input.targetValue   !== undefined) { patch.targetValue   = input.targetValue;   patch.target   = input.targetValue; }
  if (input.actualValue   !== undefined) {
    patch.actualValue = input.actualValue;
    patch.actual      = input.actualValue;
    // Recompute achievement percentage
    const targetVal = (input.targetValue ?? 0) > 0 ? input.targetValue! : undefined;
    if (targetVal !== undefined && targetVal > 0) {
      patch.achievementPercentage = Math.round((input.actualValue / targetVal) * 100);
    }
  }

  await updateDoc(doc(db, COLLECTIONS.benefits(orgId), benefitId), patch);
}

// ─── Benefit Checkpoints ──────────────────────────────────────────────────────

/** Record a checkpoint measurement for a benefit */
export async function createBenefitCheckpoint(
  orgId:  string,
  userId: string,
  input:  CreateBenefitCheckpointInput
): Promise<string> {
  const payload: Record<string, unknown> = {
    orgId,
    benefitId:      input.benefitId,
    checkpointDate: input.checkpointDate,
    createdBy:      userId,
    updatedBy:      userId,
    createdAt:      serverTimestamp(),
    updatedAt:      serverTimestamp(),
  };
  if (input.actualValue  !== undefined) payload.actualValue  = input.actualValue;
  if (input.status       !== undefined) payload.status       = input.status;
  if (input.comment?.trim())            payload.comment      = input.comment.trim();
  if (input.evidenceIds?.length)        payload.evidenceIds  = input.evidenceIds;

  const ref = await addDoc(
    collection(db, COLLECTIONS.benefitCheckpoints(orgId)),
    payload
  );
  return ref.id;
}

/**
 * List checkpoints for a benefit, ordered by date descending.
 * TODO (Sprint 3+): This query uses where('benefitId') + orderBy('checkpointDate'),
 * which requires a Firestore composite index on benefitCheckpoints collection.
 * Create index via Firebase Console or firestore.indexes.json before shipping to prod.
 */
export async function getBenefitCheckpoints(
  orgId:     string,
  benefitId: string
): Promise<BenefitCheckpoint[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.benefitCheckpoints(orgId)),
      where('benefitId', '==', benefitId),
      orderBy('checkpointDate', 'desc')
    )
  );
  return snap.docs.map(d => hydrateCheckpoint(d.id, d.data() as Record<string, unknown>));
}
