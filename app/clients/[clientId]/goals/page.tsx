'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { getClient, getStakeholders } from '@/lib/services/clientService';
import {
  getGoals, createGoal, updateGoal, archiveGoal,
  type CreateGoalInput, type UpdateGoalInput,
} from '@/lib/services/goalService';
import type { Client, ClientGoal, Stakeholder, GoalPriority, GoalStatus } from '@/lib/types';
import { blankGoalForm, validateGoal, type GoalFormState } from '@/lib/validation/forms';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { ADD_NEW, AddNewOption, AddNewButton, QuickStakeholderModal } from '@/components/forms/QuickCreate';

// ─── Constants ────────────────────────────────────────────────────────────────

const PRIORITY_OPTIONS: { value: GoalPriority; ar: string; en: string; color: string; bg: string }[] = [
  { value: 'critical', ar: 'حرج',   en: 'Critical', color: '#dc2626', bg: '#fee2e2' },
  { value: 'high',     ar: 'عالي',  en: 'High',     color: '#ea580c', bg: '#ffedd5' },
  { value: 'medium',   ar: 'متوسط', en: 'Medium',   color: '#d97706', bg: '#fef3c7' },
  { value: 'low',      ar: 'منخفض', en: 'Low',      color: '#64748b', bg: '#f1f5f9' },
];

