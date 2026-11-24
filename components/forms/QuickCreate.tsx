'use client';

/**
 * Inline "+ إضافة جديد" panels.
 *
 * When a required select depends on records that may not exist yet (a goal's
 * owner, a project's sponsor or linked goals, a deliverable's project …),
 * these panels create the missing record without leaving the page: they open
 * above the form, write through the existing services, and hand the new
 * record back so the caller can select it. The rest of the form is untouched.
 *
 * The panels render through a portal and stop submit/keyboard events, so they
 * can be opened from inside another <form> safely.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

// ─── The "+ add new" option for native selects ───────────────────────────────

/** Value of the "+ إضافة جديد" option; intercept it in onChange */
export const ADD_NEW = '__add_new__';

export function AddNewOption({ isAr, label }: { isAr: boolean; label?: string }) {
  return (
    <option value={ADD_NEW} style={{ fontWeight: 700, color: '#1d4ed8' }}>
      ＋ {label ?? (isAr ? 'إضافة جديد…' : 'Add new…')}
    </option>
  );
}

/** Small text button used next to chips / empty states */
export function AddNewButton({ isAr, label, onClick, style }: {
  isAr: boolean; label?: string; onClick: () => void; style?: React.CSSProperties;
}) {
  return (
    <button type="button" onClick={onClick} style={{
      padding: '6px 14px', fontSize: 12, borderRadius: 20, cursor: 'pointer',
      border: '1.5px dashed #93c5fd', background: '#eff6ff', color: '#1d4ed8', fontWeight: 700,
      ...style,
    }}>
      ＋ {label ?? (isAr ? 'إضافة جديد' : 'Add new')}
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!mounted) return;
    const first = boxRef.current?.querySelector<HTMLElement>('input, select, textarea');
    first?.focus();
  }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
      onClick={e => e.stopPropagation()}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(15,31,61,0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
    >
      <div ref={boxRef} style={{
        width: '100%', maxWidth: 520, maxHeight: 'calc(100vh - 32px)', overflowY: 'auto',
        background: 'var(--color-bg-card, #fff)', borderRadius: 14, padding: 20,
        boxShadow: '0 20px 50px rgba(15,31,61,0.25)',
        border: '1.5px solid var(--color-gold, #c9983a)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--color-navy, #0f1f3d)' }}>{title}</h3>
            {subtitle && <p style={{ margin: '3px 0 0', fontSize: 11, color: '#64748b' }}>{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={isAr ? 'إغلاق' : 'Close'}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 18, lineHeight: 1 }}>
            ✕
          </button>
        </div>
        <form
          noValidate
          onSubmit={e => { e.preventDefault(); e.stopPropagation(); if (!saving) onSubmit(); }}
        >
          <div style={{ display: 'grid', gap: 12 }}>{children}</div>
          {error && (
            <div style={{ padding: '8px 12px', background: '#fef2f2', borderRadius: 6, fontSize: 12, color: '#dc2626', marginTop: 12 }}>
              ⚠️ {error}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button type="submit" disabled={saving} style={{ ...btnPri, opacity: saving ? 0.6 : 1 }}>
              {saving ? (isAr ? '⏳ جار الحفظ...' : '⏳ Saving...') : (submitLabel ?? (isAr ? '✓ إضافة واختيار' : '✓ Add & select'))}
            </button>
            <button type="button" onClick={onClose} style={btnSec}>{isAr ? 'إلغاء' : 'Cancel'}</button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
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
      setError(isAr ? 'فشل الحفظ، حاول مرة أخرى' : 'Save failed, please retry');
    } finally { setSaving(false); }
  }

  return (
    <QuickCreateModal
      title={isAr ? 'عميل جديد' : 'New client'}
      subtitle={isAr ? 'الحقول الأساسية فقط — يمكنك إكمال ملف العميل لاحقاً' : 'Just the essentials — complete the client profile later'}
      onClose={onClose} onSubmit={submit} saving={saving} error={error}
    >
      <div style={grid2}>
        <QF label={isAr ? 'الاسم بالعربية' : 'Arabic name'} required>
          <input style={iSt} dir="rtl" value={form.nameAr} onChange={e => setForm({ ...form, nameAr: e.target.value })} />
        </QF>
        <QF label={isAr ? 'الاسم بالإنجليزية' : 'English name'}>
          <input style={iSt} dir="ltr" value={form.nameEn} onChange={e => setForm({ ...form, nameEn: e.target.value })} />
        </QF>
      </div>
      <div style={grid2}>
        <QF label={isAr ? 'النوع' : 'Type'}>
          <select style={iSt} value={form.type} onChange={e => setForm({ ...form, type: e.target.value as ClientType })}>
            {CLIENT_TYPE_OPTS.map(t => <option key={t.value} value={t.value}>{isAr ? t.ar : t.en}</option>)}
          </select>
        </QF>
        <QF label={isAr ? 'القطاع' : 'Sector'}>
          <select style={iSt} value={form.sector} onChange={e => setForm({ ...form, sector: e.target.value as ClientSector })}>
            {CLIENT_SECTOR_OPTS.map(s => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
          </select>
        </QF>
      </div>
    </QuickCreateModal>
  );
}

// ─── Stakeholder ─────────────────────────────────────────────────────────────

const SH_TYPE_OPTS: { value: StakeholderType; ar: string; en: string }[] = [
  { value: 'decision_maker',    ar: 'صاحب قرار', en: 'Decision Maker' },
  { value: 'sponsor',           ar: 'راعي',       en: 'Sponsor' },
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
      setError(isAr ? 'فشل الحفظ، حاول مرة أخرى' : 'Save failed, please retry');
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
      <div style={grid2}>
        <QF label={isAr ? 'الاسم' : 'Name'} required>
          <input style={iSt} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
        </QF>
        <QF label={isAr ? 'المسمى الوظيفي' : 'Role / title'} required>
          <input style={iSt} value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} />
        </QF>
      </div>
      <div style={grid2}>
        <QF label={isAr ? 'البريد الإلكتروني' : 'Email'} required>
          <input style={iSt} type="email" dir="ltr" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
        </QF>
        <QF label={isAr ? 'نوع المشاركة' : 'Stakeholder type'} required>
          <select style={iSt} value={form.stakeholderType}
            onChange={e => {
              const t = e.target.value as StakeholderType;
              setForm(f => ({ ...f, stakeholderType: t, isDecisionMaker: t === 'decision_maker' ? true : f.isDecisionMaker }));
            }}>
            {SH_TYPE_OPTS.map(t => <option key={t.value} value={t.value}>{isAr ? t.ar : t.en}</option>)}
          </select>
        </QF>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#374151', cursor: 'pointer' }}>
        <input type="checkbox" checked={form.isDecisionMaker}
          onChange={e => setForm(f => ({
            ...f, isDecisionMaker: e.target.checked,
            authorityLevel: e.target.checked && f.authorityLevel === 'low' ? 'high' : f.authorityLevel,
          }))} />
        {isAr ? 'صاحب قرار ⭐' : 'Decision maker ⭐'}
      </label>
    </QuickCreateModal>
  );
}

