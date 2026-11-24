/**
 * Request Service — Firestore CRUD for Project Requests
 * Includes auto priority scoring and approval workflow
 * Sprint 2A: Demand Intake Context fields added
 * Sprint 2B: Request-to-Project conversion foundation
 */

import {
  collection, doc, getDocs, getDoc,
  addDoc, updateDoc, serverTimestamp,
  query, orderBy, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { ProjectRequest, PriorityScore, ApprovalRecord, LocalizedText } from '@/lib/types';
import { createProject } from '@/lib/services/projectService';

// ─── Priority Scoring Algorithm ────────────────────────────────────────────

const URGENCY_WEIGHTS: Record<string, number> = {
  critical: 40,
  high:     30,
  medium:   20,
  low:      10,
};

const ALIGNMENT_WEIGHTS: Record<number, number> = {
  1: 6,
  2: 18,
  3: 30,
};

const VALUE_WEIGHTS: Record<string, number> = {
  very_high: 20,
  high:      15,
  medium:    10,
  low:        5,
};

const EFFORT_WEIGHTS: Record<string, number> = {
  small:       10,
  medium:       7,
  large:        4,
  extra_large:  1,
};

export function calculatePriorityScore(
  urgency: ProjectRequest['urgency'],
  linkedGoalCount: number,
  estimatedValue: number,
  estimatedSize: ProjectRequest['estimatedSize']
): PriorityScore {
  const urgencyScore = URGENCY_WEIGHTS[urgency] ?? 10;

  const alignmentKey = Math.min(linkedGoalCount, 3);
  const strategicAlignmentScore = ALIGNMENT_WEIGHTS[alignmentKey] ?? 6;

  let valueCategory = 'low';
  if (estimatedValue > 5_000_000) valueCategory = 'very_high';
  else if (estimatedValue > 1_000_000) valueCategory = 'high';
  else if (estimatedValue > 200_000) valueCategory = 'medium';
  const estimatedValueScore = VALUE_WEIGHTS[valueCategory] ?? 5;

  const effortInverseScore = EFFORT_WEIGHTS[estimatedSize] ?? 7;

  return {
    urgency:            urgencyScore,
    strategicAlignment: strategicAlignmentScore,
    estimatedValue:     estimatedValueScore,
    effortInverse:      effortInverseScore,
    total: urgencyScore + strategicAlignmentScore + estimatedValueScore + effortInverseScore,
  };
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return new Date();
}

function hydrateRequest(id: string, data: Record<string, unknown>): ProjectRequest {
  const approval = data.approvalRecord as Record<string, unknown> | undefined;

  return {
    id,
    orgId:       data.orgId as string,
    clientId:    data.clientId as string,
    clientName:  data.clientName as string,
    linkedGoalIds:   (data.linkedGoalIds as string[]) ?? [],
    linkedGoalNames: (data.linkedGoalNames as string[]) ?? [],
    title:    data.title as string,
    titleEn:  (data.titleEn as string) ?? '',
    businessNeed:    data.businessNeed as string,
    expectedOutcome: data.expectedOutcome as string,
    urgency:         (data.urgency as ProjectRequest['urgency']) ?? 'medium',
    estimatedValue:  Number(data.estimatedValue ?? 0),
    estimatedSize:   (data.estimatedSize as ProjectRequest['estimatedSize']) ?? 'medium',
    sponsorName:     (data.sponsorName as string) ?? '',
    priorityScore:   (data.priorityScore as PriorityScore) ?? {
      urgency: 0, strategicAlignment: 0, estimatedValue: 0, effortInverse: 0, total: 0
    },
    status: (data.status as ProjectRequest['status']) ?? 'draft',
    approvalRecord: approval
      ? {
          decision:     approval.decision as ApprovalRecord['decision'],
          decidedBy:    approval.decidedBy as string,
          decidedByName: approval.decidedByName as string,
          decidedAt:    toDate(approval.decidedAt),
          rationale:    approval.rationale as string,
          deferredUntil: approval.deferredUntil
            ? toDate(approval.deferredUntil)
            : undefined,
        }
      : undefined,
    convertedProjectId: data.convertedProjectId as string | undefined,
    // ── Sprint 1A — ICT PMO Extension ──────────────────────────────────────
    requestingEntityId:      data.requestingEntityId as string | undefined,
    requestingEntityName:    data.requestingEntityName as LocalizedText | undefined,
    deliveryType:            data.deliveryType as ProjectRequest['deliveryType'] | undefined,
    estimatedDurationBucket: data.estimatedDurationBucket as ProjectRequest['estimatedDurationBucket'] | undefined,
    preferredCommitteeId:    data.preferredCommitteeId as string | undefined,
    // ── Sprint 2A — Demand Intake Context ──────────────────────────────────
    beneficiaryEntityId:   data.beneficiaryEntityId   as string | undefined,
    organizationEntityId:  data.organizationEntityId  as string | undefined,
    requestOwnerId:        data.requestOwnerId        as string | undefined,
    businessJustification: data.businessJustification as string | undefined,
    urgencyReason:         data.urgencyReason         as string | undefined,
    strategicObjectiveId:  data.strategicObjectiveId  as string | undefined,
    linkedProjectId:       data.linkedProjectId       as string | undefined,
    // ── Audit Fields ────────────────────────────────────────────────────────
    createdBy:  data.createdBy as string,
    updatedBy:  data.updatedBy as string,
    createdAt:  toDate(data.createdAt),
    updatedAt:  toDate(data.updatedAt),
    isDeleted:  Boolean(data.isDeleted ?? false),
  };
}

// ─── Request CRUD ──────────────────────────────────────────────────────────

export async function getRequests(orgId: string): Promise<ProjectRequest[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.projectRequests(orgId)),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs
    .map(d => hydrateRequest(d.id, d.data()))
    .filter(r => !r.isDeleted);
}

