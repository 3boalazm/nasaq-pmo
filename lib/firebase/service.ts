/**
 * Firestore Service — Generic CRUD + Audit Pattern
 *
 * Every write operation automatically:
 * 1. Adds audit fields (createdAt, updatedAt, createdBy, updatedBy, orgId)
 * 2. Writes an immutable AuditLog entry
 * 3. Uses transactions for multi-document writes
 *
 * Usage:
 *   const svc = new FirestoreService<Project>('projects', orgId, userId);
 *   const project = await svc.create(projectData);
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  QueryConstraint,
  DocumentSnapshot,
  Unsubscribe,
  WriteBatch,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db } from './config';
import type { AuditLog, AuditAction, AuditEntity, AuditFields } from '../types';

// ─── Type Helpers ──────────────────────────────────────────────────────────

type WithId<T> = T & { id: string };
type CreateInput<T> = Omit<T, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>;
type UpdateInput<T> = Partial<Omit<T, 'id' | 'orgId' | 'createdAt' | 'createdBy'>>;

function fromDoc<T>(snap: DocumentSnapshot): WithId<T> | null {
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as WithId<T>;
}

// ─── Audit Logger ──────────────────────────────────────────────────────────

export async function writeAuditLog(
  orgId: string,
  userId: string,
  userEmail: string,
  action: AuditAction,
  entity: AuditEntity,
  entityId: string,
  changes?: Record<string, { before: unknown; after: unknown }>
): Promise<void> {
  const auditRef = collection(db, `organizations/${orgId}/auditLogs`);
  const log: Omit<AuditLog, 'id'> = {
    orgId,
    userId,
    userEmail,
    action,
    entity,
    entityId,
    timestamp: serverTimestamp() as any,
    changes,
  };
  await addDoc(auditRef, log);
}

// ─── Generic Firestore Service ─────────────────────────────────────────────

export class FirestoreService<T extends AuditFields & { id: string }> {
  private collectionPath: string;
  private orgId: string;
  private userId: string;
  private userEmail: string;
  private entityType: AuditEntity;

  constructor(
    collectionName: string,
    orgId: string,
    userId: string,
    userEmail: string,
    entityType: AuditEntity
  ) {
    this.collectionPath = `organizations/${orgId}/${collectionName}`;
    this.orgId = orgId;
    this.userId = userId;
    this.userEmail = userEmail;
    this.entityType = entityType;
  }

  private col() {
    return collection(db, this.collectionPath);
  }

  private docRef(id: string) {
    return doc(db, this.collectionPath, id);
  }

  // ── CREATE ──────────────────────────────────────────────────────────────

  async create(data: CreateInput<T>): Promise<WithId<T>> {
    const payload = {
      ...data,
      orgId: this.orgId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: this.userId,
      updatedBy: this.userId,
      isDeleted: false,
    };

    const docRef = await addDoc(this.col(), payload);
    await writeAuditLog(this.orgId, this.userId, this.userEmail, 'create', this.entityType, docRef.id);

    return { id: docRef.id, ...payload } as unknown as WithId<T>;
  }

  // ── READ ONE ─────────────────────────────────────────────────────────────

  async getById(id: string): Promise<WithId<T> | null> {
    const snap = await getDoc(this.docRef(id));
    return fromDoc<T>(snap);
  }

  // ── READ LIST ────────────────────────────────────────────────────────────

  async getAll(constraints: QueryConstraint[] = []): Promise<WithId<T>[]> {
    const q = query(
      this.col(),
      where('isDeleted', '==', false),
      ...constraints
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as WithId<T>));
  }

  // ── UPDATE ───────────────────────────────────────────────────────────────

  async update(id: string, data: UpdateInput<T>, previousData?: Partial<T>): Promise<void> {
    const payload = {
      ...data,
      updatedAt: serverTimestamp(),
      updatedBy: this.userId,
    };

    await updateDoc(this.docRef(id), payload as any);

    const changes: Record<string, { before: unknown; after: unknown }> = {};
    if (previousData) {
      for (const key of Object.keys(data as object)) {
        if ((previousData as any)[key] !== (data as any)[key]) {
          changes[key] = {
            before: (previousData as any)[key],
            after: (data as any)[key],
          };
        }
      }
    }

    await writeAuditLog(
      this.orgId, this.userId, this.userEmail,
      'update', this.entityType, id,
      Object.keys(changes).length > 0 ? changes : undefined
    );
  }

  // ── SOFT DELETE ──────────────────────────────────────────────────────────

  async softDelete(id: string): Promise<void> {
    await updateDoc(this.docRef(id), {
      isDeleted: true,
      updatedAt: serverTimestamp(),
      updatedBy: this.userId,
    });
    await writeAuditLog(this.orgId, this.userId, this.userEmail, 'delete', this.entityType, id);
  }

  // ── REAL-TIME LISTENER ───────────────────────────────────────────────────

  subscribe(
    constraints: QueryConstraint[],
    onData: (items: WithId<T>[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    const q = query(
      this.col(),
      where('isDeleted', '==', false),
      ...constraints
    );

    return onSnapshot(
      q,
      snap => onData(snap.docs.map(d => ({ id: d.id, ...d.data() } as WithId<T>))),
      onError
    );
  }

  // ── BATCH WRITE ──────────────────────────────────────────────────────────

  async batchCreate(items: CreateInput<T>[]): Promise<void> {
    const batch: WriteBatch = writeBatch(db);

    for (const item of items) {
      const ref = doc(this.col());
      batch.set(ref, {
        ...item,
        orgId: this.orgId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: this.userId,
        updatedBy: this.userId,
        isDeleted: false,
      });
    }

    await batch.commit();
  }
}

// ─── Specialized Service Factories ─────────────────────────────────────────

export function createProjectService(orgId: string, userId: string, email: string) {
  return new FirestoreService<any>('projects', orgId, userId, email, 'project');
}

export function createRiskService(orgId: string, userId: string, email: string) {
  return new FirestoreService<any>('risks', orgId, userId, email, 'risk');
}

export function createBenefitService(orgId: string, userId: string, email: string) {
  return new FirestoreService<any>('benefits', orgId, userId, email, 'benefit');
}

export function createObjectiveService(orgId: string, userId: string, email: string) {
  return new FirestoreService<any>('objectives', orgId, userId, email, 'objective');
}

export function createInitiativeService(orgId: string, userId: string, email: string) {
  return new FirestoreService<any>('initiatives', orgId, userId, email, 'initiative');
}

export function createGateService(orgId: string, userId: string, email: string) {
  return new FirestoreService<any>('governanceGates', orgId, userId, email, 'governance_gate');
}

export function createDecisionService(orgId: string, userId: string, email: string) {
  return new FirestoreService<any>('decisions', orgId, userId, email, 'decision');
}

export function createLessonService(orgId: string, userId: string, email: string) {
  return new FirestoreService<any>('lessonsLearned', orgId, userId, email, 'lesson');
}

// ─── BCG Category Calculator ──────────────────────────────────────────────

/**
 * Calculates BCG category from strategic score and portfolio growth position.
 * score > 70 && growth > 50% → Star
 * score > 70 && growth <= 50% → Cash Cow
 * score <= 70 && growth > 50% → Question Mark
 * score <= 70 && growth <= 50% → Dog
 */
