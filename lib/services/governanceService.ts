/**
 * Governance Service — Decision Rights & Decision Logs
 * Sprint 2C: Foundation for recording governance authority at demand/project/program/portfolio scope.
 *
 * SEPARATE from decisionService.ts which handles project execution decisions.
 * This service handles WHO can make WHAT type of governance decision and the audit log of those decisions.
 *
 * Collections:
 *   organizations/{orgId}/governanceDecisionRights
 *   organizations/{orgId}/governanceDecisionLogs
 */

import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { GovernanceDecisionRight, GovernanceDecisionLog } from '@/lib/types';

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

function hydrateRight(id: string, data: Record<string, unknown>): GovernanceDecisionRight {
  return {
    id,
    orgId:          data.orgId as string,
    scope:          (data.scope as GovernanceDecisionRight['scope'])          ?? 'project',
    decisionType:   (data.decisionType as GovernanceDecisionRight['decisionType']) ?? 'approve',
    roleId:         data.roleId         as string | undefined,
    roleName:       data.roleName       as string | undefined,
    committeeId:    data.committeeId    as string | undefined,
    entityId:       data.entityId       as string | undefined,
    userId:         data.userId         as string | undefined,
    authorityLevel: (data.authorityLevel as GovernanceDecisionRight['authorityLevel']) ?? undefined,
    isActive:       data.isActive !== undefined ? Boolean(data.isActive) : true,
    notes:          data.notes          as string | undefined,
    createdAt:      toOptDate(data.createdAt),
    updatedAt:      toOptDate(data.updatedAt),
    createdBy:      data.createdBy      as string | undefined,
    updatedBy:      data.updatedBy      as string | undefined,
  };
}

function hydrateLog(id: string, data: Record<string, unknown>): GovernanceDecisionLog {
  return {
    id,
    orgId:        data.orgId       as string,
    targetType:   (data.targetType as GovernanceDecisionLog['targetType'])   ?? 'project',
    targetId:     (data.targetId   as string)                                ?? '',
    decisionType: (data.decisionType as GovernanceDecisionLog['decisionType']) ?? 'approve',
    decision:     (data.decision   as GovernanceDecisionLog['decision'])     ?? 'approved',
    decidedBy:      data.decidedBy     as string | undefined,
    decidedByName:  data.decidedByName as string | undefined,
    committeeId:    data.committeeId   as string | undefined,
    rationale:      data.rationale     as string | undefined,
    evidenceIds:    (data.evidenceIds  as string[]) ?? undefined,
    decidedAt:      toOptDate(data.decidedAt),
    createdAt:      toOptDate(data.createdAt),
    updatedAt:      toOptDate(data.updatedAt),
  };
}

// ─── Input types ──────────────────────────────────────────────────────────────

export type CreateGovernanceDecisionRightInput = {
  scope:          GovernanceDecisionRight['scope'];
  decisionType:   GovernanceDecisionRight['decisionType'];
  roleId?:        string;
  roleName?:      string;
  committeeId?:   string;
  entityId?:      string;
  userId?:        string;
  authorityLevel?: GovernanceDecisionRight['authorityLevel'];
  isActive?:      boolean;
  notes?:         string;
};

export type UpdateGovernanceDecisionRightInput = Partial<CreateGovernanceDecisionRightInput>;

export type CreateGovernanceDecisionLogInput = {
  targetType:   GovernanceDecisionLog['targetType'];
  targetId:     string;
  decisionType: GovernanceDecisionLog['decisionType'];
  decision:     GovernanceDecisionLog['decision'];
  decidedBy?:     string;
  decidedByName?: string;
  committeeId?:   string;
  rationale?:     string;
  evidenceIds?:   string[];
  decidedAt?:     Date;
};

// ─── Governance Decision Rights CRUD ─────────────────────────────────────────

/** List all decision rights for the org, ordered newest first */
export async function getGovernanceDecisionRights(
  orgId: string
): Promise<GovernanceDecisionRight[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.governanceDecisionRights(orgId)),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateRight(d.id, d.data() as Record<string, unknown>));
}

