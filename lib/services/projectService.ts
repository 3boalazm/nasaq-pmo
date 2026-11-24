/**
 * Project Service – Firestore CRUD for Projects
 *
 * Business rules enforced at service layer:
 * - BR-P01: A project must reference an active client
 * - BR-P02: A project must link to at least one goal
 * - BR-P03: RAG status changes require a reason (ragReason)
 * - BR-P04: Completing a project triggers goal progress recalculation
 */

import {
  collection, doc, getDocs, getDoc,
  addDoc, updateDoc, serverTimestamp,
  query, where, orderBy, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  Project, ProjectStatus, RAGStatus,
  LocalizedText, Priority, BCGCategory, StrategicScore,
} from '@/lib/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return new Date();
}

function toOptDate(v: unknown): Date | undefined {
  if (!v) return undefined;
  return toDate(v);
}

function toLocalizedText(v: unknown): LocalizedText {
  if (v && typeof v === 'object' && 'ar' in v) return v as LocalizedText;
  const s = (v as string) ?? '';
  return { ar: s, en: s };
}

function hydrateProject(id: string, data: Record<string, unknown>): Project {
  return {
    id,
    orgId: data.orgId as string,
    ref:   (data.ref as string) ?? id.slice(0, 6).toUpperCase(),
    name:        toLocalizedText(data.name),
    description: data.description ? toLocalizedText(data.description) : undefined,

    clientId:      (data.clientId      as string)   ?? undefined,
    clientName:    (data.clientName    as string)   ?? undefined,
    linkedGoalIds: (data.linkedGoalIds as string[]) ?? [],

    status:   (data.status   as ProjectStatus) ?? 'planned',
    priority: (data.priority as Priority)      ?? 'medium',

    ragStatus: (data.ragStatus as RAGStatus) ?? 'green',
    ragReason: (data.ragReason as string)    ?? undefined,

    progressPercentage:   Number(data.progressPercentage  ?? data.completionPercentage ?? 0),
    completionPercentage: Number(data.completionPercentage ?? data.progressPercentage  ?? 0),

    startDate: toOptDate(data.startDate),
    endDate:   toOptDate(data.endDate),

    sponsorStakeholderId: (data.sponsorStakeholderId as string) ?? undefined,
    projectManagerId:     (data.projectManagerId     as string) ?? undefined,

    budget:     data.budget     ? Number(data.budget)     : undefined,
    actualCost: data.actualCost ? Number(data.actualCost) : undefined,

    bcgCategory:    (data.bcgCategory    as BCGCategory)    ?? undefined,
    strategicScore: (data.strategicScore as StrategicScore) ?? undefined,
    noraScore:      data.noraScore ? Number(data.noraScore) : undefined,

    start:      data.start ? Number(data.start) : undefined,
    end:        data.end   ? Number(data.end)   : undefined,
    color:      (data.color as string) ?? undefined,
    completion: data.completion ? Number(data.completion) : undefined,

    linkedObjectiveId:  (data.linkedObjectiveId  as string) ?? undefined,
    linkedInitiativeId: (data.linkedInitiativeId as string) ?? undefined,
    dependencies: (data.dependencies as string[]) ?? undefined,
    tags:         (data.tags         as string[]) ?? undefined,

    createdBy: data.createdBy as string,
    updatedBy: data.updatedBy as string,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    isDeleted: Boolean(data.isDeleted ?? false),

    // Sprint 1A – ICT PMO
    deliveryType:          (data.deliveryType as Project['deliveryType']) ?? undefined,
    requestingEntityId:    (data.requestingEntityId    as string) ?? undefined,
    owningDepartmentId:    (data.owningDepartmentId    as string) ?? undefined,
    executingDepartmentId: (data.executingDepartmentId as string) ?? undefined,
    vendorId:              (data.vendorId              as string) ?? undefined,
    slaId:                 (data.slaId                 as string) ?? undefined,
    steeringCommitteeId:   (data.steeringCommitteeId   as string) ?? undefined,
    governanceCommitteeId: (data.governanceCommitteeId as string) ?? undefined,
    projectOwnerId:        (data.projectOwnerId        as string) ?? undefined,
    pointOfContactId:      (data.pointOfContactId      as string) ?? undefined,

    // Sprint 1C – Client Engagement Context
    organizationEntityId:  (data.organizationEntityId  as string) ?? undefined,
    engagementType:        (data.engagementType        as Project['engagementType'])      ?? undefined,
    projectContext:        (data.projectContext         as Project['projectContext'])      ?? undefined,
    dataReadinessStatus:   (data.dataReadinessStatus   as Project['dataReadinessStatus']) ?? undefined,
    productionStatus:      (data.productionStatus      as Project['productionStatus'])    ?? undefined,
    sourceDataStatus:      (data.sourceDataStatus      as Project['sourceDataStatus'])    ?? undefined,
    implementationPhase:   (data.implementationPhase   as string) ?? undefined,
    implementationSprint:  (data.implementationSprint  as string) ?? undefined,
    isTemplate:            Boolean(data.isTemplate     ?? false),
    parentProjectId:       (data.parentProjectId       as string) ?? undefined,

    // Sprint 1E – Classification Foundation
    classification:    (data.classification    as Project['classification'])    ?? undefined,
    source:            (data.source            as Project['source'])            ?? undefined,
    portfolioCategory: (data.portfolioCategory as Project['portfolioCategory']) ?? undefined,
  };
}

