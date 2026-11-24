/**
 * Organization Service — ICT PMO Master Data (Sprint 1B)
 *
 * Manages the four new IAU ICT PMO master-data collections:
 *   universityEntities  — organisational units (university → center → dept → unit)
 *   committees          — governance and steering bodies
 *   vendors             — external delivery partners
 *   slas                — service level agreements
 *
 * Pattern:
 *   - Pure functions — no classes
 *   - Uses COLLECTIONS helper from lib/types (single source of truth for paths)
 *   - hydrateX() converts raw Firestore data to typed interfaces
 *   - Soft-existence checks in seedDemoICTPMOData (idempotent — demo only, never called automatically)
 */

import {
  collection, doc, getDocs, getDoc,
  addDoc, updateDoc, query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  UniversityEntity, UniversityEntityType,
  Vendor, VendorStatus,
  ServiceLevelAgreement, SLAStatus,
  Committee, CommitteeType,
  LocalizedText,
} from '@/lib/types';

// ─── Date helpers ─────────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return new Date();
}

function toOptDate(v: unknown): Date | undefined {
  if (!v) return undefined;
  return toDate(v);
}

function toLT(v: unknown): LocalizedText {
  if (v && typeof v === 'object' && 'ar' in v) return v as LocalizedText;
  const s = (v as string) ?? '';
  return { ar: s, en: s };
}

function toOptLT(v: unknown): LocalizedText | undefined {
  if (!v) return undefined;
  return toLT(v);
}

// ─── Hydration ────────────────────────────────────────────────────────────────

