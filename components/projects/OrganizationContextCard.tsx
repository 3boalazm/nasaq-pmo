'use client';

/**
 * OrganizationContextCard — UI v2 (logic from Sprint 1D)
 *
 * Real export names from organizationService.ts (Sprint 1B):
 *   listUniversityEntities · listVendors · listCommittees · listSLAs
 *
 * ServiceLevelAgreement uses `title` (not `name`) — handled by resolveSlaTitle().
 */

import { useState, useEffect, useCallback } from 'react';
import { Landmark, Pencil, Check, Info, TriangleAlert } from 'lucide-react';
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
import {
  Card, CardHead, Button, Alert, Field, FormGrid, Input, Select, FormActions, Skeleton,
} from '@/components/nq';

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
    <div className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]">
      <dt className="text-ink-3 shrink-0">{isAr ? labelAr : labelEn}</dt>
      <dd className={value ? 'text-ink font-medium text-end' : 'text-ink-3 italic text-end'}>
        {value ?? (isAr ? 'غير محدد بعد' : 'Not set yet')}
      </dd>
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
    <Field label={label}>
      <Select value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{isAr ? '— اختر —' : '— Select —'}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    </Field>
  );
}

function TextField({ label, value, onChange, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <Field label={label}>
      <Input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
    </Field>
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
      setDataError(isAr ? 'تعذّر تحميل البيانات التنظيمية' : 'Failed to load organization data');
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
      setSaveError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى' : 'Save failed, please try again');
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
    <Card>
      {/* Header */}
      <CardHead
        icon={<Landmark className="size-4" />}
        title={isAr ? 'السياق التنظيمي للمشروع' : 'Project organization context'}
        subtitle={isAr ? 'ربط المشروع بالهيكل التنظيمي والموارد' : 'Link the project to the organizational structure and resources'}
        action={!editing && !dataLoading ? (
          <Button variant="secondary" size="sm" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(true)}>
            {isAr ? 'تعديل' : 'Edit'}
          </Button>
        ) : undefined}
      />

      <div className="space-y-3">
        {/* Client Engagement note */}
        {project.projectContext === 'client_engagement' && (
          <Alert tone="warn" icon={<Info className="size-4" />}>
            {isAr
              ? 'يمثّل هذا المشروع تنفيذ المنصة للجهة، ويمكن ربطه بالجهة لاحقًا دون خلطه بمشاريعها التشغيلية.'
              : "This project represents platform implementation for the client entity and can be linked later without mixing it with the client's operational portfolio projects."}
          </Alert>
        )}

        {/* Loading */}
        {dataLoading && (
          <div className="space-y-2.5 py-2" aria-busy="true" aria-label={isAr ? 'جارٍ تحميل البيانات التنظيمية…' : 'Loading organization data…'}>
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-5" />)}
          </div>
        )}

        {/* Error */}
        {!dataLoading && dataError && (
          <Alert tone="bad" icon={<TriangleAlert className="size-4" />}>{dataError}</Alert>
        )}

        {/* No org data */}
        {!dataLoading && !dataError && noOrgData && (
          <Alert tone="info" icon={<Info className="size-4" />}>
            {isAr
              ? 'لا توجد بيانات تنظيمية بعد. يمكنك إضافتها من مساحة مكتب إدارة المشاريع التقنية أو استيرادها لاحقًا.'
              : 'No organization data yet. You can add it from the ICT PMO Workspace or import it later.'}
          </Alert>
        )}
      </div>

      {/* VIEW */}
      {!editing && !dataLoading && (
        <dl className="divide-y divide-line mt-1">
          <InfoRow isAr={isAr} labelAr="الجهة التنظيمية المرتبطة" labelEn="Linked organization entity"
            value={resolveEntityName(entities,   project.organizationEntityId  ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="الجهة الطالبة"             labelEn="Requesting entity"
            value={resolveEntityName(entities,   project.requestingEntityId    ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="الإدارة المالكة"            labelEn="Owning department"
            value={resolveEntityName(entities,   project.owningDepartmentId    ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="الإدارة المنفِّذة"           labelEn="Executing department"
            value={resolveEntityName(entities,   project.executingDepartmentId ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="نوع التسليم"                labelEn="Delivery type"
            value={resolveDeliveryLabel((project.deliveryType as unknown as string) ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="المورد"                     labelEn="Vendor"
            value={resolveVendorName(vendors,    project.vendorId    ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="اتفاقية مستوى الخدمة (SLA)" labelEn="SLA policy"
            value={resolveSlaTitle(slas,         project.slaId       ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="اللجنة التوجيهية"           labelEn="Steering committee"
            value={resolveCommitteeName(committees, project.steeringCommitteeId   ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="لجنة الحوكمة"              labelEn="Governance committee"
            value={resolveCommitteeName(committees, project.governanceCommitteeId ?? '', lang)} />
          <InfoRow isAr={isAr} labelAr="مالك المشروع"              labelEn="Project owner"
            value={project.projectOwnerId   || null} />
          <InfoRow isAr={isAr} labelAr="نقطة الاتصال"              labelEn="Point of contact"
            value={project.pointOfContactId || null} />
        </dl>
      )}

      {/* EDIT */}
      {editing && !dataLoading && (
        <div className="mt-2">
          <DraftNotice draft={draft} />
          <FormGrid>
            <SelectField isAr={isAr}
              label={isAr ? 'الجهة التنظيمية المرتبطة' : 'Linked organization entity'}
              value={form.organizationEntityId}
              onChange={v => set('organizationEntityId', v)}
              options={entityOpts(entities, lang)} />
            <SelectField isAr={isAr}
              label={isAr ? 'الجهة الطالبة' : 'Requesting entity'}
              value={form.requestingEntityId}
              onChange={v => set('requestingEntityId', v)}
              options={entityOpts(entities, lang)} />
            <SelectField isAr={isAr}
              label={isAr ? 'الإدارة المالكة' : 'Owning department'}
              value={form.owningDepartmentId}
              onChange={v => set('owningDepartmentId', v)}
              options={entityOpts(entities, lang)} />
            <SelectField isAr={isAr}
              label={isAr ? 'الإدارة المنفِّذة' : 'Executing department'}
              value={form.executingDepartmentId}
              onChange={v => set('executingDepartmentId', v)}
              options={entityOpts(entities, lang)} />
            <SelectField isAr={isAr}
              label={isAr ? 'نوع التسليم' : 'Delivery type'}
              value={form.deliveryType}
              onChange={v => set('deliveryType', v as DeliveryTypeValue | '')}
              options={DELIVERY_TYPES.map(d => ({ value: d.value, label: isAr ? d.labelAr : d.labelEn }))} />
            <SelectField isAr={isAr}
              label={isAr ? 'المورد' : 'Vendor'}
              value={form.vendorId}
              onChange={v => set('vendorId', v)}
              options={vendorOpts(vendors, lang)} />
            <SelectField isAr={isAr}
              label={isAr ? 'اتفاقية مستوى الخدمة (SLA)' : 'SLA policy'}
              value={form.slaId}
              onChange={v => set('slaId', v)}
              options={slaOpts(slas, lang)} />
            <SelectField isAr={isAr}
              label={isAr ? 'اللجنة التوجيهية' : 'Steering committee'}
              value={form.steeringCommitteeId}
              onChange={v => set('steeringCommitteeId', v)}
              options={committeeOpts(committees, lang)} />
            <SelectField isAr={isAr}
              label={isAr ? 'لجنة الحوكمة' : 'Governance committee'}
              value={form.governanceCommitteeId}
              onChange={v => set('governanceCommitteeId', v)}
              options={committeeOpts(committees, lang)} />
            <TextField
              label={isAr ? 'مالك المشروع (معرّف المستخدم)' : 'Project owner (user ID)'}
              value={form.projectOwnerId}
              onChange={v => set('projectOwnerId', v)}
              placeholder={isAr ? 'أدخل معرّف المستخدم' : 'Enter user ID'} />
            <TextField
              label={isAr ? 'نقطة الاتصال (معرّف المستخدم)' : 'Point of contact (user ID)'}
              value={form.pointOfContactId}
              onChange={v => set('pointOfContactId', v)}
              placeholder={isAr ? 'أدخل معرّف المستخدم' : 'Enter user ID'} />
          </FormGrid>

          {saveError && (
            <Alert tone="bad" icon={<TriangleAlert className="size-4" />} className="mt-4">{saveError}</Alert>
          )}

          <FormActions>
            <SaveDraftButton draft={draft} />
            <div className="flex-1" />
            <Button variant="secondary" onClick={handleCancel} disabled={saving}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button onClick={handleSave} loading={saving} icon={<Check className="size-4" />}>
              {saving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'حفظ' : 'Save')}
            </Button>
          </FormActions>
        </div>
      )}
    </Card>
  );
}
