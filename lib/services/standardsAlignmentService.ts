/**
 * Standards Alignment Service — Sprint 2L
 *
 * Manages a configurable standards alignment layer for PMO entities.
 * Frameworks and controls are org-entered; this service does NOT auto-seed
 * ISO clauses or claim any external certification.
 *
 * Collections:
 *   organizations/{orgId}/standardFrameworks
 *   organizations/{orgId}/standardFrameworks/{frameworkId}/controls
 *   organizations/{orgId}/standardAlignments
 *
 * alignmentStatus is a self-assessment only — no external validation implied.
 */

import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  StandardFramework,
  StandardControl,
  StandardAlignment,
} from '@/lib/types';

// ---- Date helpers ----

function toDate(v: unknown): Date {
  if (v instanceof Date) return v;
  if (v instanceof Timestamp) return v.toDate();
  return new Date();
}
function toOptDate(v: unknown): Date | undefined {
  if (!v) return undefined;
  return toDate(v);
}

// ---- Hydration ----

function hydrateFramework(id: string, data: Record<string, unknown>): StandardFramework {
  return {
    id,
    orgId:       data.orgId       as string | undefined,
    code:        (data.code       as string) ?? '',
    name:        (data.name       as string) ?? '',
    description: data.description as string | undefined,
    version:     data.version     as string | undefined,
    status:      (data.status as StandardFramework['status']) ?? 'active',
    createdAt:   toOptDate(data.createdAt),
    updatedAt:   toOptDate(data.updatedAt),
    createdBy:   data.createdBy   as string | undefined,
    updatedBy:   data.updatedBy   as string | undefined,
  };
}

function hydrateControl(id: string, data: Record<string, unknown>): StandardControl {
  return {
    id,
    frameworkId:     (data.frameworkId as string) ?? '',
    code:            (data.code        as string) ?? '',
    title:           (data.title       as string) ?? '',
    description:     data.description  as string | undefined,
    domain:          data.domain       as string | undefined,
    parentControlId: data.parentControlId as string | undefined,
    status:          (data.status as StandardControl['status']) ?? 'active',
    createdAt:       toOptDate(data.createdAt),
    updatedAt:       toOptDate(data.updatedAt),
    createdBy:       data.createdBy    as string | undefined,
    updatedBy:       data.updatedBy    as string | undefined,
  };
}

function hydrateAlignment(id: string, data: Record<string, unknown>): StandardAlignment {
  return {
    id,
    orgId:           (data.orgId       as string) ?? '',
    frameworkId:     (data.frameworkId as string) ?? '',
    controlId:       data.controlId    as string | undefined,
    targetType:      (data.targetType  as StandardAlignment['targetType']) ?? 'project',
    targetId:        (data.targetId    as string) ?? '',
    alignmentStatus: (data.alignmentStatus as StandardAlignment['alignmentStatus']) ?? 'not_assessed',
    rationale:       data.rationale    as string | undefined,
    evidenceIds:     (data.evidenceIds as string[]) ?? undefined,
    assessedBy:      data.assessedBy   as string | undefined,
    assessedAt:      toOptDate(data.assessedAt),
    createdAt:       toOptDate(data.createdAt),
    updatedAt:       toOptDate(data.updatedAt),
    createdBy:       data.createdBy    as string | undefined,
    updatedBy:       data.updatedBy    as string | undefined,
  };
}

// ---- Input types ----

export type CreateFrameworkInput = {
  code:         string;
  name:         string;
  description?: string;
  version?:     string;
  status?:      StandardFramework['status'];
};

export type CreateControlInput = {
  frameworkId:     string;
  code:            string;
  title:           string;
  description?:    string;
  domain?:         string;
  parentControlId?: string;
  status?:         StandardControl['status'];
};

export type CreateAlignmentInput = {
  frameworkId:      string;
  controlId?:       string;
  targetType:       StandardAlignment['targetType'];
  targetId:         string;
  alignmentStatus?: StandardAlignment['alignmentStatus'];
  rationale?:       string;
  evidenceIds?:     string[];
  assessedBy?:      string;
  assessedAt?:      Date;
};

export type UpdateAlignmentInput = Partial<Pick<
  CreateAlignmentInput,
  'alignmentStatus' | 'rationale' | 'evidenceIds' | 'assessedBy' | 'assessedAt' | 'controlId'
>>;

// ---- Standard Frameworks ----

export async function getStandardFrameworks(
  orgId?: string
): Promise<StandardFramework[]> {
  if (!orgId) return [];
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.standardFrameworks(orgId)),
      where('status', '!=', 'archived'),
      orderBy('status'),
      orderBy('createdAt', 'desc'),
    )
  );
  return snap.docs.map(d => hydrateFramework(d.id, d.data() as Record<string, unknown>));
}

