'use client';

/**
 * Inline "+ إضافة جديد" panels. UI v2.
 *
 * When a required select depends on records that may not exist yet (a goal's
 * owner, a project's sponsor or linked goals, a deliverable's project …),
 * these panels create the missing record without leaving the page: they open
 * above the form, write through the existing services, and hand the new
 * record back so the caller can select it. The rest of the form is untouched.
 *
 * The panels render through a portal (nq Modal) and stop submit/keyboard
 * events, so they can be opened from inside another <form> safely.
 */

import { useEffect, useRef, useState } from 'react';
import { Plus, Check, AlertTriangle, Star } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  createClient, getClients, createStakeholder, getStakeholders,
} from '@/lib/services/clientService';
import { createGoal, getGoals } from '@/lib/services/goalService';
import { createProject } from '@/lib/services/projectService';
import {
  validateClient, validateStakeholder, blankStakeholder,
  validateGoal, blankGoalForm, validateProjectCore,
  type GoalFormState,
} from '@/lib/validation/forms';
import type {
  Client, ClientGoal, Stakeholder, StakeholderType, StakeholderAuthorityLevel,
  ClientType, ClientSector, GoalPriority,
} from '@/lib/types';
import { Modal, Field, FormGrid, Input, Select, Alert, Button, cn } from '@/components/nq';

// ─── The "+ add new" option for native selects ───────────────────────────────

/** Value of the "+ إضافة جديد" option; intercept it in onChange */
export const ADD_NEW = '__add_new__';

export function AddNewOption({ isAr, label }: { isAr: boolean; label?: string }) {
  return (
    <option value={ADD_NEW} className="font-semibold text-brand">
      + {label ?? (isAr ? 'إضافة جديد…' : 'Add new…')}
    </option>
  );
}

/** Small text button used next to chips / empty states */
export function AddNewButton({ isAr, label, onClick, style }: {
  isAr: boolean; label?: string; onClick: () => void; style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={style}
      className="group inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border border-dashed border-brand/50 bg-brand-soft/60 text-brand text-[12px] font-medium hover:bg-brand-soft hover:border-brand transition-colors dark:text-brand-strong"
    >
      <Plus className="size-3.5 transition-transform duration-300 group-hover:rotate-90" />
      {label ?? (isAr ? 'إضافة جديد' : 'Add new')}
    </button>
  );
}

// ─── Modal shell ─────────────────────────────────────────────────────────────