function hydrateEntity(id: string, data: Record<string, unknown>): UniversityEntity {
  return {
    id,
    orgId:    data.orgId as string,
    ref:      (data.ref as string) ?? id.slice(0, 6).toUpperCase(),
    name:     toLT(data.name),
    type:     (data.type as UniversityEntityType) ?? 'department',
    code:     (data.code as string) ?? undefined,
    parentEntityId: (data.parentEntityId as string) ?? undefined,
    headName:  (data.headName as string) ?? undefined,
    email:     (data.email as string) ?? undefined,
    phone:     (data.phone as string) ?? undefined,
    description: toOptLT(data.description),
    isActive:  Boolean(data.isActive ?? true),
    isDeleted: Boolean(data.isDeleted ?? false),
    createdBy: (data.createdBy as string) ?? '',
    updatedBy: (data.updatedBy as string) ?? '',
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function hydrateVendor(id: string, data: Record<string, unknown>): Vendor {
  return {
    id,
    orgId:        data.orgId as string,
    ref:          (data.ref as string) ?? id.slice(0, 6).toUpperCase(),
    name:         toLT(data.name),
    cr:           (data.cr as string) ?? undefined,
    vatNo:        (data.vatNo as string) ?? undefined,
    contactName:  (data.contactName as string) ?? undefined,
    email:        (data.email as string) ?? undefined,
    phone:        (data.phone as string) ?? undefined,
    status:       (data.status as VendorStatus) ?? 'active',
    categories:   (data.categories as string[]) ?? [],
    activeContractsCount: Number(data.activeContractsCount ?? 0),
    notes:        (data.notes as string) ?? undefined,
    isActive:     Boolean(data.isActive ?? true),
    isDeleted:    Boolean(data.isDeleted ?? false),
    createdBy:    (data.createdBy as string) ?? '',
    updatedBy:    (data.updatedBy as string) ?? '',
    createdAt:    toDate(data.createdAt),
    updatedAt:    toDate(data.updatedAt),
  };
}

function hydrateSLA(id: string, data: Record<string, unknown>): ServiceLevelAgreement {
  return {
    id,
    orgId:      data.orgId as string,
    ref:        (data.ref as string) ?? id.slice(0, 6).toUpperCase(),
    title:      toLT(data.title),
    vendorId:   (data.vendorId as string) ?? undefined,
    projectId:  (data.projectId as string) ?? undefined,
    startDate:  toOptDate(data.startDate),
    endDate:    toOptDate(data.endDate),
    status:     (data.status as SLAStatus) ?? 'active',
    responseTimeHours:   Number(data.responseTimeHours ?? 24),
    resolutionTimeHours: Number(data.resolutionTimeHours ?? 120),
    uptimeTarget:   data.uptimeTarget ? Number(data.uptimeTarget) : undefined,
    penaltyClause:  (data.penaltyClause as string) ?? undefined,
    notes:          (data.notes as string) ?? undefined,
    isActive:  Boolean(data.isActive ?? true),
    isDeleted: Boolean(data.isDeleted ?? false),
    createdBy: (data.createdBy as string) ?? '',
    updatedBy: (data.updatedBy as string) ?? '',
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function hydrateCommittee(id: string, data: Record<string, unknown>): Committee {
  return {
    id,
    orgId:             data.orgId as string,
    ref:               (data.ref as string) ?? id.slice(0, 6).toUpperCase(),
    name:              toLT(data.name),
    type:              (data.type as CommitteeType) ?? 'governance',
    chairUserId:       (data.chairUserId as string) ?? undefined,
    chairName:         (data.chairName as string) ?? undefined,
    memberUserIds:     (data.memberUserIds as string[]) ?? [],
    externalMembers:   (data.externalMembers as string[]) ?? [],
    meetingFrequency:  (data.meetingFrequency as Committee['meetingFrequency']) ?? 'monthly',
    isActive:          Boolean(data.isActive ?? true),
    isDeleted:         Boolean(data.isDeleted ?? false),
    createdBy:         (data.createdBy as string) ?? '',
    updatedBy:         (data.updatedBy as string) ?? '',
    createdAt:         toDate(data.createdAt),
    updatedAt:         toDate(data.updatedAt),
  };
}

// ─── University Entities ───────────────────────────────────────────────────────

export async function listUniversityEntities(orgId: string): Promise<UniversityEntity[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.universityEntities(orgId)),
      where('isDeleted', '==', false),
      orderBy('createdAt', 'asc'),
    )
  );
  return snap.docs.map(d => hydrateEntity(d.id, d.data()));
}

export async function listRootEntities(orgId: string): Promise<UniversityEntity[]> {
  const all = await listUniversityEntities(orgId);
  return all.filter(e => !e.parentEntityId);
}

export async function listChildEntities(
  orgId: string,
  parentEntityId: string
): Promise<UniversityEntity[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.universityEntities(orgId)),
      where('isDeleted', '==', false),
      where('parentEntityId', '==', parentEntityId),
    )
  );
  return snap.docs.map(d => hydrateEntity(d.id, d.data()));
}

export async function getUniversityEntityById(
  orgId: string,
  entityId: string
): Promise<UniversityEntity | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.universityEntities(orgId), entityId));
  if (!snap.exists()) return null;
  const e = hydrateEntity(snap.id, snap.data());
  return e.isDeleted ? null : e;
}

// ─── Vendors ──────────────────────────────────────────────────────────────────

export async function listVendors(orgId: string): Promise<Vendor[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.vendors(orgId)),
      where('isDeleted', '==', false),
      orderBy('createdAt', 'asc'),
    )
  );
  return snap.docs.map(d => hydrateVendor(d.id, d.data()));
}

export async function getVendorById(orgId: string, vendorId: string): Promise<Vendor | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.vendors(orgId), vendorId));
  if (!snap.exists()) return null;
  const v = hydrateVendor(snap.id, snap.data());
  return v.isDeleted ? null : v;
}

// ─── Committees ───────────────────────────────────────────────────────────────

export async function listCommittees(orgId: string): Promise<Committee[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.committees(orgId)),
      where('isDeleted', '==', false),
      orderBy('createdAt', 'asc'),
    )
  );
  return snap.docs.map(d => hydrateCommittee(d.id, d.data()));
}

