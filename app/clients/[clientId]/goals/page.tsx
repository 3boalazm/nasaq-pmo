'use client';

/**
 * Client goals — UI v2. Ref 2 (ruler bars: actual vs target), ref 14 (ring
 * pills for goal indicators). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Plus, Target, Pencil, Archive, Check, X, TriangleAlert, Link2, UserRound, Gauge as GaugeIcon, Activity, Unlink, Save } from 'lucide-react';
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
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Button, IconButton, Card, Stagger, Rise, KpiCard, StatusChip, RulerBar, RingPill,
  EmptyState, ErrorState, PageSkeleton, FormSection, FormGrid, Field, Input, Select, Textarea, Alert,
  PRIORITY, GOAL_STATUS, tx, fmtNum, cn, motion, EASE, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'أهداف العميل', en: 'Client goals' };

const PRIORITY_OPTIONS: GoalPriority[] = ['critical', 'high', 'medium', 'low'];
const STATUS_OPTIONS: GoalStatus[] = ['draft', 'active', 'under_review', 'achieved', 'cancelled'];

function getName(v: string | { ar: string; en: string } | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

function calcProgress(current: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function ClientGoalsPage() {
  const params   = useParams();
  const router   = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const clientId = params.clientId as string;
  const lang: Lang = locale;
  const isAr     = lang === 'ar';

  const [client,       setClient]       = useState<Client | null>(null);
  const [goals,        setGoals]        = useState<ClientGoal[]>([]);
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');

  const [showForm,  setShowForm]  = useState(false);
  const [editGoal,  setEditGoal]  = useState<ClientGoal | null>(null);
  const [form,      setForm]      = useState<GoalFormState>(blankGoalForm());
  const [saving,    setSaving]    = useState(false);
  const [formError, setFormError] = useState('');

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
  const [updatingId,   setUpdatingId]   = useState<string | null>(null);
  const [quickCurrent, setQuickCurrent] = useState('');
  const [quickSaving,  setQuickSaving]  = useState(false);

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
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function validate(f: GoalFormState): string {
    return validateGoal(f, stakeholders, isAr);
  }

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
      setFormError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى.' : 'Save failed, please retry.');
    } finally {
      setSaving(false);
    }
  }

  function startQuickUpdate(g: ClientGoal) {
    setUpdatingId(g.id);
    setQuickCurrent(String(g.currentValue ?? 0));
  }

  async function saveQuickUpdate(g: ClientGoal) {
    const cv = Number(quickCurrent);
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

  async function handleArchive(goalId: string) {
    if (!confirm(isAr ? 'هل تريد أرشفة هذا الهدف؟' : 'Archive this goal?')) return;
    await archiveGoal(profile!.orgId, clientId, goalId, user!.uid);
    setGoals(g => g.filter(x => x.id !== goalId));
  }

  const clientName = client ? getName(client.name, isAr) : '';
  const activeGoals = goals.filter(g => g.status === 'active');
  const pctOf = (g: ClientGoal) => g.progressPercentage ?? calcProgress(g.currentValue ?? 0, g.targetValue ?? 0);
  const avg = goals.length ? Math.round(goals.reduce((s, g) => s + pctOf(g), 0) / goals.length) : 0;
  const unlinked = activeGoals.filter(g => !g.linkedProjectIds || g.linkedProjectIds.length === 0).length;

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {(isLoading || loading) && <PageSkeleton kpis={4} panels={1} />}

      {!isLoading && !loading && (error || !client) && (
        <div className="space-y-4">
          <ErrorState lang={lang} message={error || (isAr ? 'العميل غير موجود' : 'Client not found')} onRetry={loadAll} />
          <Button variant="secondary" onClick={() => router.push('/clients')}>{isAr ? 'العودة إلى العملاء' : 'Back to clients'}</Button>
        </div>
      )}

      {!isLoading && !loading && !error && client && (
        <>
          <PageHeader
            back={`/clients/${clientId}`}
            crumbs={[
              { label: isAr ? 'العملاء' : 'Clients', href: '/clients' },
              { label: clientName, href: `/clients/${clientId}` },
              { label: isAr ? 'الأهداف' : 'Goals' },
            ]}
            title={isAr ? 'أهداف العميل' : 'Client goals'}
            subtitle={isAr
              ? `${fmtNum(activeGoals.length, lang)} هدف نشط. الأهداف هي ما يوجّه كل مشروع.`
              : `${activeGoals.length} active goal(s). Goals guide every project.`}
            actions={<Button onClick={openCreate} icon={<Plus className="size-4" />}>{isAr ? 'هدف جديد' : 'New goal'}</Button>}
          />

          {goals.length > 0 && (
            <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
              <KpiCard tone="feature" label={isAr ? 'إجمالي الأهداف' : 'All goals'} value={goals.length} icon={<Target className="size-4" />} />
              <KpiCard label={isAr ? 'أهداف نشطة' : 'Active goals'} value={activeGoals.length} icon={<Activity className="size-4" />} />
              <KpiCard label={isAr ? 'متوسط التحقق' : 'Average progress'} value={avg} unit="%" icon={<GaugeIcon className="size-4" />} />
              <KpiCard label={isAr ? 'نشطة دون مشاريع' : 'Active, no projects'} value={unlinked} icon={<Unlink className="size-4" />}
                hint={unlinked > 0 ? (isAr ? 'تحتاج إلى ربط مشروع' : 'Need a linked project') : undefined} />
            </Stagger>
          )}

          {/* Indicator pills (ref 14) */}
          {activeGoals.length > 0 && (
            <Stagger className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-5">
              {activeGoals.slice(0, 4).map((g, i) => (
                <Rise key={g.id}>
                  <RingPill value={pctOf(g)} dark={i === 0} title={tx(g.kpiName, lang) || tx(g.name, lang)}
                    sub={`${fmtNum(g.currentValue ?? 0, lang)} / ${fmtNum(g.targetValue ?? 0, lang)} ${g.unit ?? ''}`} />
                </Rise>
              ))}
            </Stagger>
          )}

          {showForm && (
            <Rise className="mb-5">
              <GoalForm
                lang={lang}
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
            </Rise>
          )}

          {addOwner && client && (
            <QuickStakeholderModal
              clientId={clientId}
              clientName={clientName}
              initialType="decision_maker"
              title={isAr ? 'مسؤول الهدف: صاحب مصلحة جديد' : 'Goal owner: new stakeholder'}
              onClose={() => setAddOwner(false)}
              onCreated={(id, list) => {
                setStakeholders(list);
                setForm(f => ({ ...f, ownerStakeholderId: id }));
                setAddOwner(false);
              }}
            />
          )}

          {goals.length === 0 && !showForm && (
            <Card>
              <EmptyState lang={lang} icon={<Target className="size-6" />}
                title={isAr ? 'لا توجد أهداف مسجلة لهذا العميل' : 'No goals defined for this client yet'}
                body={isAr ? 'الأهداف هي الأساس الذي تُبنى عليه المشاريع، ولا يمكن إنشاء مشروع دون هدف مرتبط.' : 'Goals are the foundation for all projects; no project can be created without a linked goal.'}
                action={<Button onClick={openCreate} icon={<Plus className="size-4" />}>{isAr ? 'إضافة أول هدف' : 'Add first goal'}</Button>} />
            </Card>
          )}

          {goals.length > 0 && (
            <Stagger className="grid lg:grid-cols-2 gap-4">
              {goals.map(g => {
                const pct        = pctOf(g);
                const noProjects = !g.linkedProjectIds || g.linkedProjectIds.length === 0;
                const owner      = stakeholders.find(s => s.id === g.ownerStakeholderId);
                const kpiName    = getName(g.kpiName, isAr);
                const isUpdating = updatingId === g.id;
                const target     = g.targetValue ?? 0;
                const current    = g.currentValue ?? 0;
                const max        = Math.max(target * 1.2, current, 1);

                return (
                  <Rise key={g.id}>
                    <Card className="h-full flex flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-2">
                            <StatusChip map={PRIORITY} value={g.priority} lang={lang} size="xs" />
                            <StatusChip map={GOAL_STATUS} value={g.status} lang={lang} size="xs" dot={false} />
                          </div>
                          <h3 className="font-semibold text-[15px] leading-snug">{getName(g.name, isAr)}</h3>
                          {owner && (
                            <div className="flex items-center gap-1.5 text-[12px] text-ink-3 mt-1">
                              <UserRound className="size-3.5" />{owner.name}{owner.role && ` · ${owner.role}`}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={cn('num text-[26px] font-light leading-none me-2', pct >= 70 ? 'text-ok' : pct >= 40 ? 'text-warn' : 'text-bad')}>{fmtNum(pct, lang)}%</span>
                          <IconButton label={isAr ? 'تعديل' : 'Edit'} className="size-8" onClick={() => openEdit(g)}><Pencil className="size-3.5" /></IconButton>
                          <IconButton label={isAr ? 'أرشفة' : 'Archive'} variant="ghost" className="size-8 hover:text-bad" onClick={() => handleArchive(g.id)}><Archive className="size-3.5" /></IconButton>
                        </div>
                      </div>

                      {/* Actual vs target (ref 2) */}
                      <div className="mt-5">
                        <RulerBar label={kpiName || (isAr ? 'المؤشر' : 'KPI')} value={current} target={target} max={max}
                          right={`${fmtNum(current, lang)} / ${fmtNum(target, lang)} ${g.unit ?? ''}`} />
                      </div>

                      {/* Inline current-value editor */}
                      <div className="flex flex-wrap items-center gap-2 mt-4 rounded-inner bg-surface-2 px-3 py-2 text-[12.5px]">
                        <span className="text-ink-3">{isAr ? 'القيمة الحالية:' : 'Current value:'}</span>
                        {isUpdating ? (
                          <span className="inline-flex items-center gap-1.5">
                            <input type="number" min={0} value={quickCurrent} autoFocus
                              onChange={e => setQuickCurrent(e.target.value)}
                              className="h-8 w-24 rounded-full bg-surface border border-line-strong px-3 text-[12.5px] num outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />
                            <span className="text-ink-3">{g.unit}</span>
                            <IconButton label={isAr ? 'حفظ' : 'Save'} className="size-8 bg-brand text-white border-brand hover:text-white" disabled={quickSaving} onClick={() => saveQuickUpdate(g)}><Check className="size-3.5" /></IconButton>
                            <IconButton label={isAr ? 'إلغاء' : 'Cancel'} variant="ghost" className="size-8" onClick={() => setUpdatingId(null)}><X className="size-3.5" /></IconButton>
                          </span>
                        ) : (
                          <button type="button" onClick={() => startQuickUpdate(g)}
                            className="inline-flex items-center gap-1 h-7 px-3 rounded-full border border-dashed border-line-strong text-ink font-medium num hover:border-brand hover:text-brand transition-colors">
                            {fmtNum(current, lang)} {g.unit}<Pencil className="size-3 opacity-60" />
                          </button>
                        )}
                        <span className="text-ink-3 num">/ {fmtNum(target, lang)} {g.unit}</span>
                      </div>

                      {noProjects && g.status === 'active' && (
                        <div className="mt-auto pt-3">
                          <div className="flex flex-wrap items-center gap-2 rounded-inner bg-warn/10 text-warn px-3 py-2 text-[12px]">
                            <TriangleAlert className="size-3.5" />
                            {isAr ? 'لا توجد مشاريع مرتبطة بهذا الهدف' : 'No projects linked to this goal'}
                            <button type="button" onClick={() => router.push(`/projects/new?clientId=${clientId}&goalId=${g.id}`)}
                              className="ms-auto inline-flex items-center gap-1 font-medium underline underline-offset-2 hover:no-underline">
                              <Link2 className="size-3.5" />{isAr ? 'ربط مشروع' : 'Link project'}
                            </button>
                          </div>
                        </div>
                      )}
                    </Card>
                  </Rise>
                );
              })}
            </Stagger>
          )}
        </>
      )}
    </AppShell>
  );
}