export function QuickCreateModal({ title, subtitle, onClose, onSubmit, saving, error, children, submitLabel }: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit: () => void;
  saving: boolean;
  error: string;
  children: React.ReactNode;
  submitLabel?: string;
}) {
  const { locale } = useAuth();
  const isAr = locale === 'ar';
  const boxRef = useRef<HTMLDivElement>(null);

  // Focus the first field (after the dialog's own focus handling has run)
  useEffect(() => {
    const t = window.setTimeout(() => {
      const first = boxRef.current?.querySelector<HTMLElement>('input, select, textarea');
      first?.focus();
    }, 40);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <Modal open onOpenChange={v => { if (!v) onClose(); }} title={title} subtitle={subtitle} size="md">
      <div
        ref={boxRef}
        dir={isAr ? 'rtl' : 'ltr'}
        onKeyDown={e => {
          // Keep keys away from the page/form underneath; Tab stays with the dialog's focus trap
          if (e.key !== 'Tab') e.stopPropagation();
        }}
        onClick={e => e.stopPropagation()}
      >
        <form
          noValidate
          onSubmit={e => { e.preventDefault(); e.stopPropagation(); if (!saving) onSubmit(); }}
        >
          <div className="grid gap-4">{children}</div>
          {error && (
            <Alert tone="bad" icon={<AlertTriangle className="size-4" />} className="mt-4">{error}</Alert>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-4 mt-5 border-t border-line">
            <Button type="submit" loading={saving} icon={<Check className="size-4" />}>
              {saving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (submitLabel ?? (isAr ? 'إضافة واختيار' : 'Add & select'))}
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

// ─── Client ──────────────────────────────────────────────────────────────────

const CLIENT_TYPE_OPTS: { value: ClientType; ar: string; en: string }[] = [
  { value: 'government', ar: 'حكومي',           en: 'Government' },
  { value: 'semi_gov',   ar: 'شبه حكومي',       en: 'Semi-Government' },
  { value: 'private',    ar: 'خاص',             en: 'Private' },
  { value: 'internal',   ar: 'داخلي',           en: 'Internal' },
  { value: 'ngo',        ar: 'منظمة غير ربحية', en: 'NGO' },
  { value: 'other',      ar: 'أخرى',            en: 'Other' },
];

const CLIENT_SECTOR_OPTS: { value: ClientSector; ar: string; en: string }[] = [
  { value: 'government',      ar: 'حكومي',          en: 'Government' },
  { value: 'semi_government', ar: 'شبه حكومي',      en: 'Semi-Gov' },
  { value: 'healthcare',      ar: 'الرعاية الصحية', en: 'Healthcare' },
  { value: 'education',       ar: 'التعليم',         en: 'Education' },
  { value: 'private',         ar: 'خاص',            en: 'Private' },
  { value: 'technology',      ar: 'التقنية',         en: 'Technology' },
  { value: 'finance',         ar: 'المالية',         en: 'Finance' },
  { value: 'other',           ar: 'أخرى',            en: 'Other' },
];

export function QuickClientModal({ onCreated, onClose }: {
  /** id of the new client and the refreshed client list */
  onCreated: (id: string, clients: Client[]) => void;
  onClose: () => void;
}) {
  const { user, profile, locale } = useAuth();
  const isAr = locale === 'ar';
  const [form, setForm] = useState({ nameAr: '', nameEn: '', type: 'government' as ClientType, sector: 'other' as ClientSector });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    const name = { ar: form.nameAr.trim(), en: form.nameEn.trim() };
    const err = validateClient({ name }, isAr);
    if (err) { setError(err); return; }
    if (!profile?.orgId || !user) return;
    setSaving(true); setError('');
    try {
      const id = await createClient(profile.orgId, user.uid, {
        name: { ar: name.ar || name.en, en: name.en || name.ar },
        type: form.type, sector: form.sector, status: 'active',
      });
      const clients = await getClients(profile.orgId);
      onCreated(id, clients);
    } catch {
      setError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى' : 'Save failed, please retry');
    } finally { setSaving(false); }
  }

  return (
    <QuickCreateModal
      title={isAr ? 'عميل جديد' : 'New client'}
      subtitle={isAr ? 'الحقول الأساسية فقط، ويمكنك إكمال ملف العميل لاحقًا' : 'Just the essentials. Complete the client profile later.'}
      onClose={onClose} onSubmit={submit} saving={saving} error={error}
    >
      <FormGrid>
        <Field label={isAr ? 'الاسم بالعربية' : 'Arabic name'} required>
          <Input dir="rtl" value={form.nameAr} onChange={e => setForm({ ...form, nameAr: e.target.value })} />
        </Field>
        <Field label={isAr ? 'الاسم بالإنجليزية' : 'English name'}>
          <Input dir="ltr" value={form.nameEn} onChange={e => setForm({ ...form, nameEn: e.target.value })} />
        </Field>
      </FormGrid>
      <FormGrid>
        <Field label={isAr ? 'النوع' : 'Type'}>
          <Select value={form.type} onChange={e => setForm({ ...form, type: e.target.value as ClientType })}>
            {CLIENT_TYPE_OPTS.map(t => <option key={t.value} value={t.value}>{isAr ? t.ar : t.en}</option>)}
          </Select>
        </Field>
        <Field label={isAr ? 'القطاع' : 'Sector'}>
          <Select value={form.sector} onChange={e => setForm({ ...form, sector: e.target.value as ClientSector })}>
            {CLIENT_SECTOR_OPTS.map(s => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
          </Select>
        </Field>
      </FormGrid>
    </QuickCreateModal>
  );
}

// ─── Stakeholder ─────────────────────────────────────────────────────────────

const SH_TYPE_OPTS: { value: StakeholderType; ar: string; en: string }[] = [
  { value: 'decision_maker',    ar: 'صاحب قرار', en: 'Decision Maker' },
  { value: 'sponsor',           ar: 'راعٍ',       en: 'Sponsor' },
  { value: 'technical_contact', ar: 'جهة تقنية', en: 'Technical Contact' },
  { value: 'reviewer',          ar: 'مراجع',      en: 'Reviewer' },
  { value: 'other',             ar: 'أخرى',       en: 'Other' },
];

export function QuickStakeholderModal({ clientId, clientName, initialType = 'other', title, onCreated, onClose }: {
  clientId: string;
  clientName?: string;
  initialType?: StakeholderType;
  title?: string;
  /** id of the new stakeholder and the refreshed list for this client */
  onCreated: (id: string, stakeholders: Stakeholder[]) => void;
  onClose: () => void;
}) {
  const { profile, locale } = useAuth();
  const isAr = locale === 'ar';
  const [form, setForm] = useState(() => ({
    ...blankStakeholder(),
    stakeholderType: initialType,
    isDecisionMaker: initialType === 'decision_maker',
    authorityLevel:  (initialType === 'decision_maker' || initialType === 'sponsor' ? 'high' : 'medium') as StakeholderAuthorityLevel,
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    const err = validateStakeholder(form, isAr);
    if (err) { setError(err); return; }
    if (!profile?.orgId) return;
    setSaving(true); setError('');
    try {
      const id = await createStakeholder(profile.orgId, clientId, {
        ...form, name: form.name.trim(), role: form.role.trim(), email: form.email.trim(),
      });
      const list = await getStakeholders(profile.orgId, clientId);
      onCreated(id, list);
    } catch {
      setError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى' : 'Save failed, please retry');
    } finally { setSaving(false); }
  }

  return (
    <QuickCreateModal
      title={title ?? (isAr ? 'صاحب مصلحة جديد' : 'New stakeholder')}
      subtitle={clientName
        ? (isAr ? `يُضاف إلى ملف العميل: ${clientName}` : `Added to client: ${clientName}`)
        : undefined}
      onClose={onClose} onSubmit={submit} saving={saving} error={error}
    >
      <FormGrid>
        <Field label={isAr ? 'الاسم' : 'Name'} required>
          <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label={isAr ? 'المسمى الوظيفي' : 'Role / title'} required>
          <Input value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} />
        </Field>
      </FormGrid>
      <FormGrid>
        <Field label={isAr ? 'البريد الإلكتروني' : 'Email'} required>
          <Input type="email" dir="ltr" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label={isAr ? 'نوع المشاركة' : 'Stakeholder type'} required>
          <Select value={form.stakeholderType}
            onChange={e => {
              const t = e.target.value as StakeholderType;
              setForm(f => ({ ...f, stakeholderType: t, isDecisionMaker: t === 'decision_maker' ? true : f.isDecisionMaker }));
            }}>
            {SH_TYPE_OPTS.map(t => <option key={t.value} value={t.value}>{isAr ? t.ar : t.en}</option>)}
          </Select>
        </Field>
      </FormGrid>
      <label className={cn(
        'flex items-center gap-2.5 rounded-2xl border px-4 py-3 cursor-pointer select-none text-[13px] transition-colors',
        form.isDecisionMaker ? 'border-brand/40 bg-brand-soft/60 text-ink' : 'border-line bg-surface-2 text-ink-2 hover:border-line-strong',
      )}>
        <input type="checkbox" className="size-4 accent-brand" checked={form.isDecisionMaker}
          onChange={e => setForm(f => ({
            ...f, isDecisionMaker: e.target.checked,
            authorityLevel: e.target.checked && f.authorityLevel === 'low' ? 'high' : f.authorityLevel,
          }))} />
        <Star className={cn('size-4', form.isDecisionMaker ? 'text-warn fill-current' : 'text-ink-3')} />
        {isAr ? 'صاحب قرار' : 'Decision maker'}
      </label>
    </QuickCreateModal>
  );
}

// ─── Goal ────────────────────────────────────────────────────────────────────

const GOAL_PRIORITY_OPTS: { value: GoalPriority; ar: string; en: string }[] = [
  { value: 'critical', ar: 'حرج',   en: 'Critical' },
  { value: 'high',     ar: 'عالٍ',  en: 'High' },
  { value: 'medium',   ar: 'متوسط', en: 'Medium' },
  { value: 'low',      ar: 'منخفض', en: 'Low' },
];

export function QuickGoalModal({ clientId, clientName, stakeholders, onStakeholdersChange, onCreated, onClose }: {
  clientId: string;
  clientName?: string;
  stakeholders: Stakeholder[];
  /** called when a stakeholder was added from inside this panel */
  onStakeholdersChange: (list: Stakeholder[]) => void;
  /** id of the new (active) goal and the refreshed goal list for this client */
  onCreated: (id: string, goals: ClientGoal[]) => void;
  onClose: () => void;
}) {
  const { user, profile, locale } = useAuth();
  const isAr = locale === 'ar';
  const [form, setForm] = useState<GoalFormState>(() => ({
    ...blankGoalForm(),
    ownerStakeholderId: stakeholders.find(s => s.isActive && s.isDecisionMaker)?.id ?? '',
  }));
  const [shList, setShList] = useState(stakeholders);
  const [addOwner, setAddOwner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    const err = validateGoal(form, shList, isAr);
    if (err) { setError(err); return; }
    if (!profile?.orgId || !user) return;
    setSaving(true); setError('');
    try {
      const tv = Number(form.targetValue);
      const cv = Number(form.currentValue);
      const id = await createGoal(profile.orgId, user.uid, {
        clientId,
        name:    { ar: form.nameAr || form.nameEn, en: form.nameEn || form.nameAr },
        kpiName: { ar: form.kpiNameAr || form.kpiNameEn, en: form.kpiNameEn || form.kpiNameAr },
        targetValue: tv, currentValue: cv, unit: form.unit,
        priority: form.priority,
        status:   'active',
        ownerStakeholderId: form.ownerStakeholderId,
      });
      const goals = await getGoals(profile.orgId, clientId);
      onCreated(id, goals);
    } catch {
      setError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى' : 'Save failed, please retry');
    } finally { setSaving(false); }
  }

  const active = shList.filter(s => s.isActive);

  return (
    <>
      <QuickCreateModal
        title={isAr ? 'هدف استراتيجي جديد' : 'New strategic goal'}
        subtitle={clientName
          ? (isAr ? `يُضاف هدفًا نشطًا للعميل: ${clientName}` : `Added as an active goal for: ${clientName}`)
          : undefined}
        onClose={onClose} onSubmit={submit} saving={saving} error={error}
      >
        <FormGrid>
          <Field label={isAr ? 'اسم الهدف (بالعربية)' : 'Goal name (Arabic)'} required>
            <Input dir="rtl" value={form.nameAr} onChange={e => setForm({ ...form, nameAr: e.target.value })}
              placeholder="مثال: رفع كفاءة الخدمات" />
          </Field>
          <Field label={isAr ? 'اسم الهدف (بالإنجليزية)' : 'Goal name (English)'}>
            <Input dir="ltr" value={form.nameEn} onChange={e => setForm({ ...form, nameEn: e.target.value })} />
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label={isAr ? 'مؤشر الأداء (KPI)' : 'KPI name'} required>
            <Input value={isAr ? form.kpiNameAr : form.kpiNameEn}
              onChange={e => setForm(isAr ? { ...form, kpiNameAr: e.target.value } : { ...form, kpiNameEn: e.target.value })}
              placeholder={isAr ? 'مثال: نسبة الخدمات المرقمنة' : 'e.g. Digitised services rate'} />
          </Field>
          <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
            <Field label={isAr ? 'القيمة المستهدفة' : 'Target'} required>
              <Input type="number" min={0.01} step="any" value={form.targetValue}
                onChange={e => setForm({ ...form, targetValue: e.target.value })} placeholder="100" />
            </Field>
            <Field label={isAr ? 'الوحدة' : 'Unit'}>
              <Input value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} />
            </Field>
          </div>
        </FormGrid>
        <FormGrid>
          <Field label={isAr ? 'المسؤول' : 'Goal owner'} required>
            <Select value={form.ownerStakeholderId}
              onChange={e => {
                if (e.target.value === ADD_NEW) { setAddOwner(true); return; }
                setForm({ ...form, ownerStakeholderId: e.target.value });
              }}>
              <option value="">{isAr ? '— اختر من أصحاب المصلحة —' : '— Select from stakeholders —'}</option>
              {active.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}{s.isDecisionMaker ? (isAr ? ' (صاحب قرار)' : ' (decision maker)') : ''}
                </option>
              ))}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة صاحب مصلحة جديد…' : 'Add new stakeholder…'} />
            </Select>
          </Field>
          <Field label={isAr ? 'الأولوية' : 'Priority'}>
            <Select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value as GoalPriority })}>
              {GOAL_PRIORITY_OPTS.map(p => <option key={p.value} value={p.value}>{isAr ? p.ar : p.en}</option>)}
            </Select>
          </Field>
        </FormGrid>
      </QuickCreateModal>

      {addOwner && (
        <QuickStakeholderModal
          clientId={clientId} clientName={clientName} initialType="decision_maker"
          title={isAr ? 'مسؤول الهدف: صاحب مصلحة جديد' : 'Goal owner: new stakeholder'}
          onClose={() => setAddOwner(false)}
          onCreated={(id, list) => {
            setShList(list);
            onStakeholdersChange(list);
            setForm(f => ({ ...f, ownerStakeholderId: id }));
            setAddOwner(false);
          }}
        />
      )}
    </>
  );
}

