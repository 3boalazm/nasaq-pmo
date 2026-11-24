/**
 * Risk Service — project-scoped risk register CRUD
 * Risk score = probability × impact (both 1–5)
 * Risk level auto-derived from score.
 */

import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { Risk, RiskStatus, RiskType, Priority } from '@/lib/types';

// ─── Date hydration ───────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Date) return v;
  if (v && typeof v === 'object' && 'toDate' in v) return (v as Timestamp).toDate();
  return new Date();
}

function hydrateRisk(id: string, data: Record<string, unknown>): Risk {
  return {
    ...(data as Omit<Risk, 'id' | 'createdAt' | 'updatedAt'>),
    id,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  } as Risk;
}

// ─── Level from score ─────────────────────────────────────────────────────────

export function calcRiskLevel(probability: number, impact: number): Priority {
  const score = probability * impact;
  if (score >= 15) return 'critical';
  if (score >= 8)  return 'high';
  if (score >= 4)  return 'medium';
  return 'low';
}

// ─── Create input ─────────────────────────────────────────────────────────────

export interface CreateRiskInput {
  descriptionAr:  string;
  descriptionEn?: string;
  type:           RiskType;
  probability:    number;   // 1–5
  impact:         number;   // 1–5
  owner:          string;
  mitigationAr?:  string;
  mitigationEn?:  string;
  projectId?:     string;
  status?:        RiskStatus;
}

// ─── Ref generator ────────────────────────────────────────────────────────────

function genRef(existing: Risk[]): string {
  const nums = existing
    .map(r => parseInt(r.ref?.replace(/\D/g, '') ?? '0', 10))
    .filter(n => !isNaN(n));
  const next = nums.length ? Math.max(...nums) + 1 : 1;
  return `RSK-${String(next).padStart(3, '0')}`;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function getRisks(orgId: string): Promise<Risk[]> {
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.risks(orgId)), where('isDeleted', '==', false))
  );
  return snap.docs.map(d => hydrateRisk(d.id, d.data() as Record<string, unknown>));
}

export async function getRisksByProject(orgId: string, projectId: string): Promise<Risk[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.risks(orgId)),
      where('projectId', '==', projectId),
      where('isDeleted', '==', false),
    )
  );
  const risks = snap.docs.map(d => hydrateRisk(d.id, d.data() as Record<string, unknown>));
  risks.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  return risks;
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export async function createRisk(
  orgId: string,
  userId: string,
  input: CreateRiskInput,
  existingRisks: Risk[] = [],
): Promise<string> {
  const level  = calcRiskLevel(input.probability, input.impact);
  const score  = input.probability * input.impact;
  const ref    = genRef(existingRisks);
  const now    = serverTimestamp();

  const docRef = await addDoc(collection(db, COLLECTIONS.risks(orgId)), {
    orgId,
    ref,
    description:  { ar: input.descriptionAr, en: input.descriptionEn ?? input.descriptionAr },
    type:         input.type,
    probability:  input.probability,
    impact:       input.impact,
    riskLevel:    level,
    score,
    owner:        input.owner,
    mitigation:   {
      ar: input.mitigationAr ?? '',
      en: input.mitigationEn ?? input.mitigationAr ?? '',
    },
    status:       input.status ?? 'open',
    projectId:    input.projectId ?? '',
    isDeleted:    false,
    createdAt:    now,
    updatedAt:    now,
    createdBy:    userId,
    updatedBy:    userId,
  });
  return docRef.id;
}

export async function updateRiskStatus(
  orgId: string,
  riskId: string,
  userId: string,
  status: RiskStatus,
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.risks(orgId), riskId), {
    status,
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  });
}

export async function updateRisk(
  orgId: string,
  riskId: string,
  userId: string,
  updates: Partial<CreateRiskInput>,
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  };
  if (updates.descriptionAr) {
    patch.description = { ar: updates.descriptionAr, en: updates.descriptionEn ?? updates.descriptionAr };
  }
  if (updates.type)        patch.type        = updates.type;
  if (updates.owner)       patch.owner       = updates.owner;
  if (updates.status)      patch.status      = updates.status;
  if (updates.mitigationAr !== undefined) {
    patch.mitigation = { ar: updates.mitigationAr, en: updates.mitigationEn ?? updates.mitigationAr };
  }
  if (updates.probability !== undefined || updates.impact !== undefined) {
    const prob = updates.probability ?? 3;
    const imp  = updates.impact ?? 3;
    patch.probability = prob;
    patch.impact      = imp;
    patch.score       = prob * imp;
    patch.riskLevel   = calcRiskLevel(prob, imp);
  }
  await updateDoc(doc(db, COLLECTIONS.risks(orgId), riskId), patch);
}

export async function deleteRisk(orgId: string, riskId: string, userId: string): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.risks(orgId), riskId), {
    isDeleted: true,
    updatedAt: serverTimestamp(),
    updatedBy: userId,
  });
}