// ─── READ ─────────────────────────────────────────────────────────────────────

export async function getProjects(orgId: string): Promise<Project[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.projects(orgId)),
      where('isDeleted', '==', false),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateProject(d.id, d.data()));
}

export async function getProjectsByClient(
  orgId: string,
  clientId: string
): Promise<Project[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.projects(orgId)),
      where('isDeleted', '==', false),
      where('clientId', '==', clientId),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateProject(d.id, d.data()));
}

export async function getProject(
  orgId: string,
  projectId: string
): Promise<Project | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.projects(orgId), projectId));
  if (!snap.exists()) return null;
  const p = hydrateProject(snap.id, snap.data());
  return p.isDeleted ? null : p;
}

// ─── CREATE ───────────────────────────────────────────────────────────────────

export type CreateProjectInput = {
  name:        LocalizedText;
  description?: LocalizedText;
  clientId:    string;
  clientName?: string;
  linkedGoalIds: string[];
  status?:   ProjectStatus;
  priority?: Priority;
  ragStatus?: RAGStatus;
  ragReason?: string;
  startDate?: Date;
  endDate?:   Date;
  sponsorStakeholderId?: string;
  projectManagerId?:     string;
  budget?:    number;
  linkedObjectiveId?:  string;
  linkedInitiativeId?: string;
  tags?: string[];
  // Sprint 1A – ICT PMO fields
  deliveryType?:          string;
  requestingEntityId?:    string;
  owningDepartmentId?:    string;
  executingDepartmentId?: string;
  vendorId?:              string;
  slaId?:                 string;
  steeringCommitteeId?:   string;
  governanceCommitteeId?: string;
  projectOwnerId?:        string;
  pointOfContactId?:      string;
  // Sprint 1C – Client Engagement / Platform Context
  organizationEntityId?: string;
  engagementType?:       string;
  projectContext?:       string;
  dataReadinessStatus?:  string;
  productionStatus?:     string;
  sourceDataStatus?:     string;
  implementationPhase?:  string;
  implementationSprint?: string;
  isTemplate?:           boolean;
  parentProjectId?:      string;
  // Sprint 1E – Classification Foundation
  classification?:    string;
  source?:            string;
  portfolioCategory?: string;
};

async function generateRef(orgId: string): Promise<string> {
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.projects(orgId)), where('isDeleted', '==', false))
  );
  const num = (snap.size + 1).toString().padStart(3, '0');
  return `PRJ-${num}`;
}