const STATUS_OPTIONS: { value: GoalStatus; ar: string; en: string; bg: string; color: string }[] = [
  { value: 'draft',        ar: 'مسودة',       en: 'Draft',        bg: '#f1f5f9', color: '#475569' },
  { value: 'active',       ar: 'نشط',          en: 'Active',       bg: '#dcfce7', color: '#15803d' },
  { value: 'under_review', ar: 'قيد المراجعة', en: 'Under Review', bg: '#dbeafe', color: '#1d4ed8' },
  { value: 'achieved',     ar: 'محقق',         en: 'Achieved',     bg: '#ede9fe', color: '#7c3aed' },
  { value: 'cancelled',    ar: 'ملغى',         en: 'Cancelled',    bg: '#f1f5f9', color: '#94a3b8' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getName(v: string | { ar: string; en: string } | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

function calcProgress(current: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

function priorityMeta(p: string) {
  return PRIORITY_OPTIONS.find(o => o.value === p) ?? PRIORITY_OPTIONS[2];
}

function statusMeta(s: string) {
  return STATUS_OPTIONS.find(o => o.value === s) ?? STATUS_OPTIONS[0];
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ClientGoalsPage() {
  const params   = useParams();
  const router   = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const clientId = params.clientId as string;
  const isAr     = locale === 'ar';
  const dir      = isAr ? 'rtl' : 'ltr';

  const [client,       setClient]       = useState<Client | null>(null);
  const [goals,        setGoals]        = useState<ClientGoal[]>([]);
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');

  const [showForm,   setShowForm]   = useState(false);
  const [editGoal,   setEditGoal]   = useState<ClientGoal | null>(null);
  const [form,       setForm]       = useState<GoalFormState>(blankGoalForm());
  const [saving,     setSaving]     = useState(false);
  const [formError,  setFormError]  = useState('');

  // Inline "+ add stakeholder" for the owner field
  const [addOwner, setAddOwner] = useState(false);

  // Draft: one for a new goal per client, one per goal being edited
  const draft = useFormDraft<GoalFormState>({
    formKey:   editGoal ? `goal:edit:${clientId}:${editGoal.id}` : `goal:new:${clientId}`,
    value:     form,
    onRestore: setForm,
    open:      showForm,
    onFound:   () => { setForm(blankGoalForm()); setShowForm(true); },
  });

  // Quick-update currentValue inline
  const [updatingId,    setUpdatingId]    = useState<string | null>(null);
  const [quickCurrent,  setQuickCurrent]  = useState('');
  const [quickSaving,   setQuickSaving]   = useState(false);

  // ── Load ──────────────────────────────────────────────────────────────────

  const loadAll = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError('');
    try {
      const [c, g, s] = await Promise.all([
        getClient(profile.orgId, clientId),
        getGoals(profile.orgId, clientId),
        getStakeholders(profile.orgId, clientId),
      ]);
      if (!c) { setError(isAr ? 'العميل غير موجود' : 'Client not found'); return; }
      setClient(c);
      setGoals(g);
      setStakeholders(s);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [profile, clientId, isAr]);

  useEffect(() => {
    if (!isLoading && user && profile) loadAll();
  }, [isLoading, user, profile, loadAll]);

  // ── Form helpers ──────────────────────────────────────────────────────────

  function openCreate() {
    setEditGoal(null);
    setForm(blankGoalForm());
    setFormError('');
    setShowForm(true);
  }

  function openEdit(g: ClientGoal) {
    setEditGoal(g);
    setForm({
      nameAr:    getName(g.name, true),
      nameEn:    getName(g.name, false),
      descAr:    getName(g.description, true),
      descEn:    getName(g.description, false),
      kpiNameAr: getName(g.kpiName, true),
      kpiNameEn: getName(g.kpiName, false),
      targetValue:  String(g.targetValue  ?? 0),
      currentValue: String(g.currentValue ?? 0),
      unit:         g.unit ?? '%',
      priority:     g.priority,
      status:       g.status,
      ownerStakeholderId: g.ownerStakeholderId ?? '',
    });
    setFormError('');
    setShowForm(true);
  }

  // ── Validate ──────────────────────────────────────────────────────────────

  function validate(f: GoalFormState): string {
    return validateGoal(f, stakeholders, isAr);
  }

  // ── Save ──────────────────────────────────────────────────────────────────

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const err = validate(form);
    if (err) { setFormError(err); return; }

    const tv  = Number(form.targetValue);
    const cv  = Number(form.currentValue);
    const pct = calcProgress(cv, tv);

    setSaving(true);
    try {
      const payload: CreateGoalInput = {
        clientId,
        name:        { ar: form.nameAr, en: form.nameEn },
        description: (form.descAr || form.descEn) ? { ar: form.descAr, en: form.descEn } : undefined,
        kpiName:     { ar: form.kpiNameAr, en: form.kpiNameEn },
        targetValue:  tv,
        currentValue: cv,
        unit:         form.unit,
        priority:     form.priority,
        ownerStakeholderId: form.ownerStakeholderId,
      };

      if (editGoal) {
        const updatePayload: UpdateGoalInput = {
          ...payload,
          status: form.status,
          progressPercentage: pct,
        };
        await updateGoal(profile!.orgId, clientId, editGoal.id, user!.uid, updatePayload);
      } else {
        await createGoal(profile!.orgId, user!.uid, { ...payload, status: form.status });
      }
      void draft.clear();

      setShowForm(false);
      setEditGoal(null);
      setGoals(await getGoals(profile!.orgId, clientId));
    } catch {
      setFormError(isAr ? 'فشل الحفظ، حاول مرة أخرى' : 'Save failed, please retry');
    } finally {
      setSaving(false);
    }
  }

  // ── Quick current-value update ────────────────────────────────────────────

  function startQuickUpdate(g: ClientGoal) {
    setUpdatingId(g.id);
    setQuickCurrent(String(g.currentValue ?? 0));
  }

  async function saveQuickUpdate(g: ClientGoal) {
    const cv  = Number(quickCurrent);
    if (isNaN(cv) || cv < 0) return;
    const pct = calcProgress(cv, g.targetValue ?? 0);
    setQuickSaving(true);
    try {
      await updateGoal(profile!.orgId, clientId, g.id, user!.uid, {
        currentValue: cv,
        progressPercentage: pct,
      });
      setGoals(prev => prev.map(x =>
        x.id === g.id ? { ...x, currentValue: cv, progressPercentage: pct } : x
      ));
    } finally {
      setQuickSaving(false);
      setUpdatingId(null);
    }
  }

  // ── Archive ────────────────────────────────────────────────────────────────

  async function handleArchive(goalId: string) {
    if (!confirm(isAr ? 'هل تريد أرشفة هذا الهدف؟' : 'Archive this goal?')) return;
    await archiveGoal(profile!.orgId, clientId, goalId, user!.uid);
    setGoals(g => g.filter(x => x.id !== goalId));
  }

  // ── Guards ─────────────────────────────────────────────────────────────────

  if (isLoading || loading) return <Spinner isAr={isAr} />;

  if (error || !client) return (
    <div dir={dir} style={{ padding: 40, textAlign: 'center', color: '#dc2626' }}>
      <p>{error || (isAr ? 'العميل غير موجود' : 'Client not found')}</p>
      <button onClick={() => router.push('/clients')} style={{ marginTop: 16, ...btnSec }}>
        {isAr ? '← العملاء' : '← Clients'}
      </button>
    </div>
  );

  const activeGoals = goals.filter(g => g.status === 'active');

  return (
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: 960, margin: '0 auto' }}>

      {/* Breadcrumb */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 18, fontSize: 13, color: '#64748b' }}>
        <button onClick={() => router.push('/clients')} style={linkBtn}>
          {isAr ? 'العملاء' : 'Clients'}
        </button>
        <span>/</span>
        <button onClick={() => router.push(`/clients/${clientId}`)} style={linkBtn}>
          {getName(client.name, isAr)}
        </button>
        <span>/</span>
        <span style={{ color: 'var(--color-navy)', fontWeight: 600 }}>
          {isAr ? 'الأهداف' : 'Goals'}
        </span>
      </div>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: 'var(--color-navy)' }}>
            {isAr ? 'أهداف العميل' : 'Client Goals'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            {isAr
              ? `${activeGoals.length} هدف نشط — الأهداف تُوجّه كل مشروع`
              : `${activeGoals.length} active goal(s) — goals guide every project`}
          </p>
        </div>
        <button onClick={openCreate} style={btnPri}>
          {isAr ? '+ هدف جديد' : '+ New Goal'}
        </button>
      </div>

      {/* Goal form */}
      {showForm && (
        <GoalForm
          isAr={isAr}
          form={form} setForm={setForm}
          stakeholders={stakeholders}
          draft={draft}
          onAddStakeholder={() => setAddOwner(true)}
          formError={formError}
          saving={saving}
          isEdit={!!editGoal}
          onSubmit={handleSave}
          onCancel={() => { setShowForm(false); setEditGoal(null); setFormError(''); }}
        />
      )}

      {addOwner && client && (
        <QuickStakeholderModal
          clientId={clientId}
          clientName={getName(client.name, isAr)}
          initialType="decision_maker"
          title={isAr ? 'مسؤول الهدف — صاحب مصلحة جديد' : 'Goal owner — new stakeholder'}
          onClose={() => setAddOwner(false)}
          onCreated={(id, list) => {
            setStakeholders(list);
            setForm(f => ({ ...f, ownerStakeholderId: id }));
            setAddOwner(false);
          }}
        />
      )}

      {/* Empty state */}
      {goals.length === 0 && !showForm && (
        <div style={{ textAlign: 'center', padding: '64px 20px' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🎯</div>
          <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'لا توجد أهداف مسجلة لهذا العميل' : 'No goals defined for this client yet'}
          </h3>
          <p style={{ margin: '0 0 24px', color: '#64748b', maxWidth: 380, marginInline: 'auto', lineHeight: 1.6 }}>
            {isAr
              ? 'الأهداف هي الأساس الذي تُبنى عليه المشاريع — لا يمكن إنشاء مشروع بدون هدف مرتبط'
              : 'Goals are the foundation for all projects — no project can be created without a linked goal'}
          </p>
          <button onClick={openCreate} style={{ ...btnPri, padding: '10px 24px', fontSize: 14 }}>
            {isAr ? '+ إضافة أول هدف' : '+ Add First Goal'}
          </button>
        </div>
      )}

      {/* Goals list */}
      {goals.length > 0 && (
        <div style={{ display: 'grid', gap: 14 }}>
          {goals.map(g => {
            const pMeta  = priorityMeta(g.priority);
            const sMeta  = statusMeta(g.status);
            const pct    = g.progressPercentage ?? calcProgress(g.currentValue ?? 0, g.targetValue ?? 0);
            const noProjects = !g.linkedProjectIds || g.linkedProjectIds.length === 0;
            const owner      = stakeholders.find(s => s.id === g.ownerStakeholderId);
            const kpiName    = getName(g.kpiName, isAr);
            const isUpdating = updatingId === g.id;

            return (
              <div key={g.id} style={{ ...card }}>
                {/* Goal header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                      {/* Priority badge */}
                      <span style={{
                        fontSize: 10, padding: '2px 8px', borderRadius: 20, fontWeight: 700,
                        background: pMeta.bg, color: pMeta.color,
                      }}>
                        {isAr ? pMeta.ar : pMeta.en}
                      </span>
                      {/* Status badge */}
                      <span style={{
                        fontSize: 10, padding: '2px 8px', borderRadius: 20, fontWeight: 600,
                        background: sMeta.bg, color: sMeta.color,
                      }}>
                        {isAr ? sMeta.ar : sMeta.en}
                      </span>
                      {/* Goal name */}
                      <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--color-navy)' }}>
                        {getName(g.name, isAr)}
                      </span>
                    </div>

                    {/* Owner */}
                    {owner && (
                      <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>
                        👤 {owner.name}
                        {owner.role && ` — ${owner.role}`}
                      </p>
                    )}
                  </div>

                  {/* Progress % + actions */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <span style={{
                      fontSize: 20, fontWeight: 800, lineHeight: 1,
                      color: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                    }}>
                      {pct}%
                    </span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => openEdit(g)} style={{ ...btnSec, padding: '4px 10px', fontSize: 11 }}>
                        {isAr ? 'تعديل' : 'Edit'}
                      </button>
                      <button onClick={() => handleArchive(g.id)}
                        title={isAr ? 'أرشفة' : 'Archive'}
                        style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px 6px', fontSize: 13 }}>
                        ×
                      </button>
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div style={{ marginBottom: 10 }}>
                  <div style={{ height: 8, background: '#e2e8f4', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', borderRadius: 4, transition: 'width 0.4s',
                      background: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                      width: `${pct}%`,
                    }} />
                  </div>
                </div>

                {/* KPI row */}
                <div style={{
                  background: '#f8fafc', borderRadius: 8, padding: '8px 12px', marginBottom: 8,
                  display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap',
                }}>
                  {kpiName && (
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>
                      📊 {kpiName}
                    </span>
                  )}

                  {/* Inline current-value editor */}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: '#64748b' }}>
                    <span>{isAr ? 'الحالي:' : 'Current:'}</span>
                    {isUpdating ? (
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <input
                          type="number" min={0}
                          value={quickCurrent}
                          onChange={e => setQuickCurrent(e.target.value)}
                          style={{ width: 64, padding: '2px 6px', fontSize: 12, border: '1px solid var(--color-border)', borderRadius: 4 }}
                          autoFocus
                        />
                        <span style={{ color: '#94a3b8' }}>{g.unit}</span>
                        <button onClick={() => saveQuickUpdate(g)} disabled={quickSaving}
                          style={{ ...btnPri, padding: '2px 8px', fontSize: 11 }}>
                          {quickSaving ? '...' : '✓'}
                        </button>
                        <button onClick={() => setUpdatingId(null)} style={{ ...btnSec, padding: '2px 6px', fontSize: 11 }}>✕</button>
                      </div>
                    ) : (
                      <button onClick={() => startQuickUpdate(g)} style={{
                        background: 'none', border: '1px dashed var(--color-border)',
                        borderRadius: 4, padding: '1px 8px', cursor: 'pointer',
                        fontSize: 12, color: 'var(--color-navy)', fontWeight: 600,
                      }}>
                        {g.currentValue ?? 0} {g.unit}
                      </button>
                    )}
                    <span style={{ color: '#94a3b8' }}>
                      / {g.targetValue ?? 0} {g.unit}
                    </span>
                  </div>
                </div>

                {/* No-project warning */}
                {noProjects && g.status === 'active' && (
                  <div style={{
                    display: 'flex', gap: 6, alignItems: 'center', fontSize: 11,
                    color: '#d97706', padding: '5px 10px', background: '#fef3c7', borderRadius: 6,
                  }}>
                    ⚠️ {isAr ? 'لا توجد مشاريع مرتبطة بهذا الهدف' : 'No projects linked to this goal'}
                    <button
                      onClick={() => router.push(`/projects/new?clientId=${clientId}&goalId=${g.id}`)}
                      style={{ marginInlineStart: 6, ...linkBtn, color: '#d97706', fontSize: 11, textDecoration: 'underline' }}>
                      {isAr ? 'ربط مشروع' : 'Link project'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Goal Form ─────────────────────────────────────────────────────────────────

function GoalForm({ isAr, form, setForm, stakeholders, draft, onAddStakeholder, formError, saving, isEdit, onSubmit, onCancel }: {
  isAr: boolean;
  form: GoalFormState;
  setForm: (f: GoalFormState) => void;
  stakeholders: Stakeholder[];
  draft: FormDraft;
  onAddStakeholder: () => void;
  formError: string;
  saving: boolean;
  isEdit: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}) {
  // Live progress preview
  const tv  = Number(form.targetValue)  || 0;
  const cv  = Number(form.currentValue) || 0;
  const pct = calcProgress(cv, tv);

  return (
    <div style={{ ...card, marginBottom: 20, borderColor: 'var(--color-gold, #c9983a)', borderWidth: 1.5 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
          {isEdit ? (isAr ? 'تعديل الهدف' : 'Edit Goal') : (isAr ? 'إضافة هدف جديد' : 'Add New Goal')}
        </h3>
        <button onClick={onCancel} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 18 }}>✕</button>
      </div>

      <DraftNotice draft={draft} />

      <form onSubmit={onSubmit}>

        {/* Goal name */}
        <div style={{ ...sectionLabel }}>{isAr ? 'اسم الهدف' : 'Goal Name'} <Required /></div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          <FL label={isAr ? 'بالعربية' : 'Arabic'}>
            <input style={iSt} value={form.nameAr} dir="rtl"
              onChange={e => setForm({ ...form, nameAr: e.target.value })}
              placeholder="مثال: رفع كفاءة الخدمات الصحية" />
          </FL>
          <FL label={isAr ? 'بالإنجليزية' : 'English'}>
            <input style={iSt} value={form.nameEn} dir="ltr"
              onChange={e => setForm({ ...form, nameEn: e.target.value })}
              placeholder="e.g. Improve health services efficiency" />
          </FL>
        </div>

        {/* Description */}
        <div style={{ ...sectionLabel }}>{isAr ? 'الوصف (اختياري)' : 'Description (optional)'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          <FL label={isAr ? 'بالعربية' : 'Arabic'}>
            <textarea style={{ ...iSt, height: 64, resize: 'vertical' }} value={form.descAr} dir="rtl"
              onChange={e => setForm({ ...form, descAr: e.target.value })} />
          </FL>
          <FL label={isAr ? 'بالإنجليزية' : 'English'}>
            <textarea style={{ ...iSt, height: 64, resize: 'vertical' }} value={form.descEn} dir="ltr"
              onChange={e => setForm({ ...form, descEn: e.target.value })} />
          </FL>
        </div>

        {/* KPI name */}
        <div style={{ ...sectionLabel }}>{isAr ? 'مؤشر الأداء (KPI)' : 'KPI Name'} <Required /></div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          <FL label={isAr ? 'بالعربية' : 'Arabic'}>
            <input style={iSt} value={form.kpiNameAr} dir="rtl"
              onChange={e => setForm({ ...form, kpiNameAr: e.target.value })}
              placeholder="مثال: نسبة الخدمات المرقمنة" />
          </FL>
          <FL label={isAr ? 'بالإنجليزية' : 'English'}>
            <input style={iSt} value={form.kpiNameEn} dir="ltr"
              onChange={e => setForm({ ...form, kpiNameEn: e.target.value })}
              placeholder="e.g. Digitised services rate" />
          </FL>
        </div>

        {/* KPI values row */}
        <div style={{ ...sectionLabel }}>{isAr ? 'قيم المؤشر' : 'KPI Values'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 16 }}>
          <FL label={isAr ? 'القيمة المستهدفة' : 'Target Value'} required>
            <input type="number" min={0.01} step="any" style={iSt} value={form.targetValue}
              onChange={e => setForm({ ...form, targetValue: e.target.value })}
              placeholder="100" />
          </FL>
          <FL label={isAr ? 'القيمة الحالية' : 'Current Value'} required>
            <input type="number" min={0} step="any" style={iSt} value={form.currentValue}
              onChange={e => setForm({ ...form, currentValue: e.target.value })}
              placeholder="0" />
          </FL>
          <FL label={isAr ? 'الوحدة' : 'Unit'}>
            <input style={iSt} value={form.unit}
              onChange={e => setForm({ ...form, unit: e.target.value })}
              placeholder="% / SAR M / days" />
          </FL>
        </div>

        {/* Live progress preview */}
        {tv > 0 && (
          <div style={{ marginBottom: 16, padding: '10px 14px', background: '#f8fafc', borderRadius: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
              <span style={{ color: '#64748b' }}>{isAr ? 'التقدم المحسوب:' : 'Calculated progress:'}</span>
              <span style={{ fontWeight: 700, color: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626' }}>
                {pct}%
              </span>
            </div>
            <div style={{ height: 6, background: '#e2e8f4', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: 3,
                background: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                width: `${pct}%`, transition: 'width 0.3s',
              }} />
            </div>
          </div>
        )}

        {/* Classification row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 16 }}>
          <FL label={isAr ? 'الأولوية' : 'Priority'}>
            <select style={iSt} value={form.priority}
              onChange={e => setForm({ ...form, priority: e.target.value as GoalPriority })}>
              {PRIORITY_OPTIONS.map(p => (
                <option key={p.value} value={p.value}>{isAr ? p.ar : p.en}</option>
              ))}
            </select>
          </FL>
          <FL label={isAr ? 'الحالة' : 'Status'}>
            <select style={iSt} value={form.status}
              onChange={e => setForm({ ...form, status: e.target.value as GoalStatus })}>
              {STATUS_OPTIONS.map(s => (
                <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>
              ))}
            </select>
          </FL>
          <FL label={isAr ? 'المسؤول' : 'Goal Owner'} required>
            <select style={{
              ...iSt,
              borderColor: !form.ownerStakeholderId ? 'var(--color-border)' : undefined,
            }} value={form.ownerStakeholderId}
              onChange={e => {
                if (e.target.value === ADD_NEW) { onAddStakeholder(); return; }
                setForm({ ...form, ownerStakeholderId: e.target.value });
              }}>
              <option value="">{isAr ? '— اختر من أصحاب المصلحة —' : '— Select from stakeholders —'}</option>
              {stakeholders.filter(s => s.isActive).map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}{s.isDecisionMaker ? (isAr ? ' ⭐' : ' ⭐') : ''}
                </option>
              ))}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة صاحب مصلحة جديد…' : 'Add new stakeholder…'} />
            </select>
            {stakeholders.filter(s => s.isActive).length === 0 && (
              <AddNewButton isAr={isAr} onClick={onAddStakeholder}
                label={isAr ? 'إضافة صاحب مصلحة الآن' : 'Add a stakeholder now'}
                style={{ marginTop: 6, padding: '4px 10px', fontSize: 11 }} />
            )}
          </FL>
        </div>

        {formError && (
          <div style={{ padding: '8px 12px', background: '#fef2f2', borderRadius: 6, fontSize: 12, color: '#dc2626', marginBottom: 12 }}>
            ⚠️ {formError}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="submit" disabled={saving} style={{ ...btnPri, opacity: saving ? 0.6 : 1 }}>
            {saving
              ? (isAr ? '⏳ جار الحفظ...' : '⏳ Saving...')
              : isEdit
                ? (isAr ? '✓ حفظ التعديلات' : '✓ Save Changes')
                : (isAr ? '✓ إضافة الهدف' : '✓ Add Goal')}
          </button>
          <SaveDraftButton draft={draft} />
          <button type="button" onClick={onCancel} style={btnSec}>
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Helper components ─────────────────────────────────────────────────────────

function Required() {
  return <span style={{ color: '#dc2626', marginInlineStart: 2 }}>*</span>;
}

function FL({ label, children, required }: {
  label: string; children: React.ReactNode; required?: boolean;
}) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
        {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
      </label>
      {children}
    </div>
  );
}

function Spinner({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <span style={{ color: '#94a3b8', fontSize: 14 }}>{isAr ? 'جار التحميل...' : 'Loading...'}</span>
    </div>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const card: React.CSSProperties = {
  background: 'var(--color-bg-card, #fff)',
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 12, padding: 18,
  boxShadow: '0 1px 4px rgba(15,31,61,0.06)',
};

const iSt: React.CSSProperties = {
  width: '100%', padding: '7px 10px', fontSize: 13,
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 7, background: '#fff', color: 'var(--color-navy, #0f1f3d)',
  outline: 'none', boxSizing: 'border-box',
};

const sectionLabel: React.CSSProperties = {
  fontSize: 12, fontWeight: 700, color: 'var(--color-navy, #0f1f3d)',
  marginBottom: 8, display: 'flex', alignItems: 'center', gap: 2,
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

const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  color: '#64748b', fontSize: 13, padding: 0,
};