/** Create a new governance decision right */
export async function createGovernanceDecisionRight(
  orgId:  string,
  userId: string,
  input:  CreateGovernanceDecisionRightInput
): Promise<string> {
  // Strip undefined optional fields — only write values that exist
  const payload: Record<string, unknown> = {
    orgId,
    scope:        input.scope,
    decisionType: input.decisionType,
    isActive:     input.isActive ?? true,
    createdBy:    userId,
    updatedBy:    userId,
    createdAt:    serverTimestamp(),
    updatedAt:    serverTimestamp(),
  };
  if (input.roleId?.trim())        payload.roleId        = input.roleId.trim();
  if (input.roleName?.trim())      payload.roleName      = input.roleName.trim();
  if (input.committeeId?.trim())   payload.committeeId   = input.committeeId.trim();
  if (input.entityId?.trim())      payload.entityId      = input.entityId.trim();
  if (input.userId?.trim())        payload.userId        = input.userId.trim();
  if (input.authorityLevel)        payload.authorityLevel = input.authorityLevel;
  if (input.notes?.trim())         payload.notes         = input.notes.trim();

  const ref = await addDoc(
    collection(db, COLLECTIONS.governanceDecisionRights(orgId)),
    payload
  );
  return ref.id;
}

/** Update an existing governance decision right (partial update) */
export async function updateGovernanceDecisionRight(
  orgId:   string,
  rightId: string,
  userId:  string,
  input:   UpdateGovernanceDecisionRightInput
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };
  // Only include defined values
  if (input.scope         !== undefined) patch.scope         = input.scope;
  if (input.decisionType  !== undefined) patch.decisionType  = input.decisionType;
  if (input.authorityLevel !== undefined) patch.authorityLevel = input.authorityLevel;
  if (input.isActive      !== undefined) patch.isActive      = input.isActive;
  if (input.roleId        !== undefined) patch.roleId        = input.roleId;
  if (input.roleName      !== undefined) patch.roleName      = input.roleName;
  if (input.committeeId   !== undefined) patch.committeeId   = input.committeeId;
  if (input.entityId      !== undefined) patch.entityId      = input.entityId;
  if (input.userId        !== undefined) patch.userId        = input.userId;
  if (input.notes         !== undefined) patch.notes         = input.notes;

  await updateDoc(
    doc(db, COLLECTIONS.governanceDecisionRights(orgId), rightId),
    patch
  );
}

// ─── Governance Decision Logs CRUD ───────────────────────────────────────────

/**
 * Query governance decision logs.
 * Optional filters: targetType and/or targetId narrow the results.
 */
export async function getGovernanceDecisionLogs(
  orgId:       string,
  targetType?: GovernanceDecisionLog['targetType'],
  targetId?:   string
): Promise<GovernanceDecisionLog[]> {
  const col = collection(db, COLLECTIONS.governanceDecisionLogs(orgId));

  let snap;
  if (targetType && targetId) {
    snap = await getDocs(
      query(col,
        where('targetType', '==', targetType),
        where('targetId',   '==', targetId),
        orderBy('createdAt', 'desc')
      )
    );
  } else if (targetType) {
    snap = await getDocs(
      query(col,
        where('targetType', '==', targetType),
        orderBy('createdAt', 'desc')
      )
    );
  } else {
    snap = await getDocs(
      query(col, orderBy('createdAt', 'desc'))
    );
  }
  return snap.docs.map(d => hydrateLog(d.id, d.data() as Record<string, unknown>));
}

/** Record a governance decision in the audit log */
export async function createGovernanceDecisionLog(
  orgId:  string,
  userId: string,
  input:  CreateGovernanceDecisionLogInput
): Promise<string> {
  const payload: Record<string, unknown> = {
    orgId,
    targetType:   input.targetType,
    targetId:     input.targetId,
    decisionType: input.decisionType,
    decision:     input.decision,
    createdAt:    serverTimestamp(),
    updatedAt:    serverTimestamp(),
  };
  if (input.decidedBy?.trim())     payload.decidedBy     = input.decidedBy.trim();
  if (input.decidedByName?.trim()) payload.decidedByName = input.decidedByName.trim();
  if (input.committeeId?.trim())   payload.committeeId   = input.committeeId.trim();
  if (input.rationale?.trim())     payload.rationale     = input.rationale.trim();
  if (input.evidenceIds?.length)   payload.evidenceIds   = input.evidenceIds;
  if (input.decidedAt)             payload.decidedAt     = input.decidedAt;

  const ref = await addDoc(
    collection(db, COLLECTIONS.governanceDecisionLogs(orgId)),
    payload
  );
  return ref.id;
}