// ─── Goal form ───────────────────────────────────────────────────────────────

function GoalForm({ lang, form, setForm, stakeholders, draft, onAddStakeholder, formError, saving, isEdit, onSubmit, onCancel }: {
  lang: Lang;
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
  const isAr = lang === 'ar';
  const tv  = Number(form.targetValue)  || 0;
  const cv  = Number(form.currentValue) || 0;
  const pct = calcProgress(cv, tv);
  const activeSH = stakeholders.filter(s => s.isActive);

  return (
    <FormSection
      title={isEdit ? (isAr ? 'تعديل الهدف' : 'Edit goal') : (isAr ? 'إضافة هدف جديد' : 'Add a new goal')}
      subtitle={isAr ? 'لكل هدف مؤشر أداء واحد بقيمة مستهدفة، ومسؤول من أصحاب المصلحة.' : 'Each goal has one KPI with a target, and an owner from the stakeholders.'}
      className="relative border-brand/30"
    >
      <div className="absolute top-4 end-4">
        <IconButton label={isAr ? 'إغلاق' : 'Close'} variant="ghost" onClick={onCancel}><X className="size-4" /></IconButton>
      </div>

      <DraftNotice draft={draft} />

      <form onSubmit={onSubmit} className="space-y-5">
        <div>
          <SubLabel required>{isAr ? 'اسم الهدف' : 'Goal name'}</SubLabel>
          <FormGrid>
            <Field label={isAr ? 'بالعربية' : 'Arabic'}>
              <Input value={form.nameAr} dir="rtl" placeholder="مثال: رفع كفاءة الخدمات الصحية"
                onChange={e => setForm({ ...form, nameAr: e.target.value })} />
            </Field>
            <Field label={isAr ? 'بالإنجليزية' : 'English'}>
              <Input value={form.nameEn} dir="ltr" placeholder="e.g. Improve health services efficiency"
                onChange={e => setForm({ ...form, nameEn: e.target.value })} />
            </Field>
          </FormGrid>
        </div>

        <div>
          <SubLabel>{isAr ? 'الوصف (اختياري)' : 'Description (optional)'}</SubLabel>
          <FormGrid>
            <Field label={isAr ? 'بالعربية' : 'Arabic'}>
              <Textarea rows={2} value={form.descAr} dir="rtl" onChange={e => setForm({ ...form, descAr: e.target.value })} />
            </Field>
            <Field label={isAr ? 'بالإنجليزية' : 'English'}>
              <Textarea rows={2} value={form.descEn} dir="ltr" onChange={e => setForm({ ...form, descEn: e.target.value })} />
            </Field>
          </FormGrid>
        </div>

        <div>
          <SubLabel required>{isAr ? 'مؤشر الأداء (KPI)' : 'KPI name'}</SubLabel>
          <FormGrid>
            <Field label={isAr ? 'بالعربية' : 'Arabic'}>
              <Input value={form.kpiNameAr} dir="rtl" placeholder="مثال: نسبة الخدمات المرقمنة"
                onChange={e => setForm({ ...form, kpiNameAr: e.target.value })} />
            </Field>
            <Field label={isAr ? 'بالإنجليزية' : 'English'}>
              <Input value={form.kpiNameEn} dir="ltr" placeholder="e.g. Digitised services rate"
                onChange={e => setForm({ ...form, kpiNameEn: e.target.value })} />
            </Field>
          </FormGrid>
        </div>

        <div>
          <SubLabel>{isAr ? 'قيم المؤشر' : 'KPI values'}</SubLabel>
          <FormGrid cols={3}>
            <Field label={isAr ? 'القيمة المستهدفة' : 'Target value'} required>
              <Input type="number" min={0.01} step="any" value={form.targetValue} placeholder="100"
                onChange={e => setForm({ ...form, targetValue: e.target.value })} />
            </Field>
            <Field label={isAr ? 'القيمة الحالية' : 'Current value'} required>
              <Input type="number" min={0} step="any" value={form.currentValue} placeholder="0"
                onChange={e => setForm({ ...form, currentValue: e.target.value })} />
            </Field>
            <Field label={isAr ? 'الوحدة' : 'Unit'}>
              <Input value={form.unit} placeholder="% / SAR M / days" onChange={e => setForm({ ...form, unit: e.target.value })} />
            </Field>
          </FormGrid>
        </div>

        {tv > 0 && (
          <div className="rounded-inner bg-surface-2 px-4 py-3">
            <div className="flex justify-between text-[12px] mb-2">
              <span className="text-ink-3">{isAr ? 'التقدم المحسوب:' : 'Calculated progress:'}</span>
              <span className={cn('num font-semibold', pct >= 70 ? 'text-ok' : pct >= 40 ? 'text-warn' : 'text-bad')}>{fmtNum(pct, lang)}%</span>
            </div>
            <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
              <motion.div animate={{ width: `${pct}%` }} transition={{ duration: 0.4, ease: EASE }}
                className={cn('h-full rounded-full', pct >= 70 ? 'bg-ok' : pct >= 40 ? 'bg-warn' : 'bg-bad')} />
            </div>
          </div>
        )}

        <FormGrid cols={3}>
          <Field label={isAr ? 'الأولوية' : 'Priority'}>
            <Select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value as GoalPriority })}>
              {PRIORITY_OPTIONS.map(p => <option key={p} value={p}>{PRIORITY[p][lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الحالة' : 'Status'}>
            <Select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as GoalStatus })}>
              {STATUS_OPTIONS.map(s => <option key={s} value={s}>{GOAL_STATUS[s][lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'المسؤول' : 'Goal owner'} required>
            <Select value={form.ownerStakeholderId}
              onChange={e => {
                if (e.target.value === ADD_NEW) { onAddStakeholder(); return; }
                setForm({ ...form, ownerStakeholderId: e.target.value });
              }}>
              <option value="">{isAr ? 'اختر من أصحاب المصلحة' : 'Select from stakeholders'}</option>
              {activeSH.map(s => (
                <option key={s.id} value={s.id}>{s.name}{s.isDecisionMaker ? ' ⭐' : ''}</option>
              ))}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة صاحب مصلحة جديد…' : 'Add new stakeholder…'} />
            </Select>
            {activeSH.length === 0 && (
              <div className="mt-2">
                <AddNewButton isAr={isAr} onClick={onAddStakeholder} label={isAr ? 'إضافة صاحب مصلحة الآن' : 'Add a stakeholder now'} />
              </div>
            )}
          </Field>
        </FormGrid>

        {formError && <Alert tone="bad" icon={<TriangleAlert className="size-4" />}>{formError}</Alert>}

        <div className="flex flex-wrap items-center gap-2 pt-5 border-t border-line">
          <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
            {saving
              ? (isAr ? 'جارٍ الحفظ…' : 'Saving…')
              : isEdit ? (isAr ? 'حفظ التعديلات' : 'Save changes') : (isAr ? 'إضافة الهدف' : 'Add goal')}
          </Button>
          <SaveDraftButton draft={draft} />
          <Button type="button" variant="ghost" onClick={onCancel}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
        </div>
      </form>
    </FormSection>
  );
}

function SubLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <div className="flex items-center gap-1 text-[12.5px] font-semibold text-ink mb-2">
      {children}{required && <span className="text-bad">*</span>}
    </div>
  );
}