export async function getCommitteeById(
  orgId: string,
  committeeId: string
): Promise<Committee | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.committees(orgId), committeeId));
  if (!snap.exists()) return null;
  const c = hydrateCommittee(snap.id, snap.data());
  return c.isDeleted ? null : c;
}

// ─── SLAs ─────────────────────────────────────────────────────────────────────

export async function listSLAs(orgId: string): Promise<ServiceLevelAgreement[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.slas(orgId)),
      where('isDeleted', '==', false),
      orderBy('createdAt', 'asc'),
    )
  );
  return snap.docs.map(d => hydrateSLA(d.id, d.data()));
}

// ─── ICT PMO Seed — idempotent ────────────────────────────────────────────────
//
// Seeding strategy:
//   1. Check by (name.ar) or (ref) before writing — never double-writes.
//   2. Returns { seeded, skipped, errors } for UI reporting.
//   3. Order: entities first (need IDs for parentEntityId), then committees, vendors, SLAs.

export interface SeedICTResult {
  seeded:  number;
  skipped: number;
  errors:  string[];
}

async function seedDocument(
  collPath: string,
  dedupeField: string,
  dedupeValue: string,
  data: Record<string, unknown>
): Promise<'seeded' | 'skipped' | 'error'> {
  try {
    const existing = await getDocs(
      query(collection(db, collPath), where(dedupeField, '==', dedupeValue))
    );
    if (!existing.empty) return 'skipped';
    await addDoc(collection(db, collPath), data);
    return 'seeded';
  } catch {
    return 'error';
  }
}

// ─── CRUD — Create / Update ───────────────────────────────────────────────────
// These functions support manual data entry from the UI.
// All writes go through COLLECTIONS paths — never hardcode Firestore paths here.

export interface CreateEntityInput {
  nameAr:         string;
  nameEn?:        string;
  type:           UniversityEntityType;
  code?:          string;
  parentEntityId?: string;
  headName?:      string;
  email?:         string;
  phone?:         string;
  descriptionAr?: string;
  descriptionEn?: string;
}

export async function createUniversityEntity(
  orgId: string,
  userId: string,
  input: CreateEntityInput,
): Promise<string> {
  // Auto-generate sequential ref: ENT-001, ENT-002, …
  const snap = await getDocs(query(collection(db, COLLECTIONS.universityEntities(orgId)), where('isDeleted', '==', false)));
  const ref = `ENT-${String(snap.size + 1).padStart(3, '0')}`;

  const docRef = await addDoc(collection(db, COLLECTIONS.universityEntities(orgId)), {
    orgId,
    ref,
    name:           { ar: input.nameAr, en: input.nameEn ?? input.nameAr },
    type:           input.type,
    code:           input.code ?? null,
    parentEntityId: input.parentEntityId ?? null,
    headName:       input.headName ?? null,
    email:          input.email ?? null,
    phone:          input.phone ?? null,
    description:    input.descriptionAr
                      ? { ar: input.descriptionAr, en: input.descriptionEn ?? input.descriptionAr }
                      : null,
    isActive:  true,
    isDeleted: false,
    createdBy: userId,
    updatedBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function updateUniversityEntity(
  orgId: string,
  entityId: string,
  userId: string,
  input: Partial<CreateEntityInput>,
): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp(), updatedBy: userId };
  if (input.nameAr !== undefined) patch.name = { ar: input.nameAr, en: input.nameEn ?? input.nameAr };
  if (input.type !== undefined) patch.type = input.type;
  if (input.code !== undefined) patch.code = input.code;
  if (input.parentEntityId !== undefined) patch.parentEntityId = input.parentEntityId;
  if (input.headName !== undefined) patch.headName = input.headName;
  if (input.email !== undefined) patch.email = input.email;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.descriptionAr !== undefined) {
    patch.description = { ar: input.descriptionAr, en: input.descriptionEn ?? input.descriptionAr };
  }
  await updateDoc(doc(db, COLLECTIONS.universityEntities(orgId), entityId), patch);
}

