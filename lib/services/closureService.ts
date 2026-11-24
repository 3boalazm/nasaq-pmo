/**
 * Closure Service — Sprint 2M
 *
 * Manages project closure records and closure readiness computation.
 *
 * Key design decisions:
 *   - closureStatus is ADVISORY only — it does NOT change project.status.
 *   - assessClosureReadiness() is a pure function (no Firestore reads).
 *   - One closure record per project (upserted by projectId).
 *   - Evidence integration via evidenceIds[] (no file upload).
 *
 * Collection: organizations/{orgId}/projectClosureRecords
 */

import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  ProjectClosureRecord,
  ClosureReadinessResult,
  GovernanceReadinessCheck,
  Project,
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

function hydrateRecord(id: string, data: Record<string, unknown>): ProjectClosureRecord {
  return {
    id,
    orgId:           (data.orgId       as string) ?? '',
    projectId:       (data.projectId   as string) ?? '',
    closureStatus:   (data.closureStatus as ProjectClosureRecord['closureStatus']) ?? 'not_started',
    closureSummary:  data.closureSummary  as string | undefined,
    finalOutcome:    data.finalOutcome    as string | undefined,
    lessonsLearned:  data.lessonsLearned  as string | undefined,
    benefitsSummary: data.benefitsSummary as string | undefined,
    pendingItems:    data.pendingItems    as string | undefined,
    approvedBy:      data.approvedBy      as string | undefined,
    approvedByName:  data.approvedByName  as string | undefined,
    approvedAt:      toOptDate(data.approvedAt),
    evidenceIds:     (data.evidenceIds as string[]) ?? undefined,
    createdAt:       toOptDate(data.createdAt),
    updatedAt:       toOptDate(data.updatedAt),
    createdBy:       data.createdBy   as string | undefined,
    updatedBy:       data.updatedBy   as string | undefined,
  };
}

// ---- Input type ----

export type ClosureRecordInput = {
  closureStatus?:  ProjectClosureRecord['closureStatus'];
  closureSummary?: string;
  finalOutcome?:   string;
  lessonsLearned?: string;
  benefitsSummary?: string;
  pendingItems?:   string;
  approvedBy?:     string;
  approvedByName?: string;
  approvedAt?:     Date;
  evidenceIds?:    string[];
};

// ---- Context for readiness computation ----

export interface ClosureReadinessContext {
  decisionsCount?:       number;
  risksCount?:           number;  // Sprint 2M fix: added for completeness
  benefitsCount?:        number;
  benefitsWithProgress?: number;  // benefits status not 'planned' or 'not_started'
  evidenceCount?:        number;
  raciCount?:            number;
  conformanceCount?:     number;
  closureRecord?:        ProjectClosureRecord | null;
}

// ---- CRUD ----

/**
 * Get the closure record for a project, or null if none exists.
 * One record per project (stored by projectId field, not doc ID).
 */
export async function getClosureRecordForProject(
  orgId:     string,
  projectId: string,
): Promise<ProjectClosureRecord | null> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.projectClosureRecords(orgId)),
      where('projectId', '==', projectId),
    )
  );
  if (snap.empty) return null;
  const d = snap.docs[0];
  return hydrateRecord(d.id, d.data() as Record<string, unknown>);
}

/**
 * Get all closure records for the org (lightweight — for dashboard counts).
 */
export async function getClosureRecords(
  orgId: string,
): Promise<ProjectClosureRecord[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.projectClosureRecords(orgId)),
      orderBy('createdAt', 'desc'),
    )
  );
  return snap.docs.map(d => hydrateRecord(d.id, d.data() as Record<string, unknown>));
}

/**
 * Upsert a closure record for a project.
 * If a record already exists for projectId, update it.
 * Otherwise create a new record.
 */
