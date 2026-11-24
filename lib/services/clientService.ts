/**
 * Client Service — Firestore CRUD for Client 360
 * Updated for Foundation Data Model: LocalizedText, CommunicationPreference
 */

import {
  collection, doc, getDocs, getDoc,
  addDoc, updateDoc, serverTimestamp,
  query, orderBy, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  Client, Stakeholder, ClientType, ClientStatus, ClientSector,
  LocalizedText, CommunicationPreference, StakeholderType,
  StakeholderAuthorityLevel,
} from '@/lib/types';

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

function toLocalizedArray(v: unknown): LocalizedText[] {
  if (!Array.isArray(v)) return [];
  return (v as unknown[]).map(item => {
    if (item && typeof item === 'object' && 'ar' in item) return item as LocalizedText;
    return { ar: item as string, en: item as string };
  });
}

function hydrateClient(id: string, data: Record<string, unknown>): Client {
  const commPref: CommunicationPreference =
    data.communicationPreference && typeof data.communicationPreference === 'object'
      ? data.communicationPreference as CommunicationPreference
      : {
          channel:   (data.communicationChannel  ?? 'email')   as CommunicationPreference['channel'],
          frequency: (data.communicationFrequency ?? 'monthly') as CommunicationPreference['frequency'],
        };

  return {
    id,
    orgId:   data.orgId as string,
    name:    toLocalizedText(data.name),
    nameEn:  (data.nameEn as string) ?? undefined,
    type:    (data.type   as ClientType)    ?? 'private',
    sector:  (data.sector as ClientSector)  ?? 'other',
    status:  (data.status as ClientStatus)  ?? 'active',
    relationshipHealth: (data.relationshipHealth as Client['relationshipHealth']) ?? 'green',
    strategicPriorities: toLocalizedArray(data.strategicPriorities),
    painPoints:          toLocalizedArray(data.painPoints),
    successCriteria:     toLocalizedArray(data.successCriteria),
    communicationPreference: commPref,
    website: data.website as string | undefined,
    notes:   data.notes   as string | undefined,
    activeProjectsCount:   Number(data.activeProjectsCount   ?? 0),
    goalsCount:            Number(data.goalsCount            ?? 0),
    openRisksCount:        Number(data.openRisksCount        ?? 0),
    pendingDecisionsCount: Number(data.pendingDecisionsCount ?? 0),
    createdBy: data.createdBy as string,
    updatedBy: data.updatedBy as string,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    isDeleted: Boolean(data.isDeleted ?? false),
  };
}

function hydrateStakeholder(id: string, data: Record<string, unknown>): Stakeholder {
  const commPref: CommunicationPreference =
    data.communicationPreference && typeof data.communicationPreference === 'object'
      ? data.communicationPreference as CommunicationPreference
      : {
          channel:   (data.communicationChannel  ?? 'email')   as CommunicationPreference['channel'],
          frequency: (data.communicationFrequency ?? 'monthly') as CommunicationPreference['frequency'],
        };

  return {
    id,
    clientId: (data.clientId as string) ?? '',
    orgId:    (data.orgId    as string) ?? '',
    name:     data.name  as string,
    role:     (data.role as string) ?? '',
    email:    data.email as string,
    phone:    data.phone as string | undefined,
    stakeholderType:  (data.stakeholderType  as StakeholderType)           ?? 'other',
    authorityLevel:   (data.authorityLevel   as StakeholderAuthorityLevel) ?? 'medium',
    communicationPreference: commPref,
    communicationChannel:    commPref.channel,
    communicationFrequency:  commPref.frequency,
    nameEn: (data.nameEn as string) ?? undefined,
    roleEn: (data.roleEn as string) ?? undefined,
    isDecisionMaker: Boolean(data.isDecisionMaker ?? (data.authorityLevel === 'decision_maker')),
    isActive:  Boolean(data.isActive ?? true),
    createdAt: toDate(data.createdAt),
    updatedAt: data.updatedAt ? toDate(data.updatedAt) : undefined,
  };
}

// ─── Client CRUD ───────────────────────────────────────────────────────────

export async function getClients(orgId: string): Promise<Client[]> {
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.clients(orgId)), orderBy('createdAt', 'desc'))
  );
  return snap.docs
    .map(d => hydrateClient(d.id, d.data()))
    .filter(c => !c.isDeleted);
}