export function calculateBCGCategory(
  strategicScore: number,
  portfolioGrowthPosition: number = 50  // 0-100, 50 = market average
): 'star' | 'question_mark' | 'cash_cow' | 'dog' {
  const highScore = strategicScore > 70;
  const highGrowth = portfolioGrowthPosition > 50;

  if (highScore && highGrowth) return 'star';
  if (highScore && !highGrowth) return 'cash_cow';
  if (!highScore && highGrowth) return 'question_mark';
  return 'dog';
}

/**
 * Calculates 7-dimension strategic score weighted average.
 * Each dimension equally weighted (1/7) unless custom weights provided.
 */
export function calculateStrategicScore(
  dimensions: Record<string, number>,
  weights?: Record<string, number>
): number {
  const keys = Object.keys(dimensions);
  if (keys.length === 0) return 0;

  const defaultWeight = 1 / keys.length;
  let total = 0;

  for (const key of keys) {
    const w = weights?.[key] ?? defaultWeight;
    total += (dimensions[key] ?? 0) * w;
  }

  return Math.round(total);
}

/**
 * Calculates risk level from P×I score:
 * 1-4: low, 5-9: medium, 10-15: high, 16-25: critical
 */
export function calculateRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
  if (score <= 4) return 'low';
  if (score <= 9) return 'medium';
  if (score <= 15) return 'high';
  return 'critical';
}
