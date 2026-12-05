/**
 * One place for status → label + tone, so every page shows the same words
 * and colors for the same state.
 */

import type { Tone } from './primitives';
import type { Lang } from './cn';

export interface StatusMeta { ar: string; en: string; tone: Tone }

const m = (ar: string, en: string, tone: Tone): StatusMeta => ({ ar, en, tone });

export const PROJECT_STATUS: Record<string, StatusMeta> = {
  planned:   m('مخطط', 'Planned', 'info'),
  planning:  m('تخطيط', 'Planning', 'info'),
  active:    m('نشط', 'Active', 'ok'),
  on_hold:   m('موقوف', 'On hold', 'warn'),
  delayed:   m('متأخر', 'Delayed', 'bad'),
  completed: m('مكتمل', 'Completed', 'brand'),
  cancelled: m('ملغي', 'Cancelled', 'neutral'),
};

export const RAG: Record<string, StatusMeta> = {
  green: m('على المسار', 'On track', 'ok'),
  amber: m('تحت المراقبة', 'At risk', 'warn'),
  red:   m('متعثر', 'Off track', 'bad'),
};

export const PRIORITY: Record<string, StatusMeta> = {
  critical: m('حرج', 'Critical', 'bad'),
  high:     m('عالي', 'High', 'warn'),
  medium:   m('متوسط', 'Medium', 'info'),
  low:      m('منخفض', 'Low', 'neutral'),
};

export const RISK_STATUS: Record<string, StatusMeta> = {
  open:      m('مفتوح', 'Open', 'bad'),
  mitigated: m('تمت المعالجة', 'Mitigated', 'warn'),
  accepted:  m('مقبول', 'Accepted', 'info'),
  closed:    m('مغلق', 'Closed', 'ok'),
};

export const RISK_TYPE: Record<string, StatusMeta> = {
  strategic:    m('استراتيجي', 'Strategic', 'violet'),
  operational:  m('تشغيلي', 'Operational', 'info'),
  financial:    m('مالي', 'Financial', 'warn'),
  technical:    m('تقني', 'Technical', 'brand'),
  legal:        m('قانوني', 'Legal', 'neutral'),
  reputational: m('سمعة', 'Reputational', 'bad'),
};

export const DELIVERABLE_STATUS: Record<string, StatusMeta> = {
  defined:             m('محدد', 'Defined', 'neutral'),
  in_progress:         m('جاري العمل', 'In progress', 'info'),
  ready_for_review:    m('جاهز للمراجعة', 'Ready for review', 'violet'),
  under_client_review: m('عند العميل', 'Client review', 'warn'),
  accepted:            m('مقبول', 'Accepted', 'ok'),
  rejected:            m('مرفوض', 'Rejected', 'bad'),
};
export const DELIVERABLE_FLOW = ['defined', 'in_progress', 'ready_for_review', 'under_client_review', 'accepted'] as const;

export const DECISION_STATUS: Record<string, StatusMeta> = {
  pending:   m('معلق', 'Pending', 'warn'),
  decided:   m('تم الحسم', 'Decided', 'ok'),
  deferred:  m('مؤجل', 'Deferred', 'info'),
  cancelled: m('ملغي', 'Cancelled', 'neutral'),
};

export const REQUEST_STATUS: Record<string, StatusMeta> = {
  draft:        m('مسودة', 'Draft', 'neutral'),
  submitted:    m('مقدّم', 'Submitted', 'info'),
  under_review: m('قيد المراجعة', 'Under review', 'violet'),
  approved:     m('معتمد', 'Approved', 'ok'),
  rejected:     m('مرفوض', 'Rejected', 'bad'),
  deferred:     m('مؤجل', 'Deferred', 'warn'),
  converted:    m('تحول لمشروع', 'Converted', 'brand'),
};
export const REQUEST_FLOW = ['draft', 'submitted', 'under_review', 'approved', 'converted'] as const;

export const REPORT_STATUS: Record<string, StatusMeta> = {
  draft:                m('مسودة', 'Draft', 'neutral'),
  pending_pmo_approval: m('بانتظار اعتماد PMO', 'Awaiting PMO', 'warn'),
  delivered:            m('تم التسليم', 'Delivered', 'info'),
  acknowledged:         m('تم الاستلام', 'Acknowledged', 'ok'),
};

export const CLIENT_STATUS: Record<string, StatusMeta> = {
  draft:    m('مسودة', 'Draft', 'neutral'),
  active:   m('نشط', 'Active', 'ok'),
  on_hold:  m('موقوف', 'On hold', 'warn'),
  archived: m('مؤرشف', 'Archived', 'neutral'),
};

