/**
 * Engagement Service — Sprint 1C
 *
 * Handles the creation of "Client Engagement" projects — projects that
 * represent platform implementation/customization work for a client entity.
 *
 * This is SEPARATE from the client entity's own operational portfolio projects,
 * which will be imported later from official data files.
 *
 * Key principle: These projects use the existing Project module and createProject()
 * service — no new collections, no schema changes, fully backward-compatible.
 */

import { getDocs, query, collection, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import { createProject } from '@/lib/services/projectService';

// ─── Implementation Checklist (static template — Sprint 1C) ──────────────────
// Rendered as UI for now; can be linked to real deliverables in a future sprint.

export interface ChecklistItem {
  id:          string;
  phase:       string;
  titleAr:     string;
  titleEn:     string;
  status:      'pending' | 'in_progress' | 'done';
  sprint?:     string;
  notes?:      string;
}

export const CLIENT_ENGAGEMENT_CHECKLIST: ChecklistItem[] = [
  // Foundation
  { id: 'chk-01', phase: 'Foundation',   sprint: '1A', status: 'done',        titleAr: 'مراجعة المعمارية وتدقيق الكود الحالي',          titleEn: 'Architecture audit and codebase review' },
  { id: 'chk-02', phase: 'Foundation',   sprint: '1A', status: 'done',        titleAr: 'إضافة أنواع البيانات الأساسية (ICT PMO Types)',   titleEn: 'Add ICT PMO foundation types (Sprint 1A)' },
  { id: 'chk-03', phase: 'Foundation',   sprint: '1B', status: 'done',        titleAr: 'بناء قاعدة بيانات الهيكل التنظيمي القابلة للتخصيص', titleEn: 'Configurable organization master data foundation (Sprint 1B)' },
  { id: 'chk-04', phase: 'Foundation',   sprint: '1B', status: 'done',        titleAr: 'إعداد صفحة استيراد البيانات (placeholder)',         titleEn: 'Data import page prepared (placeholder)' },
  { id: 'chk-05', phase: 'Foundation',   sprint: '1B', status: 'done',        titleAr: 'نشر قواعد Firestore في الإنتاج',                   titleEn: 'Firestore rules deployed to production' },
  // Configuration
  { id: 'chk-06', phase: 'Configuration', sprint: '1C', status: 'done',       titleAr: 'إنشاء مشروع تنفيذ الجهة (Client Engagement)',      titleEn: 'Client Engagement project created (Sprint 1C)' },
  { id: 'chk-07', phase: 'Configuration', sprint: '1C', status: 'in_progress', titleAr: 'ربط سجل المشاريع بالهيكل التنظيمي',                titleEn: 'Project registry linked to org structure' },
  { id: 'chk-08', phase: 'Configuration', sprint: '2',  status: 'pending',    titleAr: 'تهيئة بوابة Intake لطلبات المشاريع',              titleEn: 'Demand intake gateway configuration' },
  { id: 'chk-09', phase: 'Configuration', sprint: '2',  status: 'pending',    titleAr: 'ربط الحوكمة واللجان بسير العمل',                 titleEn: 'Governance and committees workflow linking' },
  { id: 'chk-10', phase: 'Configuration', sprint: '2',  status: 'pending',    titleAr: 'ضبط SLA / نقطة الاتصال / الموردين',              titleEn: 'SLA / Point of Contact / Vendor configuration' },
  // Data Readiness
  { id: 'chk-11', phase: 'Data',          sprint: '3',  status: 'pending',    titleAr: 'رسم خارطة التوافق الاستراتيجي',                  titleEn: 'Strategic alignment mapping' },
  { id: 'chk-12', phase: 'Data',          sprint: '3',  status: 'pending',    titleAr: 'تحضير بيانات المشاريع الفعلية للاستيراد',         titleEn: 'Real data import preparation' },
  { id: 'chk-13', phase: 'Data',          sprint: '3',  status: 'pending',    titleAr: 'استيراد مشاريع الجهة الفعلية',                    titleEn: 'Import client operational portfolio projects' },
  // Go-Live
  { id: 'chk-14', phase: 'Go-Live',       sprint: '4',  status: 'pending',    titleAr: 'إعداد لوحة متابعة تنفيذية مخصصة',                titleEn: 'Custom executive dashboard and reporting' },
  { id: 'chk-15', phase: 'Go-Live',       sprint: '4',  status: 'pending',    titleAr: 'مراجعة النشر في الإنتاج',                        titleEn: 'Production deployment verification review' },
  { id: 'chk-16', phase: 'Go-Live',       sprint: '4',  status: 'pending',    titleAr: 'مراجعة قبول المستخدم (UAT)',                     titleEn: 'User acceptance review (UAT)' },
  { id: 'chk-17', phase: 'Go-Live',       sprint: '4',  status: 'pending',    titleAr: 'التسليم والتدريب',                                titleEn: 'Handover and training' },
];

// ─── Engagement Project Template ──────────────────────────────────────────────

export const CITC_IAU_ENGAGEMENT_TEMPLATE = {
  nameAr: 'تطبيق منصة إدارة المشاريع والتحول الاستراتيجي لمركز الاتصالات وتقنية المعلومات',
  nameEn: 'Implementation of PMO Strategy Execution Platform for CITC - IAU',
  descriptionAr: 'مشروع تنفيذ وتخصيص منصة PMO لتنفيذ الاستراتيجية لمركز الاتصالات وتقنية المعلومات بجامعة الإمام عبدالرحمن بن فيصل. يشمل إعداد الهيكل التنظيمي، سجل المشاريع، الحوكمة، واستيراد البيانات الفعلية.',
  descriptionEn: 'Implementation and customization of the PMO Strategy Execution Platform for the Communication and Information Technology Center at Imam Abdulrahman Bin Faisal University. Includes org structure setup, project registry, governance, and real data import.',
  projectContext:       'client_engagement'  as const,
  engagementType:       'implementation'     as const,
  dataReadinessStatus:  'not_started'        as const,
  productionStatus:     'deployed_pending_review' as const,
  sourceDataStatus:     'not_available'      as const,
  implementationPhase:  'Foundation',
  implementationSprint: 'Sprint 1C',
  deliveryType:         'hybrid'             as const,
};

// ─── Check if engagement project already exists ───────────────────────────────

export async function findExistingEngagementProject(orgId: string): Promise<string | null> {
  try {
    const snap = await getDocs(
      query(
        collection(db, COLLECTIONS.projects(orgId)),
        where('projectContext', '==', 'client_engagement'),
        where('isDeleted', '==', false),
      )
    );
    if (snap.empty) return null;
    return snap.docs[0].id;
  } catch {
    return null;
  }
}

// ─── Create the CITC-IAU engagement project ───────────────────────────────────

export async function createClientEngagementProject(
  orgId: string,
  userId: string,
  opts?: {
    clientId?: string;
    organizationEntityId?: string;
    customNameAr?: string;
    customNameEn?: string;
  }
): Promise<string> {
  const t = CITC_IAU_ENGAGEMENT_TEMPLATE;

  const projectId = await createProject(orgId, userId, {
    name:        { ar: opts?.customNameAr ?? t.nameAr, en: opts?.customNameEn ?? t.nameEn },
    description: { ar: t.descriptionAr, en: t.descriptionEn },
    clientId:    opts?.clientId ?? '',
    linkedGoalIds: [],
    status:      'active',
    priority:    'high',
    ragStatus:   'green',
    deliveryType:        t.deliveryType,
    projectContext:      t.projectContext,
    engagementType:      t.engagementType,
    dataReadinessStatus: t.dataReadinessStatus,
    productionStatus:    t.productionStatus,
    sourceDataStatus:    t.sourceDataStatus,
    implementationPhase: t.implementationPhase,
    implementationSprint: t.implementationSprint,
    organizationEntityId: opts?.organizationEntityId ?? '',
  });

  return projectId;
}