export async function createStandardFramework(
  orgId:  string,
  userId: string,
  input:  CreateFrameworkInput,
): Promise<string> {
  const payload: Record<string, unknown> = {
    orgId,
    code:      input.code.trim(),
    name:      input.name.trim(),
    status:    input.status ?? 'active',
    createdBy: userId,
    updatedBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.description?.trim()) payload.description = input.description.trim();
  if (input.version?.trim())     payload.version     = input.version.trim();

  const ref = await addDoc(
    collection(db, COLLECTIONS.standardFrameworks(orgId)),
    payload
  );
  return ref.id;
}

// ---- Standard Controls ----

export async function getStandardControls(
  orgId:       string,
  frameworkId: string,
): Promise<StandardControl[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.standardControls(orgId, frameworkId)),
      where('status', '!=', 'archived'),
      orderBy('status'),
      orderBy('code'),
    )
  );
  return snap.docs.map(d => hydrateControl(d.id, d.data() as Record<string, unknown>));
}

export async function createStandardControl(
  orgId:  string,
  userId: string,
  input:  CreateControlInput,
): Promise<string> {
  const payload: Record<string, unknown> = {
    frameworkId: input.frameworkId,
    code:        input.code.trim(),
    title:       input.title.trim(),
    status:      input.status ?? 'active',
    createdBy:   userId,
    updatedBy:   userId,
    createdAt:   serverTimestamp(),
    updatedAt:   serverTimestamp(),
  };
  if (input.description?.trim())    payload.description    = input.description.trim();
  if (input.domain?.trim())         payload.domain         = input.domain.trim();
  if (input.parentControlId?.trim()) payload.parentControlId = input.parentControlId.trim();

  const ref = await addDoc(
    collection(db, COLLECTIONS.standardControls(orgId, input.frameworkId)),
    payload
  );
  return ref.id;
}

// ---- Standard Alignments ----

export async function getStandardAlignments(
  orgId:       string,
  targetType?: StandardAlignment['targetType'],
  targetId?:   string,
): Promise<StandardAlignment[]> {
  const col = collection(db, COLLECTIONS.standardAlignments(orgId));
  let snap;

  if (targetType && targetId) {
    snap = await getDocs(query(col,
      where('targetType', '==', targetType),
      where('targetId',   '==', targetId),
      orderBy('createdAt', 'desc'),
    ));
  } else if (targetType) {
    snap = await getDocs(query(col,
      where('targetType', '==', targetType),
      orderBy('createdAt', 'desc'),
    ));
  } else {
    snap = await getDocs(query(col, orderBy('createdAt', 'desc')));
  }

  return snap.docs.map(d => hydrateAlignment(d.id, d.data() as Record<string, unknown>));
}

export async function createStandardAlignment(
  orgId:  string,
  userId: string,
  input:  CreateAlignmentInput,
): Promise<string> {
  const payload: Record<string, unknown> = {
    orgId,
    frameworkId:     input.frameworkId,
    targetType:      input.targetType,
    targetId:        input.targetId,
    alignmentStatus: input.alignmentStatus ?? 'not_assessed',
    createdBy:       userId,
    updatedBy:       userId,
    createdAt:       serverTimestamp(),
    updatedAt:       serverTimestamp(),
  };
  if (input.controlId?.trim())   payload.controlId   = input.controlId.trim();
  if (input.rationale?.trim())   payload.rationale   = input.rationale.trim();
  if (input.assessedBy?.trim())  payload.assessedBy  = input.assessedBy.trim();
  if (input.assessedAt)          payload.assessedAt  = input.assessedAt;
  if (input.evidenceIds?.length) payload.evidenceIds = input.evidenceIds;

  const ref = await addDoc(
    collection(db, COLLECTIONS.standardAlignments(orgId)),
    payload
  );
  return ref.id;
}

export async function updateStandardAlignment(
  orgId:       string,
  alignmentId: string,
  userId:      string,
  input:       UpdateAlignmentInput,
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };
  if (input.alignmentStatus !== undefined) patch.alignmentStatus = input.alignmentStatus;
  if (input.rationale       !== undefined) patch.rationale       = input.rationale;
  if (input.controlId       !== undefined) patch.controlId       = input.controlId;
  if (input.assessedBy      !== undefined) patch.assessedBy      = input.assessedBy;
  if (input.assessedAt      !== undefined) patch.assessedAt      = input.assessedAt;
  if (input.evidenceIds     !== undefined) patch.evidenceIds     = input.evidenceIds;

  await updateDoc(
    doc(db, COLLECTIONS.standardAlignments(orgId), alignmentId),
    patch
  );
}