export async function getClient(orgId: string, clientId: string): Promise<Client | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.clients(orgId), clientId));
  if (!snap.exists()) return null;
  const client = hydrateClient(snap.id, snap.data());
  return client.isDeleted ? null : client;
}

export type CreateClientInput = {
  name:   LocalizedText;
  type:   ClientType;
  sector: ClientSector;
  status?: ClientStatus;
  relationshipHealth?: Client['relationshipHealth'];
  strategicPriorities?: LocalizedText[];
  painPoints?:          LocalizedText[];
  successCriteria?:     LocalizedText[];
  communicationPreference?: CommunicationPreference;
  website?: string;
  notes?:   string;
};

export async function createClient(
  orgId: string,
  userId: string,
  input: CreateClientInput
): Promise<string> {
  const ref = await addDoc(collection(db, COLLECTIONS.clients(orgId)), {
    orgId,
    ...input,
    status:             input.status             ?? 'active',
    relationshipHealth: input.relationshipHealth ?? 'green',
    strategicPriorities: input.strategicPriorities ?? [],
    painPoints:          input.painPoints          ?? [],
    successCriteria:     input.successCriteria     ?? [],
    communicationPreference: input.communicationPreference ?? { channel: 'email', frequency: 'monthly' },
    activeProjectsCount:   0,
    goalsCount:            0,
    openRisksCount:        0,
    pendingDecisionsCount: 0,
    isDeleted:  false,
    createdBy:  userId,
    updatedBy:  userId,
    createdAt:  serverTimestamp(),
    updatedAt:  serverTimestamp(),
  });
  return ref.id;
}

export type UpdateClientInput = Partial<CreateClientInput> & { status?: ClientStatus };

export async function updateClient(
  orgId: string,
  clientId: string,
  userId: string,
  input: UpdateClientInput
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.clients(orgId), clientId), {
    ...input,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

export async function archiveClient(
  orgId: string,
  clientId: string,
  userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.clients(orgId), clientId), {
    isDeleted: true,
    status:    'archived',
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

// ─── Stakeholder CRUD ──────────────────────────────────────────────────────

export async function getStakeholders(orgId: string, clientId: string): Promise<Stakeholder[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.stakeholders(orgId, clientId)),
      orderBy('createdAt', 'asc')
    )
  );
  return snap.docs
    .map(d => hydrateStakeholder(d.id, d.data()))
    .filter(s => s.isActive);
}

export type CreateStakeholderInput = {
  name:  string;
  role:  string;
  email: string;
  phone?: string;
  stakeholderType:  StakeholderType;
  authorityLevel:   StakeholderAuthorityLevel;
  communicationPreference: CommunicationPreference;
  isDecisionMaker: boolean;
};

export async function createStakeholder(
  orgId: string,
  clientId: string,
  input: CreateStakeholderInput
): Promise<string> {
  const ref = await addDoc(
    collection(db, COLLECTIONS.stakeholders(orgId, clientId)),
    {
      ...input,
      clientId,
      orgId,
      communicationChannel:   input.communicationPreference.channel,
      communicationFrequency: input.communicationPreference.frequency,
      isActive:  true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  );
  return ref.id;
}

export async function removeStakeholder(
  orgId: string,
  clientId: string,
  stakeholderId: string
): Promise<void> {
  await updateDoc(
    doc(db, COLLECTIONS.stakeholders(orgId, clientId), stakeholderId),
    { isActive: false, updatedAt: serverTimestamp() }
  );
}

// deactivateStakeholder = alias for removeStakeholder (isActive: false, no deletion)
export const deactivateStakeholder = removeStakeholder;

export type UpdateStakeholderInput = Partial<CreateStakeholderInput> & {
  isActive?: boolean;
};

export async function updateStakeholder(
  orgId: string,
  clientId: string,
  stakeholderId: string,
  input: UpdateStakeholderInput
): Promise<void> {
  const payload: Record<string, unknown> = {
    ...input,
    updatedAt: serverTimestamp(),
  };
  // Keep flat legacy fields in sync
  if (input.communicationPreference) {
    payload.communicationChannel   = input.communicationPreference.channel;
    payload.communicationFrequency = input.communicationPreference.frequency;
  }
  await updateDoc(
    doc(db, COLLECTIONS.stakeholders(orgId, clientId), stakeholderId),
    payload
  );
}