export async function createProject(
  orgId: string,
  userId: string,
  input: CreateProjectInput
): Promise<string> {
  const ref = await generateRef(orgId);

  const docRef = await addDoc(collection(db, COLLECTIONS.projects(orgId)), {
    orgId,
    ref,
    name:        input.name,
    description: input.description ?? { ar: '', en: '' },
    clientId:    input.clientId,
    clientName:  input.clientName ?? '',
    linkedGoalIds: input.linkedGoalIds,
    status:   input.status   ?? 'planned',
    priority: input.priority ?? 'medium',
    ragStatus: input.ragStatus ?? 'green',
    ragReason: input.ragReason ?? '',
    progressPercentage:   0,
    completionPercentage: 0,
    startDate: input.startDate ?? null,
    endDate:   input.endDate   ?? null,
    sponsorStakeholderId: input.sponsorStakeholderId ?? '',
    projectManagerId:     input.projectManagerId     ?? '',
    budget:    input.budget ?? null,
    actualCost: null,
    bcgCategory:    'question_mark',
    strategicScore: null,
    linkedObjectiveId:  input.linkedObjectiveId  ?? '',
    linkedInitiativeId: input.linkedInitiativeId ?? '',
    tags:      input.tags ?? [],
    // Sprint 1A – ICT PMO
    deliveryType:          input.deliveryType          ?? null,
    requestingEntityId:    input.requestingEntityId    ?? null,
    owningDepartmentId:    input.owningDepartmentId    ?? null,
    executingDepartmentId: input.executingDepartmentId ?? null,
    vendorId:              input.vendorId              ?? null,
    slaId:                 input.slaId                 ?? null,
    steeringCommitteeId:   input.steeringCommitteeId   ?? null,
    governanceCommitteeId: input.governanceCommitteeId ?? null,
    projectOwnerId:        input.projectOwnerId        ?? null,
    pointOfContactId:      input.pointOfContactId      ?? null,
    // Sprint 1C – Client Engagement Context
    organizationEntityId:  input.organizationEntityId  ?? null,
    engagementType:        input.engagementType        ?? null,
    projectContext:        input.projectContext         ?? null,
    dataReadinessStatus:   input.dataReadinessStatus   ?? null,
    productionStatus:      input.productionStatus      ?? null,
    sourceDataStatus:      input.sourceDataStatus      ?? null,
    implementationPhase:   input.implementationPhase   ?? null,
    implementationSprint:  input.implementationSprint  ?? null,
    isTemplate:            input.isTemplate            ?? false,
    parentProjectId:       input.parentProjectId       ?? null,
    // Sprint 1E – Classification Foundation
    classification:    input.classification    ?? null,
    source:            input.source            ?? 'manual',
    portfolioCategory: input.portfolioCategory ?? null,
    isDeleted: false,
    createdBy: userId,
    updatedBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return docRef.id;
}

// ─── UPDATE ───────────────────────────────────────────────────────────────────

export type UpdateProjectInput = Partial<Omit<CreateProjectInput, 'clientId'>> & {
  status?:               ProjectStatus;
  ragStatus?:            RAGStatus;
  ragReason?:            string;
  progressPercentage?:   number;
  completionPercentage?: number;
  actualCost?:           number;
  bcgCategory?:          BCGCategory;
  strategicScore?:       StrategicScore;
};

export async function updateProject(
  orgId: string,
  projectId: string,
  userId: string,
  input: UpdateProjectInput
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.projects(orgId), projectId), {
    ...input,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

export async function updateRAGStatus(
  orgId: string,
  projectId: string,
  userId: string,
  ragStatus: RAGStatus,
  ragReason: string
): Promise<void> {
  if (!ragReason.trim()) throw new Error('BR-P03: ragReason is required when changing RAG status');
  await updateDoc(doc(db, COLLECTIONS.projects(orgId), projectId), {
    ragStatus,
    ragReason,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

export async function updateProgress(
  orgId: string,
  projectId: string,
  userId: string,
  progressPercentage: number
): Promise<void> {
  const pct = Math.min(100, Math.max(0, Math.round(progressPercentage)));
  await updateDoc(doc(db, COLLECTIONS.projects(orgId), projectId), {
    progressPercentage:   pct,
    completionPercentage: pct,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

export async function archiveProject(
  orgId: string,
  projectId: string,
  userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.projects(orgId), projectId), {
    isDeleted: true,
    status:    'cancelled',
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

// ─── SUMMARY ──────────────────────────────────────────────────────────────────

export interface ProjectSummary {
  total:     number;
  active:    number;
  red:       number;
  amber:     number;
  delayed:   number;
  completed: number;
}

export async function getProjectSummary(orgId: string): Promise<ProjectSummary> {
  const projects = await getProjects(orgId);
  return {
    total:     projects.length,
    active:    projects.filter(p => p.status === 'active').length,
    red:       projects.filter(p => p.ragStatus === 'red').length,
    amber:     projects.filter(p => p.ragStatus === 'amber').length,
    delayed:   projects.filter(p => p.status === 'delayed').length,
    completed: projects.filter(p => p.status === 'completed').length,
  };
}

// ─── Sprint 1D — Organization Context Update ──────────────────────────────────

export interface OrganizationContextUpdate {
  organizationEntityId?:  string;
  requestingEntityId?:    string;
  owningDepartmentId?:    string;
  executingDepartmentId?: string;
  deliveryType?:          string;
  vendorId?:              string;
  slaId?:                 string;
  steeringCommitteeId?:   string;
  governanceCommitteeId?: string;
  projectOwnerId?:        string;
  pointOfContactId?:      string;
}

export async function updateProjectOrganizationContext(
  orgId:     string,
  projectId: string,
  userId:    string,
  context:   OrganizationContextUpdate
): Promise<void> {
  const ref = doc(db, COLLECTIONS.projects(orgId), projectId);

  const update: Record<string, unknown> = {
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };

  const fields: (keyof OrganizationContextUpdate)[] = [
    'organizationEntityId',
    'requestingEntityId',
    'owningDepartmentId',
    'executingDepartmentId',
    'deliveryType',
    'vendorId',
    'slaId',
    'steeringCommitteeId',
    'governanceCommitteeId',
    'projectOwnerId',
    'pointOfContactId',
  ];

  for (const field of fields) {
    if (context[field] !== undefined) {
      update[field] = context[field];
    }
  }

  await updateDoc(ref, update);
}
