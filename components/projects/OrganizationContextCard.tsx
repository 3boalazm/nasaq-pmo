'use client';

/**
 * OrganizationContextCard — Sprint 1D
 *
 * Real export names from organizationService.ts (Sprint 1B):
 *   listUniversityEntities · listVendors · listCommittees · listSLAs
 *
 * ServiceLevelAgreement uses `title` (not `name`) — handled by resolveSlaTitle().
 */

import { useState, useEffect, useCallback } from 'react';
import type {
  Project, UniversityEntity, Committee,
  Vendor, ServiceLevelAgreement,
} from '@/lib/types';
import {
  listUniversityEntities,
  listCommittees,
  listVendors,
  listSLAs,
} from '@/lib/services/organizationService';
import { updateProjectOrganizationContext } from '@/lib/services/projectService';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';

// ─── Delivery type options ────────────────────────────────────────────────────
const DELIVERY_TYPES = [
  { value: 'internal', labelAr: 'داخلي',  labelEn: 'Internal' },
  { value: 'external', labelAr: 'خارجي',  labelEn: 'External' },
  { value: 'hybrid',   labelAr: 'مشترك',  labelEn: 'Hybrid'   },
] as const;

type DeliveryTypeValue = 'internal' | 'external' | 'hybrid';

// ─── LocalizedText resolver ───────────────────────────────────────────────────
type LT = { ar?: string; en?: string } | string | undefined;

function fromLT(v: LT, lang: 'ar' | 'en', fallback = ''): string {
  if (!v) return fallback;
  if (typeof v === 'string') return v || fallback;
  return lang === 'ar' ? (v.ar || v.en || fallback) : (v.en || v.ar || fallback);
}

// ─── Name / title resolvers ───────────────────────────────────────────────────
// Entities, Committees, Vendors → use `name`
// SLAs                          → use `title`

function resolveEntityName(list: UniversityEntity[], id: string, lang: 'ar' | 'en'): string | null {
  if (!id) return null;
  const item = list.find(x => x.id === id);
  return item ? fromLT(item.name as LT, lang, id) || null : null;
}

function resolveCommitteeName(list: Committee[], id: string, lang: 'ar' | 'en'): string | null {
  if (!id) return null;
  const item = list.find(x => x.id === id);
  return item ? fromLT(item.name as LT, lang, id) || null : null;
}

function resolveVendorName(list: Vendor[], id: string, lang: 'ar' | 'en'): string | null {
  if (!id) return null;
  const item = list.find(x => x.id === id);
  return item ? fromLT(item.name as LT, lang, id) || null : null;
}

function resolveSlaTitle(list: ServiceLevelAgreement[], id: string, lang: 'ar' | 'en'): string | null {
  if (!id) return null;
  const item = list.find(x => x.id === id);
  return item ? fromLT(item.title as LT, lang, id) || null : null;
}

function resolveDeliveryLabel(val: string, lang: 'ar' | 'en'): string | null {
  const d = DELIVERY_TYPES.find(x => x.value === val);
  return d ? (lang === 'ar' ? d.labelAr : d.labelEn) : null;
}

// ─── Select option builders ───────────────────────────────────────────────────
function entityOpts(list: UniversityEntity[], lang: 'ar' | 'en') {
  return list.map(e => ({ value: e.id, label: fromLT(e.name as LT, lang, e.id) }));
}
function committeeOpts(list: Committee[], lang: 'ar' | 'en') {
  return list.map(c => ({ value: c.id, label: fromLT(c.name as LT, lang, c.id) }));
}
function vendorOpts(list: Vendor[], lang: 'ar' | 'en') {
  return list.map(v => ({ value: v.id, label: fromLT(v.name as LT, lang, v.id) }));
}
function slaOpts(list: ServiceLevelAgreement[], lang: 'ar' | 'en') {
  return list.map(s => ({ value: s.id, label: fromLT(s.title as LT, lang, s.id) }));
}

// ─── Form state ───────────────────────────────────────────────────────────────
interface OrgContextForm {
  organizationEntityId:  string;
  requestingEntityId:    string;
  owningDepartmentId:    string;
  executingDepartmentId: string;
  deliveryType:          DeliveryTypeValue | '';
  vendorId:              string;
  slaId:                 string;
  steeringCommitteeId:   string;
  governanceCommitteeId: string;
  projectOwnerId:        string;
  pointOfContactId:      string;
}