// ─── Goal ────────────────────────────────────────────────────────────────────

const GOAL_PRIORITY_OPTS: { value: GoalPriority; ar: string; en: string }[] = [
  { value: 'critical', ar: 'حرج',   en: 'Critical' },
  { value: 'high',     ar: 'عالي',  en: 'High' },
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
      setError(isAr ? 'فشل الحفظ، حاول مرة أخرى' : 'Save failed, please retry');
    } finally { setSaving(false); }
  }

  const active = shList.filter(s => s.isActive);

  return (
    <>
      <QuickCreateModal
        title={isAr ? 'هدف استراتيجي جديد' : 'New strategic goal'}
        subtitle={clientName
          ? (isAr ? `يُضاف كهدف نشط للعميل: ${clientName}` : `Added as an active goal for: ${clientName}`)
          : undefined}
        onClose={onClose} onSubmit={submit} saving={saving} error={error}
      >
        <div style={grid2}>
          <QF label={isAr ? 'اسم الهدف (عربي)' : 'Goal name (Arabic)'} required>
            <input style={iSt} dir="rtl" value={form.nameAr} onChange={e => setForm({ ...form, nameAr: e.target.value })}
              placeholder="مثال: رفع كفاءة الخدمات" />
          </QF>
          <QF label={isAr ? 'اسم الهدف (إنجليزي)' : 'Goal name (English)'}>
            <input style={iSt} dir="ltr" value={form.nameEn} onChange={e => setForm({ ...form, nameEn: e.target.value })} />
          </QF>
        </div>
        <div style={grid2}>
          <QF label={isAr ? 'مؤشر الأداء (KPI)' : 'KPI name'} required>
            <input style={iSt} value={isAr ? form.kpiNameAr : form.kpiNameEn}
              onChange={e => setForm(isAr ? { ...form, kpiNameAr: e.target.value } : { ...form, kpiNameEn: e.target.value })}
              placeholder={isAr ? 'مثال: نسبة الخدمات المرقمنة' : 'e.g. Digitised services rate'} />
          </QF>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px', gap: 8 }}>
            <QF label={isAr ? 'القيمة المستهدفة' : 'Target'} required>
              <input style={iSt} type="number" min={0.01} step="any" value={form.targetValue}
                onChange={e => setForm({ ...form, targetValue: e.target.value })} placeholder="100" />
            </QF>
            <QF label={isAr ? 'الوحدة' : 'Unit'}>
              <input style={iSt} value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} />
            </QF>
          </div>
        </div>
        <div style={grid2}>
          <QF label={isAr ? 'المسؤول' : 'Goal owner'} required>
            <select style={iSt} value={form.ownerStakeholderId}
              onChange={e => {
                if (e.target.value === ADD_NEW) { setAddOwner(true); return; }
                setForm({ ...form, ownerStakeholderId: e.target.value });
              }}>
              <option value="">{isAr ? '— اختر من أصحاب المصلحة —' : '— Select from stakeholders —'}</option>
              {active.map(s => <option key={s.id} value={s.id}>{s.name}{s.isDecisionMaker ? ' ⭐' : ''}</option>)}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة صاحب مصلحة جديد…' : 'Add new stakeholder…'} />
            </select>
          </QF>
          <QF label={isAr ? 'الأولوية' : 'Priority'}>
            <select style={iSt} value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value as GoalPriority })}>
              {GOAL_PRIORITY_OPTS.map(p => <option key={p.value} value={p.value}>{isAr ? p.ar : p.en}</option>)}
            </select>
          </QF>
        </div>
      </QuickCreateModal>

      {addOwner && (
        <QuickStakeholderModal
          clientId={clientId} clientName={clientName} initialType="decision_maker"
          title={isAr ? 'مسؤول الهدف — صاحب مصلحة جديد' : 'Goal owner — new stakeholder'}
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
      setError(isAr ? 'فشل الحفظ، حاول مرة أخرى' : 'Save failed, please retry');
    } finally { setSaving(false); }
  }

  const clientName = nameOf(clientList.find(c => c.id === form.clientId)?.name, isAr);

  return (
    <>
      <QuickCreateModal
        title={isAr ? 'مشروع جديد' : 'New project'}
        subtitle={isAr ? 'الحقول الأساسية فقط — باقي التفاصيل من صفحة المشروع لاحقاً' : 'Essentials only — fill in the rest from the project page'}
        onClose={onClose} onSubmit={submit} saving={saving} error={error}
      >
        <div style={grid2}>
          <QF label={isAr ? 'اسم المشروع (عربي)' : 'Project name (Arabic)'} required>
            <input style={iSt} dir="rtl" value={form.nameAr} onChange={e => setForm({ ...form, nameAr: e.target.value })} />
          </QF>
          <QF label={isAr ? 'اسم المشروع (إنجليزي)' : 'Project name (English)'}>
            <input style={iSt} dir="ltr" value={form.nameEn} onChange={e => setForm({ ...form, nameEn: e.target.value })} />
          </QF>
        </div>
        <QF label={isAr ? 'العميل' : 'Client'} required>
          <select style={iSt} value={form.clientId}
            onChange={e => {
              if (e.target.value === ADD_NEW) { setModal('client'); return; }
              setForm({ ...form, clientId: e.target.value, linkedGoalIds: [] });
            }}>
            <option value="">{isAr ? '— اختر عميلاً —' : '— Select a client —'}</option>
            {clientList.map(c => <option key={c.id} value={c.id}>{nameOf(c.name, isAr)}</option>)}
            <AddNewOption isAr={isAr} label={isAr ? 'إضافة عميل جديد…' : 'Add new client…'} />
          </select>
        </QF>
        {form.clientId && (
          <QF label={isAr ? 'الأهداف المرتبطة' : 'Linked goals'} required>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {goals.map(g => {
                const sel = form.linkedGoalIds.includes(g.id);
                return (
                  <button key={g.id} type="button"
                    onClick={() => setForm(f => ({
                      ...f,
                      linkedGoalIds: sel ? f.linkedGoalIds.filter(x => x !== g.id) : [...f.linkedGoalIds, g.id],
                    }))}
                    style={{
                      padding: '5px 12px', fontSize: 12, borderRadius: 20, cursor: 'pointer',
                      border: `2px solid ${sel ? 'var(--color-navy)' : 'var(--color-border, #e2e8f0)'}`,
                      background: sel ? 'var(--color-navy, #0f1f3d)' : '#fff',
                      color: sel ? '#fff' : '#374151', fontWeight: sel ? 700 : 400,
                    }}>
                    {sel ? '✓ ' : ''}{nameOf(g.name, isAr)}
                  </button>
                );
              })}
              <AddNewButton isAr={isAr} label={isAr ? 'هدف جديد' : 'New goal'} onClick={() => setModal('goal')} />
            </div>
          </QF>
        )}
        <div style={grid2}>
          <QF label={isAr ? 'تاريخ البدء' : 'Start date'} required>
            <input style={iSt} type="date" value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })} />
          </QF>
          <QF label={isAr ? 'تاريخ الانتهاء' : 'End date'} required>
            <input style={iSt} type="date" min={form.startDate || undefined} value={form.endDate}
              onChange={e => setForm({ ...form, endDate: e.target.value })} />
          </QF>
        </div>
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

// ─── Bits ────────────────────────────────────────────────────────────────────

function QF({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
        {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
      </label>
      {children}
    </div>
  );
}

const grid2: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 };

const iSt: React.CSSProperties = {
  width: '100%', padding: '7px 10px', fontSize: 13,
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 7, background: '#fff', color: 'var(--color-navy, #0f1f3d)',
  outline: 'none', boxSizing: 'border-box',
};

const btnPri: React.CSSProperties = {
  padding: '8px 18px', fontSize: 13, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};

const btnSec: React.CSSProperties = {
  padding: '8px 18px', fontSize: 13, fontWeight: 500,
  background: 'transparent', color: 'var(--color-navy, #0f1f3d)',
  border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 8, cursor: 'pointer',
};
