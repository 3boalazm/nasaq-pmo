/**
 * Evidence Service — Generic Evidence & Conformance Layer (Sprint 2F)
 *
 * Provides a reusable evidence store attachable to any PMO entity.
 * Designed to support future ISO 21500/21502/21504/38500 alignment
 * WITHOUT hardcoding standards or labels now.
 *
 * Collections:
 *   organizations/{orgId}/evidenceItems
 *   organizations/{orgId}/conformanceRecords
 *
 * No file upload — URL/reference/text evidence only.
 */

import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { EvidenceItem, ConformanceRecord } from '@/lib/types';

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

// ─── Hydration ────────────────────────────────────────────────────────────────

function hydrateEvidence(id: string, data: Record<string, unknown>): EvidenceItem {
  return {
    id,
    orgId:         (data.orgId        as string) ?? '',
    targetType:    (data.targetType   as EvidenceItem['targetType'])   ?? 'project',
    targetId:      (data.targetId     as string) ?? '',
    evidenceType:  (data.evidenceType as EvidenceItem['evidenceType']) ?? 'other',
    title:         (data.title        as string) ?? '',
    description:   data.description   as string | undefined,
    url:           data.url           as string | undefined,
    referenceCode: data.referenceCode as string | undefined,
    ownerId:       data.ownerId       as string | undefined,
    ownerName:     data.ownerName     as string | undefined,
    evidenceDate:  toOptDate(data.evidenceDate),
    status:        (data.status as EvidenceItem['status']) ?? 'draft',
    tags:          (data.tags  as string[]) ?? undefined,
    createdAt:     toOptDate(data.createdAt),
    updatedAt:     toOptDate(data.updatedAt),
    createdBy:     data.createdBy as string | undefined,
    updatedBy:     data.updatedBy as string | undefined,
  };
}

function hydrateConformance(id: string, data: Record<string, unknown>): ConformanceRecord {
  return {
    id,
    orgId:           (data.orgId        as string) ?? '',
    targetType:      (data.targetType   as ConformanceRecord['targetType'])   ?? 'project',
    targetId:        (data.targetId     as string) ?? '',
    conformanceArea: (data.conformanceArea as ConformanceRecord['conformanceArea']) ?? 'other',
    status:          (data.status as ConformanceRecord['status']) ?? 'not_assessed',
    rationale:       data.rationale   as string | undefined,
    evidenceIds:     (data.evidenceIds as string[]) ?? undefined,
    assessedBy:      data.assessedBy  as string | undefined,
    assessedAt:      toOptDate(data.assessedAt),
    createdAt:       toOptDate(data.createdAt),
    updatedAt:       toOptDate(data.updatedAt),
    createdBy:       data.createdBy   as string | undefined,
    updatedBy:       data.updatedBy   as string | undefined,
  };
}

// ─── Input types ──────────────────────────────────────────────────────────────

export type CreateEvidenceItemInput = {
  targetType:    EvidenceItem['targetType'];
  targetId:      string;
  title:         string;
  evidenceType?: EvidenceItem['evidenceType'];
  description?:  string;
  url?:          string;
  referenceCode?: string;
  ownerName?:    string;
  ownerId?:      string;
  evidenceDate?: Date;
  status?:       EvidenceItem['status'];
  tags?:         string[];
};

export type UpdateEvidenceItemInput = Partial<Omit<CreateEvidenceItemInput, 'targetType' | 'targetId'>>;

export type CreateConformanceRecordInput = {
  targetType:       ConformanceRecord['targetType'];
  targetId:         string;
  conformanceArea?: ConformanceRecord['conformanceArea'];
  status?:          ConformanceRecord['status'];
  rationale?:       string;
  evidenceIds?:     string[];
  assessedBy?:      string;
  assessedAt?:      Date;
};

export type UpdateConformanceRecordInput = Partial<Omit<CreateConformanceRecordInput, 'targetType' | 'targetId'>>;

// ─── Evidence Items CRUD ──────────────────────────────────────────────────────

/**
 * Query evidence items.
 * Filter by targetType and/or targetId to scope results.
 */
export async function getEvidenceItems(
  orgId:       string,
  targetType?: EvidenceItem['targetType'],
  targetId?:   string
): Promise<EvidenceItem[]> {
  const col = collection(db, COLLECTIONS.evidenceItems(orgId));
  let snap;

  if (targetType && targetId) {
    snap = await getDocs(query(col,
      where('targetType', '==', targetType),
      where('targetId',   '==', targetId),
      orderBy('createdAt', 'desc')
    ));
  } else if (targetType) {
    snap = await getDocs(query(col,
      where('targetType', '==', targetType),
      orderBy('createdAt', 'desc')
    ));
  } else {
    snap = await getDocs(query(col, orderBy('createdAt', 'desc')));
  }

  return snap.docs.map(d => hydrateEvidence(d.id, d.data() as Record<string, unknown>));
}