export async function getRequest(orgId: string, requestId: string): Promise<ProjectRequest | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId));
  if (!snap.exists()) return null;
  const req = hydrateRequest(snap.id, snap.data());
  return req.isDeleted ? null : req;
}

// ─── CreateRequestInput ────────────────────────────────────────────────────

export type CreateRequestInput = {
  clientId:       string;
  clientName:     string;
  linkedGoalIds:  string[];
  linkedGoalNames: string[];
  title:           string;
  titleEn?:        string;
  businessNeed:    string;
  expectedOutcome: string;
  urgency:         ProjectRequest['urgency'];
  estimatedValue:  number;
  estimatedSize:   ProjectRequest['estimatedSize'];
  sponsorName:     string;
  // Sprint 2A — Demand Intake Context (all optional)
  requestingEntityId?:    string;
  beneficiaryEntityId?:   string;
  organizationEntityId?:  string;
  requestOwnerId?:        string;
  businessJustification?: string;
  urgencyReason?:         string;
  strategicObjectiveId?:  string;
};

// ─── Helper: strip empty strings before Firestore write ───────────────────

function pickDemandContext(input: CreateRequestInput): Record<string, string> {
  const fields: (keyof CreateRequestInput)[] = [
    'requestingEntityId', 'beneficiaryEntityId', 'organizationEntityId',
    'requestOwnerId', 'businessJustification', 'urgencyReason', 'strategicObjectiveId',
  ];
  const result: Record<string, string> = {};
  for (const key of fields) {
    const val = input[key] as string | undefined;
    if (val && val.trim()) result[key] = val.trim();
  }
  return result;
}

export async function createRequest(
  orgId: string,
  userId: string,
  input: CreateRequestInput
): Promise<string> {
  const priorityScore = calculatePriorityScore(
    input.urgency,
    input.linkedGoalIds.length,
    input.estimatedValue,
    input.estimatedSize
  );

  const {
    requestingEntityId: _a, beneficiaryEntityId: _b, organizationEntityId: _c,
    requestOwnerId: _d, businessJustification: _e, urgencyReason: _f,
    strategicObjectiveId: _g,
    ...coreInput
  } = input;

  const demandContext = pickDemandContext(input);

  const ref = await addDoc(
    collection(db, COLLECTIONS.projectRequests(orgId)),
    {
      orgId,
      ...coreInput,
      titleEn:       coreInput.titleEn ?? '',
      ...demandContext,
      priorityScore,
      status:        'draft',
      isDeleted:     false,
      createdBy:     userId,
      updatedBy:     userId,
      createdAt:     serverTimestamp(),
      updatedAt:     serverTimestamp(),
    }
  );
  return ref.id;
}

export async function submitRequest(
  orgId: string,
  requestId: string,
  userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), {
    status: 'submitted',
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

export async function approveRequest(
  orgId: string,
  requestId: string,
  userId: string,
  userName: string,
  rationale: string
): Promise<void> {
  const record: ApprovalRecord = {
    decision:      'approved',
    decidedBy:     userId,
    decidedByName: userName,
    decidedAt:     new Date(),
    rationale,
  };
  await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), {
    status:         'approved',
    approvalRecord: record,
    updatedBy:      userId,
    updatedAt:      serverTimestamp(),
  });
}