export const GOAL_STATUS: Record<string, StatusMeta> = {
  draft:        m('مسودة', 'Draft', 'neutral'),
  active:       m('نشط', 'Active', 'ok'),
  under_review: m('قيد المراجعة', 'Under review', 'violet'),
  review:       m('قيد المراجعة', 'Under review', 'violet'),
  achieved:     m('متحقق', 'Achieved', 'brand'),
  cancelled:    m('ملغي', 'Cancelled', 'neutral'),
};

export const BENEFIT_STATUS: Record<string, StatusMeta> = {
  planned:            m('مخطط', 'Planned', 'neutral'),
  tracking:           m('قيد المتابعة', 'Tracking', 'info'),
  in_progress:        m('قيد التحقق', 'In progress', 'info'),
  achieved:           m('متحقق', 'Achieved', 'ok'),
  realized:           m('متحقق', 'Realized', 'ok'),
  partially_realized: m('متحقق جزئيًا', 'Partly realized', 'warn'),
  not_achieved:       m('غير متحقق', 'Not achieved', 'bad'),
  not_realized:       m('غير متحقق', 'Not realized', 'bad'),
  cancelled:          m('ملغي', 'Cancelled', 'neutral'),
};

export const ACTION_STATUS: Record<string, StatusMeta> = {
  open:        m('مفتوح', 'Open', 'neutral'),
  in_progress: m('جاري', 'In progress', 'info'),
  done:        m('تم', 'Done', 'ok'),
  cancelled:   m('ملغي', 'Cancelled', 'neutral'),
};

export const OPTIMIZATION_RUN_STATUS: Record<string, StatusMeta> = {
  draft:             m('مسودة', 'Draft', 'neutral'),
  validating:        m('قيد الفحص والإرسال', 'Checking', 'info'),
  blocked:           m('تمنعه البيانات', 'Blocked', 'warn'),
  queued:            m('ينتظر البدء', 'Queued', 'info'),
  running:           m('قيد التشغيل', 'Running', 'info'),
  solved:            m('وصلت النتيجة', 'Solved', 'violet'),
  awaiting_approval: m('بانتظار القرار', 'Awaiting decision', 'warn'),
  approved:          m('معتمد ولم يُطبّق', 'Approved, not applied', 'violet'),
  applied:           m('مطبّق', 'Applied', 'ok'),
  infeasible:        m('لا توجد خطة', 'Infeasible', 'bad'),
  failed:            m('لم يكتمل', 'Failed', 'bad'),
  cancelled:         m('ملغي', 'Cancelled', 'neutral'),
  rejected:          m('مرفوض', 'Rejected', 'neutral'),
  expired:           m('منتهي الصلاحية', 'Expired', 'neutral'),
};

/** The solver's own status. FEASIBLE is never worded or colored as OPTIMAL. */
export const SOLVER_STATUS: Record<string, StatusMeta> = {
  OPTIMAL:       m('أمثل لهذا النموذج', 'Optimal for this model', 'ok'),
  FEASIBLE:      m('صالح غير مُثبَت أمثليته', 'Feasible, not proven optimal', 'warn'),
  INFEASIBLE:    m('لا خطة ممكنة', 'Infeasible', 'bad'),
  UNKNOWN:       m('لم يُحسم', 'Unsettled', 'neutral'),
  MODEL_INVALID: m('نموذج غير صالح', 'Invalid model', 'bad'),
};

export const BCG: Record<string, StatusMeta> = {
  star:          m('نجم', 'Star', 'accent'),
  cash_cow:      m('بقرة حلوب', 'Cash cow', 'ok'),
  question_mark: m('علامة استفهام', 'Question mark', 'violet'),
  dog:           m('منخفض العائد', 'Dog', 'neutral'),
};

export const ROLE: Record<string, { ar: string; en: string }> = {
  platform_admin:     { ar: 'مدير المنصة', en: 'Platform admin' },
  org_admin:          { ar: 'مدير النظام', en: 'Org admin' },
  pmo_director:       { ar: 'مدير PMO', en: 'PMO director' },
  consultant:         { ar: 'مستشار', en: 'Consultant' },
  project_manager:    { ar: 'مدير مشروع', en: 'Project manager' },
  team_member:        { ar: 'عضو فريق', en: 'Team member' },
  project_sponsor:    { ar: 'راعي المشروع', en: 'Project sponsor' },
  client_executive:   { ar: 'مسؤول عند العميل', en: 'Client executive' },
  client_stakeholder: { ar: 'صاحب مصلحة عند العميل', en: 'Client stakeholder' },
};

export function label(map: Record<string, StatusMeta | { ar: string; en: string }>, key: string | undefined | null, lang: Lang): string {
  if (!key) return '—';
  const v = map[key];
  return v ? v[lang] : key;
}
export function tone(map: Record<string, StatusMeta>, key: string | undefined | null): Tone {
  return (key && map[key]?.tone) || 'neutral';
}