function buildForm(p: Project): OrgContextForm {
  return {
    organizationEntityId:  p.organizationEntityId  ?? '',
    requestingEntityId:    p.requestingEntityId    ?? '',
    owningDepartmentId:    p.owningDepartmentId    ?? '',
    executingDepartmentId: p.executingDepartmentId ?? '',
    deliveryType:          (p.deliveryType as unknown as DeliveryTypeValue) ?? '',
    vendorId:              p.vendorId              ?? '',
    slaId:                 p.slaId                 ?? '',
    steeringCommitteeId:   p.steeringCommitteeId   ?? '',
    governanceCommitteeId: p.governanceCommitteeId ?? '',
    projectOwnerId:        p.projectOwnerId        ?? '',
    pointOfContactId:      p.pointOfContactId      ?? '',
  };
}

// ─── Props ────────────────────────────────────────────────────────────────────
interface Props {
  project:   Project;
  orgId:     string;
  userId:    string;
  lang?:     'ar' | 'en';
  onUpdate?: () => void;
}

// ─── Shared sub-components ────────────────────────────────────────────────────
function InfoRow({ labelAr, labelEn, value, isAr }: {
  labelAr: string; labelEn: string; value: string | null; isAr: boolean;
}) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '9px 0', borderBottom: '1px solid #f2f2f2',
    }}>
      <span style={{ color: '#6b7280', fontSize: 13, fontWeight: 500, flexShrink: 0, marginInlineEnd: 12 }}>
        {isAr ? labelAr : labelEn}
      </span>
      <span style={{
        color: value ? '#111827' : '#9ca3af', fontSize: 13,
        fontStyle: value ? 'normal' : 'italic', textAlign: 'end',
      }}>
        {value ?? (isAr ? 'غير محدد بعد' : 'Not set yet')}
      </span>
    </div>
  );
}

