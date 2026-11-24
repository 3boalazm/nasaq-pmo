/**
 * Accountability Service - RACI and Role Foundation (Sprint 2G)
 *
 * Manages:
 *   AccountabilityRole  - named PMO roles (generic, no HR integration)
 *   RaciAssignment      - Responsible/Accountable/Consulted/Informed entries
 *
 * Collections:
 *   organizations/{orgId}/accountabilityRoles
 *   organizations/{orgId}/raciAssignments
 *
 * No permissions enforced - just records accountability.
 */

import {
  collection, doc, addDoc, getDocs, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type { AccountabilityRole, RaciAssignment } from '@/lib/types';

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

function hydrateRole(id: string, data: Record<string, unknown>): AccountabilityRole {
  return {
    id,
    orgId:       (data.orgId       as string) ?? '',
    code:        data.code         as string | undefined,
    name:        (data.name        as string) ?? '',
    nameEn:      data.nameEn       as string | undefined,
    description: data.description  as string | undefined,
    scope:       (data.scope as AccountabilityRole['scope']) ?? undefined,
    isActive:    data.isActive !== undefined ? Boolean(data.isActive) : true,
    createdAt:   toOptDate(data.createdAt),
    updatedAt:   toOptDate(data.updatedAt),
    createdBy:   data.createdBy    as string | undefined,
    updatedBy:   data.updatedBy    as string | undefined,
  };
}

function hydrateRaci(id: string, data: Record<string, unknown>): RaciAssignment {
  return {
    id,
    orgId:      (data.orgId      as string) ?? '',
    targetType: (data.targetType as RaciAssignment['targetType']) ?? 'project',
    targetId:   (data.targetId   as string) ?? '',
    activity:   data.activity    as string | undefined,
    roleId:     data.roleId      as string | undefined,
    roleName:   data.roleName    as string | undefined,
    userId:     data.userId      as string | undefined,
    userName:   data.userName    as string | undefined,
    entityId:   data.entityId    as string | undefined,
    raci:       (data.raci as RaciAssignment['raci']) ?? 'responsible',
    notes:      data.notes       as string | undefined,
    createdAt:  toOptDate(data.createdAt),
    updatedAt:  toOptDate(data.updatedAt),
    createdBy:  data.createdBy   as string | undefined,
    updatedBy:  data.updatedBy   as string | undefined,
  };
}

// ---- Input types ----

export type CreateRoleInput = {
  name:         string;
  nameEn?:      string;
  code?:        string;
  description?: string;
  scope?:       AccountabilityRole['scope'];
  isActive?:    boolean;
};

export type UpdateRoleInput = Partial<CreateRoleInput>;

export type CreateRaciInput = {
  targetType:  RaciAssignment['targetType'];
  targetId:    string;
  raci:        RaciAssignment['raci'];
  activity?:   string;
  roleId?:     string;
  roleName?:   string;
  userId?:     string;
  userName?:   string;
  entityId?:   string;
  notes?:      string;
};

export type UpdateRaciInput = Partial<Omit<CreateRaciInput, 'targetType' | 'targetId'>>;

// ---- Accountability Roles CRUD ----

export async function getAccountabilityRoles(
  orgId: string
): Promise<AccountabilityRole[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.accountabilityRoles(orgId)),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateRole(d.id, d.data() as Record<string, unknown>));
}

export async function createAccountabilityRole(
  orgId:  string,
  userId: string,
  input:  CreateRoleInput
): Promise<string> {
  const payload: Record<string, unknown> = {
    orgId,
    name:     input.name.trim(),
    isActive: input.isActive ?? true,
    createdBy: userId,
    updatedBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.nameEn?.trim())      payload.nameEn      = input.nameEn.trim();
  if (input.code?.trim())        payload.code        = input.code.trim();
  if (input.description?.trim()) payload.description = input.description.trim();
  if (input.scope)               payload.scope       = input.scope;

  const ref = await addDoc(
    collection(db, COLLECTIONS.accountabilityRoles(orgId)),
    payload
  );
  return ref.id;
}

export async function updateAccountabilityRole(
  orgId:  string,
  roleId: string,
  userId: string,
  input:  UpdateRoleInput
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };
  if (input.name        !== undefined) patch.name        = input.name;
  if (input.nameEn      !== undefined) patch.nameEn      = input.nameEn;
  if (input.code        !== undefined) patch.code        = input.code;
  if (input.description !== undefined) patch.description = input.description;
  if (input.scope       !== undefined) patch.scope       = input.scope;
  if (input.isActive    !== undefined) patch.isActive    = input.isActive;

  await updateDoc(
    doc(db, COLLECTIONS.accountabilityRoles(orgId), roleId),
    patch
  );
}

// ---- RACI Assignments CRUD ----

export async function getRaciAssignments(
  orgId:       string,
  targetType?: RaciAssignment['targetType'],
  targetId?:   string
): Promise<RaciAssignment[]> {
  const col = collection(db, COLLECTIONS.raciAssignments(orgId));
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

  return snap.docs.map(d => hydrateRaci(d.id, d.data() as Record<string, unknown>));
}

export async function createRaciAssignment(
  orgId:  string,
  userId: string,
  input:  CreateRaciInput
): Promise<string> {
  const payload: Record<string, unknown> = {
    orgId,
    targetType: input.targetType,
    targetId:   input.targetId,
    raci:       input.raci,
    createdBy:  userId,
    updatedBy:  userId,
    createdAt:  serverTimestamp(),
    updatedAt:  serverTimestamp(),
  };
  if (input.activity?.trim())  payload.activity  = input.activity.trim();
  if (input.roleId?.trim())    payload.roleId    = input.roleId.trim();
  if (input.roleName?.trim())  payload.roleName  = input.roleName.trim();
  if (input.userId?.trim())    payload.userId    = input.userId.trim();
  if (input.userName?.trim())  payload.userName  = input.userName.trim();
  if (input.entityId?.trim())  payload.entityId  = input.entityId.trim();
  if (input.notes?.trim())     payload.notes     = input.notes.trim();

  const ref = await addDoc(
    collection(db, COLLECTIONS.raciAssignments(orgId)),
    payload
  );
  return ref.id;
}

export async function updateRaciAssignment(
  orgId:  string,
  raciId: string,
  userId: string,
  input:  UpdateRaciInput
): Promise<void> {
  const patch: Record<string, unknown> = {
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  };
  if (input.raci      !== undefined) patch.raci      = input.raci;
  if (input.activity  !== undefined) patch.activity  = input.activity;
  if (input.roleId    !== undefined) patch.roleId    = input.roleId;
  if (input.roleName  !== undefined) patch.roleName  = input.roleName;
  if (input.userId    !== undefined) patch.userId    = input.userId;
  if (input.userName  !== undefined) patch.userName  = input.userName;
  if (input.entityId  !== undefined) patch.entityId  = input.entityId;
  if (input.notes     !== undefined) patch.notes     = input.notes;

  await updateDoc(
    doc(db, COLLECTIONS.raciAssignments(orgId), raciId),
    patch
  );
}