// ─── Project (minimum fields) ────────────────────────────────────────────────

function nameOf(v: string | { ar: string; en: string } | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return (isAr ? v.ar : v.en) || v.ar || v.en || '';
}

export function QuickProjectModal({ initialClientId = '', clients, onClientsChange, onCreated, onClose }: {
  initialClientId?: string;
  clients: Client[];
  onClientsChange: (list: Client[]) => void;
  /** id and clientId of the new project */
  onCreated: (id: string, clientId: string) => void;
  onClose: () => void;
}) {
  const { user, profile, locale } = useAuth();
  const isAr = locale === 'ar';
  const [clientList, setClientList] = useState(clients);
  const [form, setForm] = useState({
    nameAr: '', nameEn: '', clientId: initialClientId,
    linkedGoalIds: [] as string[], startDate: '', endDate: '',
  });
  const [goals, setGoals] = useState<ClientGoal[]>([]);
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [modal, setModal] = useState<'client' | 'goal' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!form.clientId || !profile?.orgId) { setGoals([]); setStakeholders([]); return; }
    let live = true;
    Promise.all([getGoals(profile.orgId, form.clientId), getStakeholders(profile.orgId, form.clientId)])
      .then(([g, s]) => { if (live) { setGoals(g.filter(x => x.status === 'active')); setStakeholders(s); } })
      .catch(() => undefined);
    return () => { live = false; };
  }, [form.clientId, profile?.orgId]);

  async function submit() {
    const errs = validateProjectCore(form, goals, isAr);
    const first = Object.values(errs)[0];
    if (first) { setError(first); return; }
    if (!profile?.orgId || !user) return;
    setSaving(true); setError('');
    try {
      const client = clientList.find(c => c.id === form.clientId);
      const id = await createProject(profile.orgId, user.uid, {
        name: { ar: form.nameAr || form.nameEn, en: form.nameEn || form.nameAr },
        clientId: form.clientId,
        clientName: nameOf(client?.name, true),
        linkedGoalIds: form.linkedGoalIds,
        startDate: new Date(form.startDate),
        endDate:   new Date(form.endDate),
        status: 'planned', priority: 'medium', ragStatus: 'green',
        tags: [],
        source: 'manual',
        classification: 'client_engagement',
      });
      onCreated(id, form.clientId);
    } catch {
      setError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى' : 'Save failed, please retry');
    } finally { setSaving(false); }
  }

  const clientName = nameOf(clientList.find(c => c.id === form.clientId)?.name, isAr);

  return (
    <>
      <QuickCreateModal
        title={isAr ? 'مشروع جديد' : 'New project'}
        subtitle={isAr ? 'الحقول الأساسية فقط، وتُستكمل بقية التفاصيل من صفحة المشروع لاحقًا' : 'Essentials only. Fill in the rest from the project page.'}
        onClose={onClose} onSubmit={submit} saving={saving} error={error}
      >
        <FormGrid>
          <Field label={isAr ? 'اسم المشروع (بالعربية)' : 'Project name (Arabic)'} required>
            <Input dir="rtl" value={form.nameAr} onChange={e => setForm({ ...form, nameAr: e.target.value })} />
          </Field>
          <Field label={isAr ? 'اسم المشروع (بالإنجليزية)' : 'Project name (English)'}>
            <Input dir="ltr" value={form.nameEn} onChange={e => setForm({ ...form, nameEn: e.target.value })} />
          </Field>
        </FormGrid>
        <Field label={isAr ? 'العميل' : 'Client'} required>
          <Select value={form.clientId}
            onChange={e => {
              if (e.target.value === ADD_NEW) { setModal('client'); return; }
              setForm({ ...form, clientId: e.target.value, linkedGoalIds: [] });
            }}>
            <option value="">{isAr ? '— اختر عميلًا —' : '— Select a client —'}</option>
            {clientList.map(c => <option key={c.id} value={c.id}>{nameOf(c.name, isAr)}</option>)}
            <AddNewOption isAr={isAr} label={isAr ? 'إضافة عميل جديد…' : 'Add new client…'} />
          </Select>
        </Field>
        {form.clientId && (
          <Field label={isAr ? 'الأهداف المرتبطة' : 'Linked goals'} required>
            <div className="flex flex-wrap gap-2">
              {goals.map(g => {
                const sel = form.linkedGoalIds.includes(g.id);
                return (
                  <button key={g.id} type="button" aria-pressed={sel}
                    onClick={() => setForm(f => ({
                      ...f,
                      linkedGoalIds: sel ? f.linkedGoalIds.filter(x => x !== g.id) : [...f.linkedGoalIds, g.id],
                    }))}
                    className={cn(
                      'inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border text-[12px] transition-colors',
                      sel ? 'bg-night border-night text-white font-medium' : 'bg-surface border-line-strong text-ink-2 hover:border-brand/50',
                    )}>
                    {sel && <Check className="size-3.5" />}
                    {nameOf(g.name, isAr)}
                  </button>
                );
              })}
              <AddNewButton isAr={isAr} label={isAr ? 'هدف جديد' : 'New goal'} onClick={() => setModal('goal')} />
            </div>
          </Field>
        )}
        <FormGrid>
          <Field label={isAr ? 'تاريخ البدء' : 'Start date'} required>
            <Input type="date" value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label={isAr ? 'تاريخ الانتهاء' : 'End date'} required>
            <Input type="date" min={form.startDate || undefined} value={form.endDate}
              onChange={e => setForm({ ...form, endDate: e.target.value })} />
          </Field>
        </FormGrid>
      </QuickCreateModal>

      {modal === 'client' && (
        <QuickClientModal
          onClose={() => setModal(null)}
          onCreated={(id, list) => {
            setClientList(list); onClientsChange(list);
            setForm(f => ({ ...f, clientId: id, linkedGoalIds: [] }));
            setModal(null);
          }}
        />
      )}
      {modal === 'goal' && form.clientId && (
        <QuickGoalModal
          clientId={form.clientId} clientName={clientName}
          stakeholders={stakeholders} onStakeholdersChange={setStakeholders}
          onClose={() => setModal(null)}
          onCreated={(id, list) => {
            setGoals(list.filter(g => g.status === 'active'));
            setForm(f => ({ ...f, linkedGoalIds: [...f.linkedGoalIds, id] }));
            setModal(null);
          }}
        />
      )}
    </>
  );
}
