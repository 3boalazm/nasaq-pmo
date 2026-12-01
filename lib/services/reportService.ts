/**
 * Report Service — Client Report CRUD + Status Transitions
 *
 * Business rules:
 *   BR-R01: Cannot Deliver without PMO approval
 *   BR-R02: decisions_required section cannot be removed
 *   BR-R03: Delivered report is read-only
 *   BR-R04: Red projects must include ragReason
 */

import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc,
  query, where, orderBy, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  Report, ReportSection, ReportSectionType, ReportStatus,
  LocalizedText,
} from '@/lib/types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return new Date();
}

function toLT(v: unknown): LocalizedText {
  if (v && typeof v === 'object' && 'ar' in v) return v as LocalizedText;
  const s = (v as string) ?? '';
  return { ar: s, en: s };
}

function hydrateReport(id: string, data: Record<string, unknown>): Report {
  return {
    id,
    orgId:      data.orgId as string,
    clientId:   data.clientId as string,
    clientName: toLT(data.clientName),
    title:      toLT(data.title),
    status:     (data.status as ReportStatus) ?? 'draft',
    sections:   (data.sections as ReportSection[]) ?? [],
    generatedAt: toDate(data.generatedAt),
    generatedBy: data.generatedBy as string,
    approvedAt:  data.approvedAt ? toDate(data.approvedAt) : undefined,
    approvedBy:  data.approvedBy as string | undefined,
    deliveredAt: data.deliveredAt ? toDate(data.deliveredAt) : undefined,
    notes:       data.notes as string | undefined,
    createdBy:   data.createdBy as string,
    updatedBy:   data.updatedBy as string,
    createdAt:   toDate(data.createdAt),
    updatedAt:   toDate(data.updatedAt),
    isDeleted:   Boolean(data.isDeleted ?? false),
  };
}

// ─── Default sections template ───────────────────────────────────────────────

export function buildDefaultSections(): ReportSection[] {
  const uid = () => Math.random().toString(36).slice(2, 9);
  return [
    {
      id:       uid(),
      type:     'decisions_required',
      title:    { ar: 'القرارات المطلوبة من العميل', en: 'Decisions Required From Client' },
      editable: false,
      removable: false,   // BR-R02: cannot be removed
    },
    {
      id:       uid(),
      type:     'executive_summary',
      title:    { ar: 'الملخص التنفيذي', en: 'Executive Summary' },
      editable: true,
      removable: true,
      content:  '',
    },
    {
      id:       uid(),
      type:     'project_status',
      title:    { ar: 'حالة المشاريع', en: 'Project Status' },
      editable: false,
      removable: true,
    },
    {
      id:       uid(),
      type:     'deliverables_status',
      title:    { ar: 'حالة التسليمات', en: 'Deliverables Status' },
      editable: false,
      removable: true,
    },
    {
      id:       uid(),
      type:     'upcoming_milestones',
      title:    { ar: 'المعالم القادمة', en: 'Upcoming Milestones' },
      editable: false,
      removable: true,
    },
    {
      id:       uid(),
      type:     'risks_attention',
      title:    { ar: 'المخاطر التي تتطلب الانتباه', en: 'Risks Needing Attention' },
      editable: false,
      removable: true,
    },
  ];
}

// ─── READ ─────────────────────────────────────────────────────────────────────

export async function getReports(orgId: string): Promise<Report[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.reports(orgId)),
      where('isDeleted', '==', false),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateReport(d.id, d.data()));
}

export async function getReportsByClient(orgId: string, clientId: string): Promise<Report[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.reports(orgId)),
      where('isDeleted', '==', false),
      where('clientId', '==', clientId),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateReport(d.id, d.data()));
}

export async function getReport(orgId: string, reportId: string): Promise<Report | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.reports(orgId), reportId));
  if (!snap.exists()) return null;
  return hydrateReport(snap.id, snap.data());
}

// ─── CREATE ───────────────────────────────────────────────────────────────────

export async function createReport(
  orgId: string,
  userId: string,
  clientId: string,
  clientName: LocalizedText
): Promise<string> {
  const now   = new Date();
  const month = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const title: LocalizedText = {
    ar: `تقرير حالة — ${clientName.ar} — ${now.toLocaleDateString('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' })}`,
    en: `Status Report — ${clientName.en || clientName.ar} — ${month}`,
  };

  const ref = await addDoc(collection(db, COLLECTIONS.reports(orgId)), {
    orgId,
    clientId,
    clientName,
    title,
    status:      'draft' as ReportStatus,
    sections:    buildDefaultSections(),
    generatedAt: serverTimestamp(),
    generatedBy: userId,
    approvedAt:  null,
    approvedBy:  null,
    deliveredAt: null,
    notes:       null,
    isDeleted:   false,
    createdBy:   userId,
    updatedBy:   userId,
    createdAt:   serverTimestamp(),
    updatedAt:   serverTimestamp(),
  });
  return ref.id;
}

// ─── UPDATE SECTIONS ──────────────────────────────────────────────────────────

export async function updateReportSections(
  orgId: string,
  reportId: string,
  userId: string,
  sections: ReportSection[]
): Promise<void> {
  // BR-R02: enforce decisions_required always present
  const hasDecisions = sections.some(s => s.type === 'decisions_required');
  if (!hasDecisions) throw new Error('BR-R02: decisions_required section cannot be removed');

  await updateDoc(doc(db, COLLECTIONS.reports(orgId), reportId), {
    sections,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

export async function updateSectionContent(
  orgId: string,
  reportId: string,
  sectionId: string,
  content: string,
  userId: string,
  currentSections: ReportSection[]
): Promise<void> {
  const updated = currentSections.map(s =>
    s.id === sectionId ? { ...s, content } : s
  );
  await updateDoc(doc(db, COLLECTIONS.reports(orgId), reportId), {
    sections:  updated,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

// ─── STATUS TRANSITIONS ───────────────────────────────────────────────────────

export async function submitForPMOApproval(
  orgId: string, reportId: string, userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reports(orgId), reportId), {
    status:    'pending_pmo_approval' as ReportStatus,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

export async function approveReport(
  orgId: string, reportId: string, userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reports(orgId), reportId), {
    status:     'pending_pmo_approval' as ReportStatus,
    approvedAt: serverTimestamp(),
    approvedBy: userId,
    updatedBy:  userId,
    updatedAt:  serverTimestamp(),
  });
}

/** BR-R01: Cannot deliver without approval */
export async function deliverReport(
  orgId: string, reportId: string, userId: string, report: Report
): Promise<void> {
  if (!report.approvedBy) {
    throw new Error('BR-R01: Report must be approved by PMO before delivery');
  }
  await updateDoc(doc(db, COLLECTIONS.reports(orgId), reportId), {
    status:      'delivered' as ReportStatus,
    deliveredAt: serverTimestamp(),
    updatedBy:   userId,
    updatedAt:   serverTimestamp(),
  });
}

export async function acknowledgeReport(
  orgId: string, reportId: string, userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reports(orgId), reportId), {
    status:    'acknowledged' as ReportStatus,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}

export async function returnToDraft(
  orgId: string, reportId: string, userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reports(orgId), reportId), {
    status:    'draft' as ReportStatus,
    approvedBy: null,
    approvedAt: null,
    updatedBy:  userId,
    updatedAt:  serverTimestamp(),
  });
}

export async function archiveReport(
  orgId: string, reportId: string, userId: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.reports(orgId), reportId), {
    isDeleted: true,
    updatedBy: userId,
    updatedAt: serverTimestamp(),
  });
}