export async function rejectRequest(
  orgId: string,
  requestId: string,
  userId: string,
  userName: string,
  rationale: string
): Promise<void> {
  const record: ApprovalRecord = {
    decision:      'rejected',
    decidedBy:     userId,
    decidedByName: userName,
    decidedAt:     new Date(),
    rationale,
  };
  await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), {
    status:         'rejected',
    approvalRecord: record,
    updatedBy:      userId,
    updatedAt:      serverTimestamp(),
  });
}

export async function deferRequest(
  orgId: string,
  requestId: string,
  userId: string,
  userName: string,
  rationale: string,
  deferredUntil: Date
): Promise<void> {
  const record: ApprovalRecord = {
    decision:      'deferred',
    decidedBy:     userId,
    decidedByName: userName,
    decidedAt:     new Date(),
    rationale,
    deferredUntil,
  };
  await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), {
    status:         'deferred',
    approvalRecord: record,
    updatedBy:      userId,
    updatedAt:      serverTimestamp(),
  });
}

export async function recallRequest(
  orgId: string,
  requestId: string,
  userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), {
    status: 'draft',
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

// ─── Sprint 2B — Request → Project Conversion ──────────────────────────────

/**
 * Convert an approved ProjectRequest into a Project record.
 *
 * Validation rules (enforced before any write):
 *   1. Request must exist (not soft-deleted).
 *   2. request.status must be 'approved'.
 *   3. convertedProjectId and linkedProjectId must both be empty.
 *
 * Field mapping — only safe/available fields copied:
 *   name              ← title (ar) / titleEn (en)
 *   description       ← businessNeed + businessJustification (combined)
 *   clientId          ← clientId  (already on request)
 *   clientName        ← clientName
 *   linkedGoalIds     ← linkedGoalIds
 *   classification    ← 'portfolio_project' (safe default per Sprint 2B spec)
 *   source            ← 'request' (Sprint 2B traceability)
 *   requestingEntityId   ← Sprint 1A / 2A field (if set)
 *   organizationEntityId ← Sprint 2A field (if set)
 *   projectOwnerId       ← requestOwnerId Sprint 2A (if set)
 *   linkedObjectiveId    ← strategicObjectiveId Sprint 2A (if set)
 *   deliveryType         ← Sprint 1A field (if set)
 *
 * Fields intentionally NOT auto-mapped (require PMO input post-conversion):
 *   startDate, endDate, budget, projectManagerId, sponsorStakeholderId,
 *   vendorId, slaId, steeringCommitteeId, governanceCommitteeId
 *
 * @returns projectId of the newly created Project
 * @throws 'REQUEST_NOT_FOUND' | 'REQUEST_NOT_APPROVED' | 'REQUEST_ALREADY_CONVERTED'
 */
export async function convertApprovedRequestToProject(
  orgId: string,
  requestId: string,
  userId: string
): Promise<string> {
  // 1. Load the request
  const req = await getRequest(orgId, requestId);
  if (!req) throw new Error('REQUEST_NOT_FOUND');

  // 2. Status must be approved
  if (req.status !== 'approved') throw new Error('REQUEST_NOT_APPROVED');

  // 3. Must not already be converted
  if (req.convertedProjectId || req.linkedProjectId) {
    throw new Error('REQUEST_ALREADY_CONVERTED');
  }

  // 4. Build description from available text fields
  const descParts = [req.businessNeed, req.businessJustification].filter(Boolean);
  const descText  = descParts.join('\n\n');

  // 5. Create the project — only passing fields we can safely infer
  const projectId = await createProject(orgId, userId, {
    name:          { ar: req.title, en: req.titleEn || req.title },
    description:   descText ? { ar: descText, en: descText } : undefined,
    clientId:      req.clientId,
    clientName:    req.clientName,
    linkedGoalIds: req.linkedGoalIds,
    // Classification default per Sprint 2B spec
    classification:    'portfolio_project',
    source:            'request',
    // ICT PMO / Demand Context — copy only if present
    ...(req.deliveryType         ? { deliveryType:          req.deliveryType         } : {}),
    ...(req.requestingEntityId   ? { requestingEntityId:    req.requestingEntityId   } : {}),
    ...(req.organizationEntityId ? { organizationEntityId:  req.organizationEntityId } : {}),
    ...(req.requestOwnerId       ? { projectOwnerId:        req.requestOwnerId       } : {}),
    ...(req.strategicObjectiveId ? { linkedObjectiveId:     req.strategicObjectiveId } : {}),
  });

  // 6. Mark request as converted — atomic update
  await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), {
    status:             'converted',
    convertedProjectId: projectId,
    linkedProjectId:    projectId,
    updatedBy:          userId,
    updatedAt:          serverTimestamp(),
  });

  return projectId;
}