export interface CreateCommitteeInput {
  nameAr:           string;
  nameEn?:          string;
  type:             CommitteeType;
  meetingFrequency: Committee['meetingFrequency'];
  chairName?:       string;
}

export async function createCommittee(
  orgId: string,
  userId: string,
  input: CreateCommitteeInput,
): Promise<string> {
  const snap = await getDocs(query(collection(db, COLLECTIONS.committees(orgId)), where('isDeleted', '==', false)));
  const ref = `CMT-${String(snap.size + 1).padStart(3, '0')}`;

  const docRef = await addDoc(collection(db, COLLECTIONS.committees(orgId)), {
    orgId, ref,
    name:             { ar: input.nameAr, en: input.nameEn ?? input.nameAr },
    type:             input.type,
    meetingFrequency: input.meetingFrequency,
    chairName:        input.chairName ?? null,
    memberUserIds:    [],
    externalMembers:  [],
    isActive:  true,
    isDeleted: false,
    createdBy: userId,
    updatedBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export interface CreateVendorInput {
  nameAr:       string;
  nameEn?:      string;
  categories:   string[];
  contactName?: string;
  email?:       string;
  phone?:       string;
  cr?:          string;
}

export async function createVendor(
  orgId: string,
  userId: string,
  input: CreateVendorInput,
): Promise<string> {
  const snap = await getDocs(query(collection(db, COLLECTIONS.vendors(orgId)), where('isDeleted', '==', false)));
  const ref = `VND-${String(snap.size + 1).padStart(3, '0')}`;

  const docRef = await addDoc(collection(db, COLLECTIONS.vendors(orgId)), {
    orgId, ref,
    name:         { ar: input.nameAr, en: input.nameEn ?? input.nameAr },
    categories:   input.categories,
    contactName:  input.contactName ?? null,
    email:        input.email ?? null,
    phone:        input.phone ?? null,
    cr:           input.cr ?? null,
    status:       'active' as const,
    activeContractsCount: 0,
    isActive:  true,
    isDeleted: false,
    createdBy: userId,
    updatedBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export interface CreateSLAInput {
  titleAr:              string;
  titleEn?:             string;
  responseTimeHours:    number;
  resolutionTimeHours:  number;
  uptimeTarget?:        number;
  notes?:               string;
}

export async function createSLA(
  orgId: string,
  userId: string,
  input: CreateSLAInput,
): Promise<string> {
  const snap = await getDocs(query(collection(db, COLLECTIONS.slas(orgId)), where('isDeleted', '==', false)));
  const ref = `SLA-${String(snap.size + 1).padStart(3, '0')}`;

  const docRef = await addDoc(collection(db, COLLECTIONS.slas(orgId)), {
    orgId, ref,
    title:               { ar: input.titleAr, en: input.titleEn ?? input.titleAr },
    responseTimeHours:   input.responseTimeHours,
    resolutionTimeHours: input.resolutionTimeHours,
    uptimeTarget:        input.uptimeTarget ?? null,
    notes:               input.notes ?? null,
    status:              'active' as const,
    isActive:  true,
    isDeleted: false,
    createdBy: userId,
    updatedBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

// ─── Demo Seed — optional, never called automatically ─────────────────────────
// This seeds sample/placeholder data for demonstration purposes ONLY.
// Real organization data must be entered manually or imported from official files.
// Calling this in production is not required and should remain user-initiated.
//
// @deprecated-name seedICTPMOMasterData (renamed to make demo intent explicit)
export async function seedDemoICTPMOData(
  orgId: string,
  userId: string
): Promise<SeedICTResult> {
  const result: SeedICTResult = { seeded: 0, skipped: 0, errors: [] };
  const now = serverTimestamp();
  const base = { orgId, isDeleted: false, createdBy: userId, updatedBy: userId, createdAt: now, updatedAt: now };

  // ── Step 1: University Entities ─────────────────────────────────────────────
  const entPath = COLLECTIONS.universityEntities(orgId);

  const ENTITIES: { ref: string; name: LocalizedText; type: UniversityEntityType; code?: string; parentCode?: string; headName?: string }[] = [
    // Root
    { ref: 'ENT-IAU',  name: { ar: 'جامعة الإمام عبدالرحمن بن فيصل', en: 'Imam Abdulrahman Bin Faisal University' }, type: 'university', code: 'IAU' },
    // Center
    { ref: 'ENT-CITC', name: { ar: 'مركز الاتصالات وتقنية المعلومات', en: 'Communication and Information Technology Center' }, type: 'center', code: 'CITC', parentCode: 'IAU' },
    // Leadership
    { ref: 'ENT-SGO',  name: { ar: 'مكتب المشرف العام', en: 'General Supervisor Office' }, type: 'unit', parentCode: 'CITC' },
    { ref: 'ENT-ACU',  name: { ar: 'وحدة الاتصالات الإدارية', en: 'Administrative Communications Unit' }, type: 'unit', parentCode: 'CITC' },
    // Departments
    { ref: 'ENT-TAO',  name: { ar: 'إدارة الشؤون الفنية والعمليات', en: 'Technical Affairs and Operations Department' }, type: 'department', parentCode: 'CITC' },
    { ref: 'ENT-AFA',  name: { ar: 'إدارة الشؤون الإدارية والمالية', en: 'Administrative and Financial Affairs Department' }, type: 'department', parentCode: 'CITC' },
    { ref: 'ENT-DCQ',  name: { ar: 'إدارة التطوير والجودة الشاملة', en: 'Development and Comprehensive Quality Department' }, type: 'department', parentCode: 'CITC' },
    // Under Technical Affairs
    { ref: 'ENT-TS',   name: { ar: 'قسم الدعم الفني', en: 'Technical Support Section' }, type: 'unit', parentCode: 'TAO' },
    { ref: 'ENT-SM',   name: { ar: 'قسم إدارة الأنظمة', en: 'Systems Management Section' }, type: 'unit', parentCode: 'TAO' },
    { ref: 'ENT-NM',   name: { ar: 'قسم إدارة الشبكات', en: 'Network Management Section' }, type: 'unit', parentCode: 'TAO' },
    { ref: 'ENT-CC',   name: { ar: 'وحدة الحوسبة السحابية', en: 'Cloud Computing Unit' }, type: 'unit', parentCode: 'TAO' },
    // Under Administrative and Financial Affairs
    { ref: 'ENT-TR',   name: { ar: 'قسم التدريب', en: 'Training Section' }, type: 'unit', parentCode: 'AFA' },
    { ref: 'ENT-LS',   name: { ar: 'قسم الدعم اللوجستي', en: 'Logistics Support Section' }, type: 'unit', parentCode: 'AFA' },
    { ref: 'ENT-PMO',  name: { ar: 'مكتب إدارة المشاريع', en: 'Project Management Office' }, type: 'unit', parentCode: 'AFA' },
    { ref: 'ENT-DTP',  name: { ar: 'وحدة مشاريع التحول الرقمي', en: 'Digital Transformation Projects Unit' }, type: 'unit', parentCode: 'AFA' },
    { ref: 'ENT-CR',   name: { ar: 'قسم الاتصالات والاستقبال', en: 'Communications and Reception Section' }, type: 'unit', parentCode: 'AFA' },
    { ref: 'ENT-LB',   name: { ar: 'وحدة الرخص والميزانيات', en: 'Licensing and Budgeting Unit' }, type: 'unit', parentCode: 'AFA' },
    { ref: 'ENT-FP',   name: { ar: 'وحدة الشؤون المالية والمشتريات', en: 'Financial and Procurement Affairs Unit' }, type: 'unit', parentCode: 'AFA' },
    { ref: 'ENT-FU',   name: { ar: 'وحدة المتابعة', en: 'Follow-up Unit' }, type: 'unit', parentCode: 'AFA' },
    // Under Development and Quality
    { ref: 'ENT-ASD',  name: { ar: 'قسم تطوير الأنظمة والتطبيقات', en: 'Application and Systems Development Section' }, type: 'unit', parentCode: 'DCQ' },
    { ref: 'ENT-PR',   name: { ar: 'قسم العلاقات العامة', en: 'Public Relations Section' }, type: 'unit', parentCode: 'DCQ' },
    { ref: 'ENT-DT',   name: { ar: 'قسم التحول الرقمي', en: 'Digital Transformation Section' }, type: 'unit', parentCode: 'DCQ' },
    { ref: 'ENT-QA',   name: { ar: 'قسم ضمان الجودة', en: 'Quality Assurance Section' }, type: 'unit', parentCode: 'DCQ' },
    // External / related
    { ref: 'ENT-HI',   name: { ar: 'قسم المعلوماتية الصحية', en: 'Health Informatics Section' }, type: 'unit', parentCode: 'CITC' },
    { ref: 'ENT-PC',   name: { ar: 'قسم الشراكات والتعاون', en: 'Partnerships and Collaboration Section' }, type: 'unit', parentCode: 'CITC' },
  ];

  // First pass: seed entities without parentEntityId (university + center)
  // Second pass: seed entities needing parentEntityId
  // Build a code → Firestore ID map
  const codeToId: Record<string, string> = {};

  // Seed roots first (no parent)
  for (const ent of ENTITIES.filter(e => !e.parentCode)) {
    const status = await seedDocument(entPath, 'ref', ent.ref, {
      ...base,
      ref: ent.ref, name: ent.name, type: ent.type,
      code: ent.code ?? null, parentEntityId: null,
      headName: ent.headName ?? null, isActive: true,
    });
    if (status === 'seeded') {
      // Get the just-created ID
      const snap = await getDocs(query(collection(db, entPath), where('ref', '==', ent.ref)));
      if (!snap.empty) codeToId[ent.code ?? ent.ref] = snap.docs[0].id;
      result.seeded++;
    } else if (status === 'skipped') {
      const snap = await getDocs(query(collection(db, entPath), where('ref', '==', ent.ref)));
      if (!snap.empty) codeToId[ent.code ?? ent.ref] = snap.docs[0].id;
      result.skipped++;
    } else {
      result.errors.push(`Entity ${ent.ref}`);
    }
  }

  // Build code → ID for non-root entities too (need CITC, TAO, AFA, DCQ IDs)
  // Fetch all seeded entities to get their Firestore IDs
  const allSnap = await getDocs(query(collection(db, entPath), where('isDeleted', '==', false)));
  for (const d of allSnap.docs) {
    const ref = d.data().ref as string;
    const code = d.data().code as string | undefined;
    codeToId[ref] = d.id;
    if (code) codeToId[code] = d.id;
    // Also map short code without ENT- prefix
    const short = ref.replace('ENT-', '');
    codeToId[short] = d.id;
  }

  // Seed children
  for (const ent of ENTITIES.filter(e => !!e.parentCode)) {
    const parentId = codeToId[ent.parentCode!] ?? null;
    const status = await seedDocument(entPath, 'ref', ent.ref, {
      ...base,
      ref: ent.ref, name: ent.name, type: ent.type,
      code: ent.code ?? null,
      parentEntityId: parentId,
      headName: ent.headName ?? null, isActive: true,
    });
    if (status === 'seeded') result.seeded++;
    else if (status === 'skipped') result.skipped++;
    else result.errors.push(`Entity ${ent.ref}`);
  }

  // ── Step 2: Committees ────────────────────────────────────────────────────
  const cmtPath = COLLECTIONS.committees(orgId);
  const COMMITTEES: { ref: string; name: LocalizedText; type: CommitteeType; meetingFrequency: Committee['meetingFrequency'] }[] = [
    { ref: 'CMT-001', name: { ar: 'اللجنة التوجيهية لمشاريع تقنية المعلومات', en: 'ICT Steering Committee' },                   type: 'steering',   meetingFrequency: 'monthly'   },
    { ref: 'CMT-002', name: { ar: 'اللجنة التنفيذية لمشاريع تقنية المعلومات', en: 'ICT Executive Committee' },                  type: 'executive',  meetingFrequency: 'bi_weekly' },
    { ref: 'CMT-003', name: { ar: 'لجنة الحوكمة التقنية',                       en: 'ICT Governance Committee' },                 type: 'governance', meetingFrequency: 'monthly'   },
    { ref: 'CMT-004', name: { ar: 'لجنة مراجعة مكتب إدارة المشاريع',            en: 'PMO Review Board' },                         type: 'pmo_review', meetingFrequency: 'weekly'    },
    { ref: 'CMT-005', name: { ar: 'لجنة التقييم الفني',                          en: 'Technical Evaluation Committee' },           type: 'technical',  meetingFrequency: 'as_needed' },
  ];
  for (const cmt of COMMITTEES) {
    const status = await seedDocument(cmtPath, 'ref', cmt.ref, {
      ...base, ...cmt, memberUserIds: [], externalMembers: [], isActive: true,
    });
    if (status === 'seeded') result.seeded++;
    else if (status === 'skipped') result.skipped++;
    else result.errors.push(`Committee ${cmt.ref}`);
  }

  // ── Step 3: Vendors ───────────────────────────────────────────────────────
  const vndPath = COLLECTIONS.vendors(orgId);
  const VENDORS: { ref: string; name: LocalizedText; categories: string[] }[] = [
    { ref: 'VND-001', name: { ar: 'تنفيذ داخلي بواسطة مركز الاتصالات وتقنية المعلومات', en: 'Internal ICT Delivery' },      categories: ['internal', 'operations', 'software']         },
    { ref: 'VND-002', name: { ar: 'شركة تنفيذ خارجية - نموذج',                           en: 'External Vendor Placeholder' }, categories: ['software', 'infrastructure', 'consulting']   },
  ];
  for (const v of VENDORS) {
    const status = await seedDocument(vndPath, 'ref', v.ref, {
      ...base, ...v, status: 'active' as const, activeContractsCount: 0, isActive: true,
    });
    if (status === 'seeded') result.seeded++;
    else if (status === 'skipped') result.skipped++;
    else result.errors.push(`Vendor ${v.ref}`);
  }

  // ── Step 4: SLAs ──────────────────────────────────────────────────────────
  const slaPath = COLLECTIONS.slas(orgId);
  const SLAS: { ref: string; title: LocalizedText; responseTimeHours: number; resolutionTimeHours: number }[] = [
    { ref: 'SLA-001', title: { ar: 'اتفاقية مستوى الخدمة للطلبات الحرجة',    en: 'Critical ICT Request SLA'  }, responseTimeHours: 4,  resolutionTimeHours: 24  },
    { ref: 'SLA-002', title: { ar: 'اتفاقية مستوى الخدمة للطلبات القياسية',  en: 'Standard ICT Request SLA'  }, responseTimeHours: 24, resolutionTimeHours: 120 },
    { ref: 'SLA-003', title: { ar: 'اتفاقية مستوى الخدمة للمشاريع الصغيرة', en: 'Mini Project SLA'           }, responseTimeHours: 48, resolutionTimeHours: 240 },
  ];
  for (const sla of SLAS) {
    const status = await seedDocument(slaPath, 'ref', sla.ref, {
      ...base, ...sla, status: 'active' as const, isActive: true,
    });
    if (status === 'seeded') result.seeded++;
    else if (status === 'skipped') result.skipped++;
    else result.errors.push(`SLA ${sla.ref}`);
  }

  return result;
}