export async function createOrUpdateClosureRecord(
  orgId:     string,
  projectId: string,
  userId:    string,
  input:     ClosureRecordInput,
): Promise<string> {
  const existing = await getClosureRecordForProject(orgId, projectId);

  if (existing) {
    // Update
    const patch: Record<string, unknown> = {
      updatedBy: userId,
      updatedAt: serverTimestamp(),
    };
    if (input.closureStatus   !== undefined) patch.closureStatus   = input.closureStatus;
    if (input.closureSummary  !== undefined) patch.closureSummary  = input.closureSummary;
    if (input.finalOutcome    !== undefined) patch.finalOutcome    = input.finalOutcome;
    if (input.lessonsLearned  !== undefined) patch.lessonsLearned  = input.lessonsLearned;
    if (input.benefitsSummary !== undefined) patch.benefitsSummary = input.benefitsSummary;
    if (input.pendingItems    !== undefined) patch.pendingItems    = input.pendingItems;
    if (input.approvedBy      !== undefined) patch.approvedBy      = input.approvedBy;
    if (input.approvedByName  !== undefined) patch.approvedByName  = input.approvedByName;
    if (input.approvedAt      !== undefined) patch.approvedAt      = input.approvedAt;
    if (input.evidenceIds     !== undefined) patch.evidenceIds     = input.evidenceIds;

    await updateDoc(
      doc(db, COLLECTIONS.projectClosureRecords(orgId), existing.id),
      patch
    );
    return existing.id;
  }

  // Create
  const payload: Record<string, unknown> = {
    orgId,
    projectId,
    closureStatus:   input.closureStatus   ?? 'not_started',
    createdBy:       userId,
    updatedBy:       userId,
    createdAt:       serverTimestamp(),
    updatedAt:       serverTimestamp(),
  };
  if (input.closureSummary?.trim())  payload.closureSummary  = input.closureSummary.trim();
  if (input.finalOutcome?.trim())    payload.finalOutcome    = input.finalOutcome.trim();
  if (input.lessonsLearned?.trim())  payload.lessonsLearned  = input.lessonsLearned.trim();
  if (input.benefitsSummary?.trim()) payload.benefitsSummary = input.benefitsSummary.trim();
  if (input.pendingItems?.trim())    payload.pendingItems    = input.pendingItems.trim();
  if (input.approvedBy?.trim())      payload.approvedBy      = input.approvedBy.trim();
  if (input.approvedByName?.trim())  payload.approvedByName  = input.approvedByName.trim();
  if (input.approvedAt)              payload.approvedAt      = input.approvedAt;
  if (input.evidenceIds?.length)     payload.evidenceIds     = input.evidenceIds;

  const ref = await addDoc(
    collection(db, COLLECTIONS.projectClosureRecords(orgId)),
    payload
  );
  return ref.id;
}

// ---- Pure readiness assessment ----

function makeCheck(
  id:         string,
  label:      string,
  pass:       boolean,
  weight:     number,
  failStatus: 'warning' | 'fail' = 'warning',
  message?:   string,
): GovernanceReadinessCheck {
  return {
    id, label,
    status:  pass ? 'pass' : failStatus,
    message: pass ? undefined : message,
    weight,
  };
}

/**
 * assessClosureReadiness — pure function, no Firestore.
 * Computes closure readiness from available project context.
 *
 * Checks (total weight = 100):
 *  - decisions recorded       (10, warning)
 *  - benefits defined         (10, warning)
 *  - benefits have progress   (10, warning)
 *  - evidence attached        (10, warning)
 *  - RACI defined             ( 5, warning)
 *  - conformance checked      ( 5, warning)
 *  - closure summary written  (15, fail)
 *  - lessons learned written  (15, warning)
 *  - final outcome recorded   (15, warning)
 *  - approval evidence noted  ( 5, warning)
 */
export function assessClosureReadiness(
  project: Project,
  context: ClosureReadinessContext = {},
): ClosureReadinessResult {
  const rec = context.closureRecord;

  const checks: GovernanceReadinessCheck[] = [
    makeCheck('decisions_recorded', 'Governance decisions recorded',
      (context.decisionsCount ?? 0) > 0, 10, 'warning',
      'Log governance decisions in the Decisions tab'),

    makeCheck('benefits_defined', 'Benefits defined',
      (context.benefitsCount ?? 0) > 0, 10, 'warning',
      'Link project benefits in the Benefits tab'),

    makeCheck('benefits_progress', 'Benefits have progress or outcome',
      (context.benefitsWithProgress ?? 0) > 0, 10, 'warning',
      'Update benefit statuses to reflect actual progress'),

    makeCheck('evidence_attached', 'Evidence attached',
      (context.evidenceCount ?? 0) > 0, 10, 'warning',
      'Attach closing evidence in the Evidence tab'),

    makeCheck('raci_defined', 'RACI assignments defined',
      (context.raciCount ?? 0) > 0, 5, 'warning',
      'Define accountability in the RACI tab'),

    makeCheck('conformance_checked', 'Conformance records present',
      (context.conformanceCount ?? 0) > 0, 5, 'warning',
      'Record conformance assessments in Governance'),

    makeCheck('closure_summary', 'Closure summary written',
      !!(rec?.closureSummary?.trim()), 15, 'fail',
      'Write a closure summary in the Closure tab'),

    makeCheck('lessons_learned', 'Lessons learned documented',
      !!(rec?.lessonsLearned?.trim()), 15, 'warning',
      'Document lessons learned for future projects'),

    makeCheck('final_outcome', 'Final outcome recorded',
      !!(rec?.finalOutcome?.trim()), 15, 'warning',
      'Record the final project outcome'),

    makeCheck('approval_evidence', 'Approval evidence noted',
      !!(rec?.approvedBy?.trim() || rec?.approvedByName?.trim()), 5, 'warning',
      'Record who approved the closure'),
  ];

  const totalWeight  = checks.reduce((s, c) => s + (c.weight ?? 0), 0);
  const passedWeight = checks
    .filter(c => c.status === 'pass')
    .reduce((s, c) => s + (c.weight ?? 0), 0);

  const score = totalWeight > 0
    ? Math.round((passedWeight / totalWeight) * 100)
    : 0;

  const status: ClosureReadinessResult['status'] =
    score >= 80 ? 'ready' :
    score >= 50 ? 'partially_ready' :
                  'not_ready';

  return { projectId: project.id, score, status, checks };
}
