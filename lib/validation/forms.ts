/**
 * Shared form validation — one source for the full pages and the inline
 * "+ إضافة جديد" panels, so a record created inline passes exactly the same
 * checks as one created from its own page.
 */

import type { CreateStakeholderInput, CreateClientInput } from '@/lib/services/clientService';
import type { GoalPriority, GoalStatus, Stakeholder, RAGStatus, ClientGoal } from '@/lib/types';

// ─── Client ────────────────────────────────────────────────────────────────

export function validateClient(form: Pick<CreateClientInput, 'name'>, isAr: boolean): string {
  if (!form.name?.ar?.trim() && !form.name?.en?.trim())
    return isAr ? 'اسم العميل مطلوب (عربي أو إنجليزي)' : 'Client name is required (Arabic or English)';
  return '';
}

// ─── Stakeholder ───────────────────────────────────────────────────────────

export function validateStakeholder(form: CreateStakeholderInput, isAr: boolean): string {
  if (!form.name.trim())  return isAr ? 'الاسم مطلوب' : 'Name is required';
  if (!form.role.trim())  return isAr ? 'المسمى الوظيفي مطلوب' : 'Role is required';
  if (!form.email.trim()) return isAr ? 'البريد مطلوب' : 'Email is required';
  if (!form.stakeholderType) return isAr ? 'نوع المشاركة مطلوب' : 'Stakeholder type is required';
  if (form.isDecisionMaker && form.authorityLevel === 'low')
    return isAr ? 'صاحب القرار لا يمكن أن يكون مستوى صلاحيته منخفضاً' : 'Decision makers cannot have low authority level';
  return '';
}

export function blankStakeholder(): CreateStakeholderInput {
  return {
    name: '', role: '', email: '', phone: '',
    stakeholderType: 'other',
    authorityLevel:  'medium',
    communicationPreference: { channel: 'email', frequency: 'monthly' },
    isDecisionMaker: false,
  };
}

// ─── Goal ──────────────────────────────────────────────────────────────────

export interface GoalFormState {
  nameAr:    string;
  nameEn:    string;
  descAr:    string;
  descEn:    string;
  kpiNameAr: string;
  kpiNameEn: string;
  targetValue:  string;
  currentValue: string;
  unit:         string;
  priority:     GoalPriority;
  status:       GoalStatus;
  ownerStakeholderId: string;
}

export function blankGoalForm(): GoalFormState {
  return {
    nameAr: '', nameEn: '', descAr: '', descEn: '',
    kpiNameAr: '', kpiNameEn: '',
    targetValue: '', currentValue: '0', unit: '%',
    priority: 'high', status: 'active',
    ownerStakeholderId: '',
  };
}

export function validateGoal(f: GoalFormState, stakeholders: Stakeholder[], isAr: boolean): string {
  if (!f.nameAr.trim() && !f.nameEn.trim())
    return isAr ? 'اسم الهدف مطلوب' : 'Goal name is required';
  if (!f.kpiNameAr.trim() && !f.kpiNameEn.trim())
    return isAr ? 'اسم مؤشر الأداء مطلوب' : 'KPI name is required';
  const tv = Number(f.targetValue);
  if (isNaN(tv) || tv <= 0)
    return isAr ? 'القيمة المستهدفة يجب أن تكون رقماً أكبر من صفر' : 'Target value must be a number greater than 0';
  const cv = Number(f.currentValue);
  if (isNaN(cv) || cv < 0)
    return isAr ? 'القيمة الحالية يجب أن تكون صفراً أو أكبر' : 'Current value must be 0 or greater';
  if (!f.ownerStakeholderId)
    return isAr ? 'يجب اختيار المسؤول من قائمة أصحاب المصلحة' : 'Owner must be selected from stakeholders';
  const ownerExists = stakeholders.some(s => s.id === f.ownerStakeholderId && s.isActive);
  if (!ownerExists)
    return isAr ? 'المسؤول المختار غير موجود أو غير نشط' : 'Selected owner is not active';
  return '';
}

// ─── Project (the fields every project must have) ─────────────────────────

export interface ProjectCoreForm {
  nameAr: string;
  nameEn: string;
  clientId: string;
  linkedGoalIds: string[];
  startDate: string;
  endDate:   string;
  ragStatus?: RAGStatus;
  ragReason?: string;
}

export function validateProjectCore(
  form: ProjectCoreForm, clientGoals: Pick<ClientGoal, 'id'>[], isAr: boolean,
): Record<string, string> {
  const e: Record<string, string> = {};

  if (!form.nameAr.trim() && !form.nameEn.trim())
    e.name = isAr ? 'اسم المشروع مطلوب' : 'Project name is required';

  if (!form.clientId)
    e.clientId = isAr ? 'العميل مطلوب' : 'Client is required';

  if (form.linkedGoalIds.length === 0)
    e.goals = isAr ? 'يجب ربط هدف واحد على الأقل' : 'At least one goal must be linked';

  if (!form.startDate)
    e.startDate = isAr ? 'تاريخ البدء مطلوب' : 'Start date is required';

  if (!form.endDate)
    e.endDate = isAr ? 'تاريخ الانتهاء مطلوب' : 'End date is required';

  if (form.startDate && form.endDate && form.endDate < form.startDate)
    e.endDate = isAr
      ? 'تاريخ الانتهاء لا يمكن أن يكون قبل تاريخ البدء'
      : 'End date cannot be before start date';

  if (form.ragStatus === 'red' && !form.ragReason?.trim())
    e.ragReason = isAr ? 'سبب الحالة الحمراء مطلوب' : 'Reason is required when RAG is red';

  if (form.clientId && form.linkedGoalIds.length > 0) {
    const invalid = form.linkedGoalIds.filter(id => !clientGoals.find(g => g.id === id));
    if (invalid.length > 0)
      e.goals = isAr
        ? 'بعض الأهداف المختارة لا تنتمي للعميل المحدد'
        : 'Some selected goals do not belong to the selected client';
  }

  return e;
}