/** Create a new evidence item */
export async function createEvidenceItem(
  orgId:  string,
  userId: string,
  input:  CreateEvidenceItemInput
): Promise<string> {
  const payload: Record<string, unknown> = {
    orgId,
    targetType:   input.targetType,
    targetId:     input.targetId,
    title:        input.title.trim(),
    evidenceType: input.evidenceType ?? 'other',
    status:       input.status ?? 'draft',
    createdBy:    userId,
    updatedBy:    userId,
    createdAt:    serverTimestamp(),
    updatedAt:    serverTimestamp(),
  };
  if (input.description?.trim())  payload.description  = input.description.trim();
  if (input.url?.trim())          payload.url          = input.url.trim();
  if (input.referenceCode?.trim()) payload.referenceCode = input.referenceCode.trim();
  if (input.ownerName?.trim())    payload.ownerName    = input.ownerName.trim();
  if (input.ownerId?.trim())      payload.ownerId      = input.ownerId.trim();
  if (input.evidenceDate)         payload.evidenceDate = input.evidenceDate;
  if (input.tags?.length)         payload.tags         = input.tags;

  const ref = await addDoc(collection(db, COLLECTIONS.evidenceItems(orgId)), payload);
  return ref.id;
}

/** Partial update of an evidence item */
export async function updateEvidenceItem(
  orgId:      string,
  evidenceId: string,
  userId:     string,
  input:      UpdateEvidenceItemInput
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };
  if (input.title        !== undefined) patch.title        = input.title;
  if (input.evidenceType !== undefined) patch.evidenceType = input.evidenceType;
  if (input.description  !== undefined) patch.description  = input.description;
  if (input.url          !== undefined) patch.url          = input.url;
  if (input.referenceCode !== undefined) patch.referenceCode = input.referenceCode;
  if (input.ownerName    !== undefined) patch.ownerName    = input.ownerName;
  if (input.ownerId      !== undefined) patch.ownerId      = input.ownerId;
  if (input.status       !== undefined) patch.status       = input.status;
  if (input.tags         !== undefined) patch.tags         = input.tags;
  if (input.evidenceDate !== undefined) patch.evidenceDate = input.evidenceDate;

  await updateDoc(doc(db, COLLECTIONS.evidenceItems(orgId), evidenceId), patch);
}

// ─── Conformance Records CRUD ─────────────────────────────────────────────────

/**
 * Query conformance records.
 * Filter by targetType and/or targetId.
 */
export async function getConformanceRecords(
  orgId:       string,
  targetType?: ConformanceRecord['targetType'],
  targetId?:   string
): Promise<ConformanceRecord[]> {
  const col = collection(db, COLLECTIONS.conformanceRecords(orgId));
  let snap;

  if (targetType && targetId) {
    snap = await getDocs(query(col,
      where('targetType', '==', targetType),
      where('targetId',   '==', targetId),
      orderBy('createdAt', 'desc')
    ));
  } else if (targetType) {
    snap = await getDocs(query(col,
      where('targetType', '==', targetType),
      orderBy('createdAt', 'desc')
    ));
  } else {
    snap = await getDocs(query(col, orderBy('createdAt', 'desc')));
  }

  return snap.docs.map(d => hydrateConformance(d.id, d.data() as Record<string, unknown>));
}

/** Create a new conformance record */
export async function createConformanceRecord(
  orgId:  string,
  userId: string,
  input:  CreateConformanceRecordInput
): Promise<string> {
  const payload: Record<string, unknown> = {
    orgId,
    targetType:      input.targetType,
    targetId:        input.targetId,
    conformanceArea: input.conformanceArea ?? 'other',
    status:          input.status          ?? 'not_assessed',
    createdBy:       userId,
    updatedBy:       userId,
    createdAt:       serverTimestamp(),
    updatedAt:       serverTimestamp(),
  };
  if (input.rationale?.trim())   payload.rationale   = input.rationale.trim();
  if (input.assessedBy?.trim())  payload.assessedBy  = input.assessedBy.trim();
  if (input.assessedAt)          payload.assessedAt  = input.assessedAt;
  if (input.evidenceIds?.length) payload.evidenceIds = input.evidenceIds;

  const ref = await addDoc(collection(db, COLLECTIONS.conformanceRecords(orgId)), payload);
  return ref.id;
}

/** Partial update of a conformance record */
export async function updateConformanceRecord(
  orgId:          string,
  conformanceId:  string,
  userId:         string,
  input:          UpdateConformanceRecordInput
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };
  if (input.conformanceArea !== undefined) patch.conformanceArea = input.conformanceArea;
  if (input.status          !== undefined) patch.status          = input.status;
  if (input.rationale       !== undefined) patch.rationale       = input.rationale;
  if (input.evidenceIds     !== undefined) patch.evidenceIds     = input.evidenceIds;
  if (input.assessedBy      !== undefined) patch.assessedBy      = input.assessedBy;
  if (input.assessedAt      !== undefined) patch.assessedAt      = input.assessedAt;

  await updateDoc(doc(db, COLLECTIONS.conformanceRecords(orgId), conformanceId), patch);
}