function SelectField({ label, value, onChange, options, isAr }: {
  label: string; value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  isAr: boolean;
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: 'block', fontSize: 12, color: '#6b7280', marginBottom: 4, fontWeight: 500 }}>
        {label}
      </label>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{
          width: '100%', padding: '8px 10px', border: '1px solid #d1d5db',
          borderRadius: 7, fontSize: 13, background: '#fff', color: '#111827', outline: 'none',
        }}
      >
        <option value="">{isAr ? '— اختر —' : '— Select —'}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function TextField({ label, value, onChange, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{ display: 'block', fontSize: 12, color: '#6b7280', marginBottom: 4, fontWeight: 500 }}>
        {label}
      </label>
      <input
        type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        style={{
          width: '100%', padding: '8px 10px', border: '1px solid #d1d5db',
          borderRadius: 7, fontSize: 13, boxSizing: 'border-box', outline: 'none', color: '#111827',
        }}
      />
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function OrganizationContextCard({
  project, orgId, userId, lang = 'ar', onUpdate,
}: Props) {
  const isAr = lang === 'ar';

  const [entities,    setEntities]    = useState<UniversityEntity[]>([]);
  const [committees,  setCommittees]  = useState<Committee[]>([]);
  const [vendors,     setVendors]     = useState<Vendor[]>([]);
  const [slas,        setSlas]        = useState<ServiceLevelAgreement[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError,   setDataError]   = useState<string | null>(null);
  const [noOrgData,   setNoOrgData]   = useState(false);

  const [editing,   setEditing]   = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form,      setForm]      = useState<OrgContextForm>(() => buildForm(project));

  useEffect(() => { setForm(buildForm(project)); }, [project]);

  // Draft of unsaved edits to this project's organization context
  const draft = useFormDraft<OrgContextForm>({
    formKey: `project:${project.id}:org-context`, value: form, onRestore: setForm,
    open: editing, onFound: () => setEditing(true),
  });

  const loadData = useCallback(async () => {
    setDataLoading(true);
    setDataError(null);
    try {
      const [ents, comms, vends, slaList] = await Promise.all([
        listUniversityEntities(orgId),
        listCommittees(orgId),
        listVendors(orgId),
        listSLAs(orgId),
      ]);
      setEntities(ents);
      setCommittees(comms);
      setVendors(vends);
      setSlas(slaList);
      setNoOrgData(ents.length === 0 && comms.length === 0 && vends.length === 0 && slaList.length === 0);
    } catch {
      setDataError(isAr ? 'فشل تحميل البيانات التنظيمية' : 'Failed to load organization data');
    } finally {
      setDataLoading(false);
    }
  }, [orgId, isAr]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await updateProjectOrganizationContext(orgId, project.id, userId, {
        organizationEntityId:  form.organizationEntityId  || undefined,
        requestingEntityId:    form.requestingEntityId    || undefined,
        owningDepartmentId:    form.owningDepartmentId    || undefined,
        executingDepartmentId: form.executingDepartmentId || undefined,
        deliveryType:          form.deliveryType          || undefined,
        vendorId:              form.vendorId              || undefined,
        slaId:                 form.slaId                 || undefined,
        steeringCommitteeId:   form.steeringCommitteeId   || undefined,
        governanceCommitteeId: form.governanceCommitteeId || undefined,
        projectOwnerId:        form.projectOwnerId        || undefined,
        pointOfContactId:      form.pointOfContactId      || undefined,
      });
      void draft.clear();
      setEditing(false);
      onUpdate?.();
    } catch {
      setSaveError(isAr ? 'فشل الحفظ، حاول مرة أخرى' : 'Save failed, please try again');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setForm(buildForm(project));
    setEditing(false);
    setSaveError(null);
  };

  const set = <K extends keyof OrgContextForm>(key: K, val: OrgContextForm[K]) =>
    setForm(f => ({ ...f, [key]: val }));

  return (
    <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 24, marginTop: 20 }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: '#111827' }}>
            {isAr ? '🏛️ السياق التنظيمي للمشروع' : '🏛️ Project Organization Context'}
          </h3>
          <p style={{ margin: '3px 0 0', fontSize: 12, color: '#9ca3af' }}>
            {isAr ? 'ربط المشروع بالهيكل التنظيمي والموارد' : 'Link project to organizational structure & resources'}
          </p>
        </div>
        {!editing && !dataLoading && (
          <button onClick={() => setEditing(true)} style={{
            padding: '6px 14px', background: '#f9fafb', border: '1px solid #e5e7eb',
            borderRadius: 7, fontSize: 12, cursor: 'pointer', color: '#374151', fontWeight: 500,
          }}>
            {isAr ? '✏️ تعديل' : '✏️ Edit'}
          </button>
        )}
      </div>

      {/* Client Engagement note */}
      {project.projectContext === 'client_engagement' && (
        <div style={{
          background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8,
          padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#92400e', lineHeight: 1.6,
        }}>
          {isAr
            ? 'هذا المشروع يمثل تنفيذ المنصة للجهة. يمكن ربطه بالجهة لاحقاً دون خلطه بمشاريع الجهة التشغيلية.'
            : "This project represents platform implementation for the client entity and can be linked later without mixing it with the client's operational portfolio projects."}
        </div>
      )}

      {/* Loading */}
      {dataLoading && (
        <div style={{ textAlign: 'center', padding: '24px 0', color: '#9ca3af', fontSize: 13 }}>
          {isAr ? '⏳ جارٍ تحميل البيانات التنظيمية…' : '⏳ Loading organization data…'}
        </div>
      )}

      {/* Error */}
      {!dataLoading && dataError && (
        <div style={{
          background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8,
          padding: '10px 14px', fontSize: 12, color: '#991b1b', marginBottom: 12,
        }}>
          ⚠️ {dataError}
        </div>
      )}

      {/* No org data */}
      {!dataLoading && !dataError && noOrgData && (
        <div style={{
          background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8,
          padding: '10px 14px', fontSize: 12, color: '#6b7280', marginBottom: 16, lineHeight: 1.6,
        }}>
          ℹ️{' '}
          {isAr
            ? 'لا توجد بيانات تنظيمية بعد. يمكنك إضافتها من مساحة PMO التقنية أو استيرادها لاحقاً.'
            : 'No organization data yet. You can add it from the ICT PMO Workspace or import it later.'}
        </div>
      )}

      {/* VIEW */}
      {!editing && !dataLoading && (
        <div>
          <InfoRow isAr={isAr} labelAr="الجهة التنظيمية المرتبطة" labelEn="Linked Organization Entity"
            value={resolveEntityName(entities,   project.organizationEntityId  ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="الجهة الطالبة"             labelEn="Requesting Entity"
            value={resolveEntityName(entities,   project.requestingEntityId    ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="الإدارة المالكة"            labelEn="Owning Department"
            value={resolveEntityName(entities,   project.owningDepartmentId    ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="الإدارة المنفِّذة"           labelEn="Executing Department"
            value={resolveEntityName(entities,   project.executingDepartmentId ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="نوع التسليم"                labelEn="Delivery Type"
            value={resolveDeliveryLabel((project.deliveryType as unknown as string) ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="المورد"                     labelEn="Vendor"
            value={resolveVendorName(vendors,    project.vendorId    ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="سياسة مستوى الخدمة (SLA)"  labelEn="SLA Policy"
            value={resolveSlaTitle(slas,         project.slaId       ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="لجنة التوجيه"               labelEn="Steering Committee"
            value={resolveCommitteeName(committees, project.steeringCommitteeId   ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="لجنة الحوكمة"              labelEn="Governance Committee"
            value={resolveCommitteeName(committees, project.governanceCommitteeId ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="مالك المشروع"              labelEn="Project Owner"
            value={project.projectOwnerId   || null} />
          <InfoRow isAr={isAr} labelAr="نقطة الاتصال"              labelEn="Point of Contact"
            value={project.pointOfContactId || null} />
        </div>
      )}

      {/* EDIT */}
      {editing && !dataLoading && (
        <div>
          <DraftNotice draft={draft} />
          <SelectField isAr={isAr}
            label={isAr ? 'الجهة التنظيمية المرتبطة' : 'Linked Organization Entity'}
            value={form.organizationEntityId}
            onChange={v => set('organizationEntityId', v)}
            options={entityOpts(entities, lang)} />
          <SelectField isAr={isAr}
            label={isAr ? 'الجهة الطالبة' : 'Requesting Entity'}
            value={form.requestingEntityId}
            onChange={v => set('requestingEntityId', v)}
            options={entityOpts(entities, lang)} />
          <SelectField isAr={isAr}
            label={isAr ? 'الإدارة المالكة' : 'Owning Department'}
            value={form.owningDepartmentId}
            onChange={v => set('owningDepartmentId', v)}
            options={entityOpts(entities, lang)} />
          <SelectField isAr={isAr}
            label={isAr ? 'الإدارة المنفِّذة' : 'Executing Department'}
            value={form.executingDepartmentId}
            onChange={v => set('executingDepartmentId', v)}
            options={entityOpts(entities, lang)} />
          <SelectField isAr={isAr}
            label={isAr ? 'نوع التسليم' : 'Delivery Type'}
            value={form.deliveryType}
            onChange={v => set('deliveryType', v as DeliveryTypeValue | '')}
            options={DELIVERY_TYPES.map(d => ({ value: d.value, label: isAr ? d.labelAr : d.labelEn }))} />
          <SelectField isAr={isAr}
            label={isAr ? 'المورد' : 'Vendor'}
            value={form.vendorId}
            onChange={v => set('vendorId', v)}
            options={vendorOpts(vendors, lang)} />
          <SelectField isAr={isAr}
            label={isAr ? 'سياسة مستوى الخدمة (SLA)' : 'SLA Policy'}
            value={form.slaId}
            onChange={v => set('slaId', v)}
            options={slaOpts(slas, lang)} />
          <SelectField isAr={isAr}
            label={isAr ? 'لجنة التوجيه' : 'Steering Committee'}
            value={form.steeringCommitteeId}
            onChange={v => set('steeringCommitteeId', v)}
            options={committeeOpts(committees, lang)} />
          <SelectField isAr={isAr}
            label={isAr ? 'لجنة الحوكمة' : 'Governance Committee'}
            value={form.governanceCommitteeId}
            onChange={v => set('governanceCommitteeId', v)}
            options={committeeOpts(committees, lang)} />
          <TextField
            label={isAr ? 'مالك المشروع (User ID)' : 'Project Owner (User ID)'}
            value={form.projectOwnerId}
            onChange={v => set('projectOwnerId', v)}
            placeholder={isAr ? 'أدخل معرف المستخدم' : 'Enter user ID'} />
          <TextField
            label={isAr ? 'نقطة الاتصال (User ID)' : 'Point of Contact (User ID)'}
            value={form.pointOfContactId}
            onChange={v => set('pointOfContactId', v)}
            placeholder={isAr ? 'أدخل معرف المستخدم' : 'Enter user ID'} />

          {saveError && (
            <div style={{
              background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 7,
              padding: '8px 12px', fontSize: 12, color: '#991b1b', marginBottom: 12,
            }}>
              ⚠️ {saveError}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <SaveDraftButton draft={draft} />
            <button onClick={handleCancel} disabled={saving} style={{
              padding: '8px 18px', background: '#f9fafb', border: '1px solid #e5e7eb',
              borderRadius: 7, fontSize: 13, cursor: 'pointer', color: '#374151', fontWeight: 500,
            }}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button onClick={handleSave} disabled={saving} style={{
              padding: '8px 20px', background: saving ? '#9ca3af' : '#1a1a2e',
              border: 'none', borderRadius: 7, fontSize: 13,
              cursor: saving ? 'not-allowed' : 'pointer', color: '#fff', fontWeight: 500,
            }}>
              {saving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? '💾 حفظ' : '💾 Save')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
