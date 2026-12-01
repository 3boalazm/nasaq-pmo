'use client';

/**
 * New project — UI v2.
 * Forms: FormSection (numbered steps) + FormGrid + Field + FormActions,
 * with a sticky summary card on wide screens. See docs/ui-v2/conventions.md.
 */

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Briefcase, FolderKanban, Wrench, Check, Plus, AlertTriangle, Lightbulb, Circle, CalendarDays, Building2, Target,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { getClients, getStakeholders } from '@/lib/services/clientService';
import { getGoals } from '@/lib/services/goalService';
import { createProject, type CreateProjectInput } from '@/lib/services/projectService';
import type {
  Client, ClientGoal, Stakeholder,
  ProjectStatus, Priority, RAGStatus,
  ProjectClassification, EngagementType, PortfolioCategory,
} from '@/lib/types';
import { validateProjectCore } from '@/lib/validation/forms';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  ADD_NEW, AddNewOption, AddNewButton,
  QuickClientModal, QuickGoalModal, QuickStakeholderModal,
} from '@/components/forms/QuickCreate';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Card, CardHead, Button, Alert, Chip, IconTile, StatusChip, PageSkeleton,
  FormSection, FormGrid, Field, FormActions, Input, Select, Textarea, Stagger, Rise,
  PROJECT_STATUS, PRIORITY, RAG, fmtDate, cn, type Lang, type Tone,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'مشروع جديد', en: 'New project' };

// ─── Classification options ───────────────────────────────────────────────────

const CLASSIFICATION_OPTIONS: {
  value: ProjectClassification;
  ar: string;
  en: string;
  icon: React.ReactNode;
  tone: Tone;
  helperAr: string;
  helperEn: string;
}[] = [
  {
    value:    'client_engagement',
    ar:       'تنفيذ لجهة',
    en:       'Client Engagement',
    icon:     <Briefcase className="size-4" />,
    tone:     'warn',
    helperAr: 'مشاريع التنفيذ والاستشارة والتقييم المقدَّمة لجهة عميل.',
    helperEn: 'Implementation, consulting, or assessment projects delivered for a client entity.',
  },
  {
    value:    'portfolio_project',
    ar:       'محفظة المشاريع',
    en:       'Portfolio Project',
    icon:     <FolderKanban className="size-4" />,
    tone:     'info',
    helperAr: 'مشاريع تشغيلية أو استراتيجية تنتمي إلى محفظة مشاريع المؤسسة.',
    helperEn: 'Operational or strategic projects belonging to the organization portfolio.',
  },
  {
    value:    'internal_initiative',
    ar:       'مبادرة داخلية',
    en:       'Internal Initiative',
    icon:     <Wrench className="size-4" />,
    tone:     'ok',
    helperAr: 'مبادرات داخلية لتطوير المنصة أو أعمال مكتب إدارة المشاريع الداخلية.',
    helperEn: 'Internal platform development or internal PMO work.',
  },
];

// ─── EngagementType options (shown when classification = client_engagement) ────

const ENGAGEMENT_TYPE_OPTIONS: { value: EngagementType; ar: string; en: string }[] = [
  { value: 'implementation', ar: 'تنفيذ وتطبيق', en: 'Implementation' },
  { value: 'consulting',     ar: 'استشارة',      en: 'Consulting'     },
  { value: 'assessment',     ar: 'تقييم',        en: 'Assessment'     },
  { value: 'advisory',       ar: 'استشاري',      en: 'Advisory'       },
  { value: 'support',        ar: 'دعم',          en: 'Support'        },
  { value: 'training',       ar: 'تدريب',        en: 'Training'       },
];

// ─── PortfolioCategory options (shown when classification = portfolio_project) ─

const PORTFOLIO_CATEGORY_OPTIONS: { value: PortfolioCategory; ar: string; en: string }[] = [
  { value: 'strategic',           ar: 'استراتيجي',      en: 'Strategic'           },
  { value: 'operational',         ar: 'تشغيلي',         en: 'Operational'         },
  { value: 'compliance',          ar: 'امتثال',         en: 'Compliance'          },
  { value: 'technology',          ar: 'تقنية',          en: 'Technology'          },
  { value: 'service_improvement', ar: 'تحسين الخدمات',  en: 'Service Improvement' },
];

// ─── Other options (labels come from the shared status maps) ──────────────────

const STATUS_VALUES: ProjectStatus[] = ['planned', 'active', 'on_hold'];
const PRIORITY_VALUES: Priority[] = ['critical', 'high', 'medium', 'low'];
const RAG_VALUES: RAGStatus[] = ['green', 'amber', 'red'];

/** Selected-state classes for the RAG picker, keyed by the shared RAG tone */
const RAG_PICK: Record<string, { on: string; dot: string }> = {
  ok:   { on: 'border-ok bg-ok/10 text-ok',       dot: 'bg-ok' },
  warn: { on: 'border-warn bg-warn/10 text-warn', dot: 'bg-warn' },
  bad:  { on: 'border-bad bg-bad/10 text-bad',    dot: 'bg-bad' },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getName(v: string | { ar: string; en: string } | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NewProjectPage() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, isLoading, locale } = useAuth();
  const isAr = locale === 'ar';
  const lang: Lang = isAr ? 'ar' : 'en';

  const [clients,      setClients]      = useState<Client[]>([]);
  const [goals,        setGoals]        = useState<ClientGoal[]>([]);
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [loadingData,  setLoadingData]  = useState(true);
  const [saving,       setSaving]       = useState(false);
  const [errors,       setErrors]       = useState<Record<string, string>>({});
  const [globalError,  setGlobalError]  = useState('');
  const [quick,        setQuick]        = useState<'client' | 'goal' | 'sponsor' | null>(null);

  const preClientId = searchParams.get('clientId') ?? '';
  const preGoalId   = searchParams.get('goalId')   ?? '';

  const [form, setForm] = useState({
    nameAr:   '', nameEn:   '',
    descAr:   '', descEn:   '',
    clientId: preClientId,
    linkedGoalIds: preGoalId ? [preGoalId] : [] as string[],
    status:   'planned'          as ProjectStatus,
    priority: 'high'             as Priority,
    ragStatus:'green'            as RAGStatus,
    ragReason:'',
    startDate:'', endDate:'',
    progressPercentage: '0',
    projectManagerId:   '',
    sponsorStakeholderId:'',
    budget: '',
    tags:   '',
    // Sprint 1G — classification fields
    classification:    'client_engagement' as ProjectClassification,
    engagementType:    '' as EngagementType | '',
    portfolioCategory: '' as PortfolioCategory | '',
  });

  // Autosaved draft — coming back to /projects/new picks up where the user left off
  const draft = useFormDraft({
    formKey:   preClientId ? `project:new:${preClientId}` : 'project:new',
    value:     form,
    onRestore: setForm,
  });

  // ── Load data ──────────────────────────────────────────────────────────────

  const loadClients = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoadingData(true);
    try {
      const cls = await getClients(profile.orgId);
      setClients(cls.filter(c => c.status === 'active' || c.status === 'draft'));
    } finally {
      setLoadingData(false);
    }
  }, [profile]);

  useEffect(() => {
    if (!isLoading && user && profile) loadClients();
  }, [isLoading, user, profile, loadClients]);

  // ── Client change ──────────────────────────────────────────────────────────

  function onClientChange(clientId: string) {
    if (clientId === ADD_NEW) { setQuick('client'); return; }
    setForm(f => ({ ...f, clientId, linkedGoalIds: [], sponsorStakeholderId: '' }));
  }

  // Goals + stakeholders always follow the selected client (also after a draft restore)
  const orgId = profile?.orgId;
  useEffect(() => {
    setGoals([]);
    setStakeholders([]);
    if (!form.clientId || !orgId) return;
    let live = true;
    Promise.all([getGoals(orgId, form.clientId), getStakeholders(orgId, form.clientId)])
      .then(([g, s]) => {
        if (!live) return;
        setGoals(g.filter(g => g.status === 'active'));
        setStakeholders(s);
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [form.clientId, orgId]);

  function toggleGoal(goalId: string) {
    setForm(f => ({
      ...f,
      linkedGoalIds: f.linkedGoalIds.includes(goalId)
        ? f.linkedGoalIds.filter(id => id !== goalId)
        : [...f.linkedGoalIds, goalId],
    }));
  }

  // ── Classification change (reset conditional fields) ──────────────────────

  function onClassificationChange(cls: ProjectClassification) {
    setForm(f => ({
      ...f,
      classification:    cls,
      engagementType:    '',
      portfolioCategory: '',
    }));
  }

  // ── Validation ─────────────────────────────────────────────────────────────

  function validate(): boolean {
    const e = validateProjectCore(form, goals, isAr);
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  // ── Submit ─────────────────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    setGlobalError('');
    try {
      const client = clients.find(c => c.id === form.clientId);
      const input: CreateProjectInput = {
        name:        { ar: form.nameAr || form.nameEn, en: form.nameEn || form.nameAr },
        description: (form.descAr || form.descEn)
          ? { ar: form.descAr || form.descEn, en: form.descEn || form.descAr }
          : undefined,
        clientId:    form.clientId,
        clientName:  getName(client?.name, true),
        linkedGoalIds: form.linkedGoalIds,
        status:    form.status,
        priority:  form.priority,
        ragStatus: form.ragStatus,
        ragReason: form.ragStatus === 'red' ? form.ragReason : undefined,
        startDate: form.startDate ? new Date(form.startDate) : undefined,
        endDate:   form.endDate   ? new Date(form.endDate)   : undefined,
        projectManagerId:     form.projectManagerId     || undefined,
        sponsorStakeholderId: form.sponsorStakeholderId || undefined,
        budget: form.budget ? Number(form.budget) : undefined,
        tags:   form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        // Sprint 1G — classification payload
        source:         'manual',
        classification: form.classification,
        engagementType:    form.engagementType    || undefined,
        portfolioCategory: form.portfolioCategory || undefined,
      };
      const id = await createProject(profile!.orgId, user!.uid, input);
      void draft.clear();
      router.push(`/projects/${id}`);
    } catch {
      setGlobalError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى' : 'Save failed, please retry');
    } finally {
      setSaving(false);
    }
  }

  if (isLoading || loadingData) {
    return <AppShell pageTitle={PAGE_TITLE}><PageSkeleton kpis={0} panels={2} /></AppShell>;
  }

  // Derived
  const selectedCls = CLASSIFICATION_OPTIONS.find(c => c.value === form.classification)!;
  const clientName  = getName(clients.find(c => c.id === form.clientId)?.name, isAr);
  const hasErrors   = Object.values(errors).some(Boolean);

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        back="/projects"
        crumbs={[{ label: isAr ? 'المشاريع' : 'Projects', href: '/projects' }, { label: isAr ? 'مشروع جديد' : 'New project' }]}
        title={isAr ? 'مشروع جديد' : 'New project'}
        subtitle={isAr
          ? 'يجب أن يرتبط كل مشروع بعميل وبهدف استراتيجي واحد على الأقل.'
          : 'Every project must link to a client and a strategic goal.'}
      />

      <DraftNotice draft={draft} />

      <form onSubmit={handleSubmit}>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">

          {/* ─── Form column ─── */}
          <Stagger className="flex flex-col gap-4 min-w-0">

            {/* ─ 1: Project Classification ─ */}
            <Rise>
              <FormSection
                step={1}
                title={isAr ? 'تصنيف المشروع' : 'Project classification'}
                subtitle={isAr ? 'حدّد نوع المشروع؛ إذ يؤثر في حقول الإدخال المتاحة.' : 'Select the project type — affects available input fields.'}
              >
                <div role="radiogroup" className="grid sm:grid-cols-3 gap-3 mb-4">
                  {CLASSIFICATION_OPTIONS.map(opt => {
                    const selected = form.classification === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onClassificationChange(opt.value)}
                        className={cn(
                          'relative text-start rounded-inner border-2 p-3.5 transition-[border,background,box-shadow] duration-200 outline-none focus-visible:ring-4 focus-visible:ring-brand/15',
                          selected ? 'border-brand bg-brand-soft/60 shadow-card' : 'border-line bg-surface hover:border-line-strong',
                        )}
                      >
                        <div className="flex items-center gap-2.5 mb-2">
                          <IconTile tone={opt.tone} size={32}>{opt.icon}</IconTile>
                          <span className={cn('text-[13px] font-semibold', selected ? 'text-ink' : 'text-ink-2')}>
                            {isAr ? opt.ar : opt.en}
                          </span>
                          {selected && (
                            <span className="ms-auto grid place-items-center size-5 rounded-full bg-brand text-white">
                              <Check className="size-3" strokeWidth={3} />
                            </span>
                          )}
                        </div>
                        <p className="text-[11.5px] leading-relaxed text-ink-3">{isAr ? opt.helperAr : opt.helperEn}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Conditional: EngagementType (client_engagement only) */}
                {form.classification === 'client_engagement' && (
                  <Field label={isAr ? 'نوع التنفيذ (اختياري)' : 'Engagement type (optional)'}>
                    <Select
                      value={form.engagementType}
                      onChange={e => setForm(f => ({ ...f, engagementType: e.target.value as EngagementType | '' }))}
                    >
                      <option value="">{isAr ? '— اختر نوع التنفيذ —' : '— Select engagement type —'}</option>
                      {ENGAGEMENT_TYPE_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                      ))}
                    </Select>
                  </Field>
                )}

                {/* Conditional: PortfolioCategory (portfolio_project only) */}
                {form.classification === 'portfolio_project' && (
                  <Field label={isAr ? 'فئة المحفظة (اختياري)' : 'Portfolio category (optional)'}>
                    <Select
                      value={form.portfolioCategory}
                      onChange={e => setForm(f => ({ ...f, portfolioCategory: e.target.value as PortfolioCategory | '' }))}
                    >
                      <option value="">{isAr ? '— اختر فئة المحفظة —' : '— Select portfolio category —'}</option>
                      {PORTFOLIO_CATEGORY_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                      ))}
                    </Select>
                  </Field>
                )}
              </FormSection>
            </Rise>

            {/* ─ 2: Project Name ─ */}
            <Rise>
              <FormSection step={2} title={isAr ? 'اسم المشروع ووصفه' : 'Project name & description'}>
                <FormGrid>
                  <Field label={isAr ? 'الاسم بالعربية' : 'Arabic name'} error={errors.name}>
                    <Input invalid={!!errors.name} value={form.nameAr} dir="rtl"
                      onChange={e => setForm({ ...form, nameAr: e.target.value })}
                      placeholder="مثال: مشروع التحول الرقمي" />
                  </Field>
                  <Field label={isAr ? 'الاسم بالإنجليزية' : 'English name'}>
                    <Input value={form.nameEn} dir="ltr"
                      onChange={e => setForm({ ...form, nameEn: e.target.value })}
                      placeholder="e.g. Digital Transformation Project" />
                  </Field>
                  <Field label={isAr ? 'الوصف (بالعربية)' : 'Description (Arabic)'}>
                    <Textarea rows={3} value={form.descAr} dir="rtl"
                      onChange={e => setForm({ ...form, descAr: e.target.value })} />
                  </Field>
                  <Field label={isAr ? 'الوصف (بالإنجليزية)' : 'Description (English)'}>
                    <Textarea rows={3} value={form.descEn} dir="ltr"
                      onChange={e => setForm({ ...form, descEn: e.target.value })} />
                  </Field>
                </FormGrid>
              </FormSection>
            </Rise>

            {/* ─ 3: Client + Goal ─ */}
            <Rise>
              <FormSection
                step={3}
                title={isAr ? 'العميل والهدف الاستراتيجي' : 'Client & strategic goal'}
                subtitle={isAr ? 'لا يمكن إنشاء مشروع دون هدف مرتبط.' : 'A project cannot exist without a linked goal.'}
              >
                <Field label={isAr ? 'العميل' : 'Client'} required error={errors.clientId}>
                  <Select invalid={!!errors.clientId} value={form.clientId}
                    onChange={e => onClientChange(e.target.value)}>
                    <option value="">{isAr ? '— اختر عميلًا —' : '— Select a client —'}</option>
                    {clients.map(c => (
                      <option key={c.id} value={c.id}>{getName(c.name, isAr)}</option>
                    ))}
                    <AddNewOption isAr={isAr} label={isAr ? 'إضافة عميل جديد…' : 'Add new client…'} />
                  </Select>
                </Field>

                {form.clientId && (
                  <Field className="mt-4" label={isAr ? 'الأهداف المرتبطة' : 'Linked goals'} required error={errors.goals}>
                    {goals.length === 0 ? (
                      <Alert tone="warn" icon={<AlertTriangle className="size-4" />}>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="flex-1 min-w-[200px]">
                            {isAr
                              ? 'لا توجد أهداف نشطة لهذا العميل بعد، ويمكنك إضافة هدف هنا مباشرة.'
                              : 'No active goals for this client yet — add one right here.'}
                          </span>
                          <AddNewButton isAr={isAr} label={isAr ? 'إضافة هدف جديد' : 'Add new goal'} onClick={() => setQuick('goal')} />
                        </div>
                      </Alert>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {goals.map(g => {
                          const sel = form.linkedGoalIds.includes(g.id);
                          return (
                            <button key={g.id} type="button" aria-pressed={sel} onClick={() => toggleGoal(g.id)}
                              className={cn(
                                'inline-flex items-center gap-1.5 h-9 px-4 rounded-full border text-[12.5px] transition-colors',
                                sel ? 'bg-night border-night text-white font-medium' : 'bg-surface border-line-strong text-ink-2 hover:border-brand/50',
                              )}>
                              {sel ? <Check className="size-3.5" /> : <Target className="size-3.5 opacity-60" />}
                              {getName(g.name, isAr)}
                            </button>
                          );
                        })}
                        <AddNewButton isAr={isAr} label={isAr ? 'هدف جديد' : 'New goal'} onClick={() => setQuick('goal')} />
                      </div>
                    )}
                  </Field>
                )}
              </FormSection>
            </Rise>

            {/* ─ 4: Status & Timeline ─ */}
            <Rise>
              <FormSection step={4} title={isAr ? 'الحالة والجدول الزمني' : 'Status & timeline'}>
                <FormGrid cols={3} className="mb-4">
                  <Field label={isAr ? 'الحالة' : 'Status'}>
                    <Select value={form.status}
                      onChange={e => setForm({ ...form, status: e.target.value as ProjectStatus })}>
                      {STATUS_VALUES.map(s => <option key={s} value={s}>{PROJECT_STATUS[s][lang]}</option>)}
                    </Select>
                  </Field>
                  <Field label={isAr ? 'الأولوية' : 'Priority'}>
                    <Select value={form.priority}
                      onChange={e => setForm({ ...form, priority: e.target.value as Priority })}>
                      {PRIORITY_VALUES.map(p => <option key={p} value={p}>{PRIORITY[p][lang]}</option>)}
                    </Select>
                  </Field>
                  <Field label={isAr ? 'نسبة الإنجاز الابتدائية %' : 'Initial progress %'}>
                    <Input type="number" min={0} max={100} value={form.progressPercentage}
                      onChange={e => setForm({ ...form, progressPercentage: e.target.value })} />
                  </Field>
                </FormGrid>
                <FormGrid>
                  <Field label={isAr ? 'تاريخ البدء' : 'Start date'} required error={errors.startDate}>
                    <Input type="date" invalid={!!errors.startDate} value={form.startDate}
                      onChange={e => setForm({ ...form, startDate: e.target.value })} />
                  </Field>
                  <Field label={isAr ? 'تاريخ الانتهاء' : 'End date'} required error={errors.endDate}>
                    <Input type="date" invalid={!!errors.endDate} value={form.endDate}
                      min={form.startDate || undefined}
                      onChange={e => setForm({ ...form, endDate: e.target.value })} />
                  </Field>
                </FormGrid>
              </FormSection>
            </Rise>

            {/* ─ 5: RAG Status ─ */}
            <Rise>
              <FormSection step={5} title={isAr ? 'الحالة الصحية (RAG)' : 'Health status (RAG)'}>
                <div role="radiogroup" className="grid grid-cols-3 gap-3 mb-4">
                  {RAG_VALUES.map(r => {
                    const on = form.ragStatus === r;
                    const pick = RAG_PICK[RAG[r].tone] ?? RAG_PICK.ok;
                    return (
                      <button key={r} type="button" role="radio" aria-checked={on}
                        onClick={() => setForm({ ...form, ragStatus: r, ragReason: r !== 'red' ? '' : form.ragReason })}
                        className={cn(
                          'flex flex-col items-center gap-2 rounded-inner border-2 py-3.5 px-2 text-[12.5px] transition-colors',
                          on ? cn(pick.on, 'font-semibold') : 'border-line bg-surface text-ink-3 hover:border-line-strong',
                        )}>
                        <span className={cn('size-3.5 rounded-full', pick.dot, !on && 'opacity-50')} />
                        {RAG[r][lang]}
                      </button>
                    );
                  })}
                </div>
                {form.ragStatus === 'red' && (
                  <Field label={isAr ? 'سبب الحالة الحمراء' : 'Reason for red status'} required error={errors.ragReason}>
                    <Textarea invalid={!!errors.ragReason} rows={3}
                      value={form.ragReason}
                      onChange={e => setForm({ ...form, ragReason: e.target.value })}
                      placeholder={isAr ? 'اشرح سبب الحالة الحمراء…' : 'Explain why the project is red…'} />
                  </Field>
                )}
                {(form.ragStatus === 'amber' || form.ragStatus === 'red') && (
                  <p className="flex items-center gap-1.5 mt-3 text-[11.5px] text-ink-3">
                    <Lightbulb className="size-3.5 text-warn" />
                    {isAr
                      ? 'يمكن تحديث حالة RAG لاحقًا من داخل صفحة المشروع.'
                      : 'RAG status can be updated later from the project workspace.'}
                  </p>
                )}
              </FormSection>
            </Rise>

            {/* ─ 6: Team & Budget ─ */}
            <Rise>
              <FormSection step={6} title={isAr ? 'الفريق والميزانية' : 'Team & budget'}>
                <FormGrid>
                  <Field label={isAr ? 'مدير المشروع' : 'Project manager'}>
                    <Input value={form.projectManagerId}
                      onChange={e => setForm({ ...form, projectManagerId: e.target.value })}
                      placeholder={isAr ? 'معرّف مدير المشروع' : 'Project manager user ID'} />
                  </Field>
                  <Field label={isAr ? 'الراعي' : 'Sponsor'}>
                    <Select value={form.sponsorStakeholderId}
                      onChange={e => {
                        if (e.target.value === ADD_NEW) { setQuick('sponsor'); return; }
                        setForm({ ...form, sponsorStakeholderId: e.target.value });
                      }}>
                      <option value="">
                        {form.clientId
                          ? (isAr ? '— اختر الراعي —' : '— Select sponsor —')
                          : (isAr ? '— اختر العميل أولًا —' : '— Select a client first —')}
                      </option>
                      {stakeholders.map(s => (
                        <option key={s.id} value={s.id}>
                          {s.name}{s.isDecisionMaker ? (isAr ? ' (صاحب قرار)' : ' (decision maker)') : ''}
                        </option>
                      ))}
                      {form.clientId && (
                        <AddNewOption isAr={isAr} label={isAr ? 'إضافة راعٍ جديد…' : 'Add new sponsor…'} />
                      )}
                    </Select>
                  </Field>
                  <Field label={isAr ? 'الميزانية (مليون ريال)' : 'Budget (M SAR)'}>
                    <Input type="number" min={0} step="0.1" value={form.budget}
                      onChange={e => setForm({ ...form, budget: e.target.value })} placeholder="0" />
                  </Field>
                  <Field label={isAr ? 'الوسوم (مفصولة بفواصل)' : 'Tags (comma-separated)'}>
                    <Input value={form.tags}
                      onChange={e => setForm({ ...form, tags: e.target.value })}
                      placeholder={isAr ? 'رقمنة، بنية تحتية' : 'digital, infrastructure'} />
                  </Field>
                </FormGrid>

                {/* Global error */}
                {globalError && (
                  <Alert tone="bad" icon={<AlertTriangle className="size-4" />} className="mt-5">{globalError}</Alert>
                )}
                {hasErrors && !globalError && (
                  <Alert tone="bad" icon={<AlertTriangle className="size-4" />} className="mt-5">
                    {isAr ? 'يُرجى استكمال الحقول المطلوبة المُشار إليها أعلاه.' : 'Please complete the required fields marked above.'}
                  </Alert>
                )}

                {/* Actions */}
                <FormActions>
                  <Button type="submit" loading={saving} icon={<Check className="size-4" />}>
                    {saving
                      ? (isAr ? 'جارٍ الحفظ…' : 'Saving…')
                      : (isAr ? 'إنشاء المشروع' : 'Create project')}
                  </Button>
                  <SaveDraftButton draft={draft} />
                  <Button type="button" variant="ghost" onClick={() => router.push('/projects')}>
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </Button>
                </FormActions>
              </FormSection>
            </Rise>
          </Stagger>

          {/* ─── Sticky summary ─── */}
          <aside className="hidden lg:block lg:sticky lg:top-20 min-w-0">
            <Rise>
              <Card>
                <CardHead title={isAr ? 'ملخص المشروع' : 'Project summary'} subtitle={isAr ? 'يتحدّث أثناء التعبئة' : 'Updates as you fill in the form'} />
                <div className="rounded-inner bg-surface-2 border border-line/70 p-3.5 mb-4">
                  <div className="text-[15px] font-semibold text-ink leading-snug break-words">
                    {(isAr ? form.nameAr || form.nameEn : form.nameEn || form.nameAr) || (
                      <span className="text-ink-3 font-normal">{isAr ? 'مشروع بلا اسم' : 'Untitled project'}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    <Chip tone={selectedCls.tone} size="xs" icon={selectedCls.icon}>{isAr ? selectedCls.ar : selectedCls.en}</Chip>
                    <StatusChip map={PROJECT_STATUS} value={form.status} lang={lang} size="xs" />
                    <StatusChip map={PRIORITY} value={form.priority} lang={lang} size="xs" />
                    <StatusChip map={RAG} value={form.ragStatus} lang={lang} size="xs" />
                  </div>
                </div>

                <dl className="space-y-2.5 text-[12.5px]">
                  <SummaryRow icon={<Building2 className="size-3.5" />} label={isAr ? 'العميل' : 'Client'} value={clientName || '—'} />
                  <SummaryRow icon={<Target className="size-3.5" />} label={isAr ? 'الأهداف المرتبطة' : 'Linked goals'} value={<span className="num">{form.linkedGoalIds.length}</span>} />
                  <SummaryRow
                    icon={<CalendarDays className="size-3.5" />}
                    label={isAr ? 'المدة' : 'Duration'}
                    value={<span className="num">{form.startDate ? fmtDate(form.startDate, lang) : '—'} – {form.endDate ? fmtDate(form.endDate, lang) : '—'}</span>}
                  />
                </dl>

                <div className="mt-5 pt-4 border-t border-line">
                  <div className="text-[12px] font-medium text-ink-3 mb-2.5">{isAr ? 'متطلبات الإنشاء' : 'Required to create'}</div>
                  <ul className="space-y-2">
                    <Req done={!!(form.nameAr.trim() || form.nameEn.trim())} label={isAr ? 'اسم المشروع' : 'Project name'} />
                    <Req done={!!form.clientId} label={isAr ? 'العميل' : 'Client'} />
                    <Req done={form.linkedGoalIds.length > 0} label={isAr ? 'هدف مرتبط واحد على الأقل' : 'At least one linked goal'} />
                    <Req done={!!form.startDate && !!form.endDate} label={isAr ? 'تاريخا البدء والانتهاء' : 'Start and end dates'} />
                    {form.ragStatus === 'red' && <Req done={!!form.ragReason.trim()} label={isAr ? 'سبب الحالة الحمراء' : 'Reason for red status'} />}
                  </ul>
                </div>

                {!form.clientId && (
                  <Button type="button" variant="dashed" size="sm" className="w-full mt-5" icon={<Plus className="size-3.5" />} onClick={() => setQuick('client')}>
                    {isAr ? 'إضافة عميل جديد' : 'Add a new client'}
                  </Button>
                )}
              </Card>
            </Rise>
          </aside>
        </div>
      </form>

      {quick === 'client' && (
        <QuickClientModal
          onClose={() => setQuick(null)}
          onCreated={(id, list) => {
            setClients(list.filter(c => c.status === 'active' || c.status === 'draft'));
            setForm(f => ({ ...f, clientId: id, linkedGoalIds: [], sponsorStakeholderId: '' }));
            setErrors(e => ({ ...e, clientId: '' }));
            setQuick(null);
          }}
        />
      )}
      {quick === 'goal' && form.clientId && (
        <QuickGoalModal
          clientId={form.clientId}
          clientName={getName(clients.find(c => c.id === form.clientId)?.name, isAr)}
          stakeholders={stakeholders}
          onStakeholdersChange={setStakeholders}
          onClose={() => setQuick(null)}
          onCreated={(id, list) => {
            setGoals(list.filter(g => g.status === 'active'));
            setForm(f => ({ ...f, linkedGoalIds: [...f.linkedGoalIds, id] }));
            setErrors(e => ({ ...e, goals: '' }));
            setQuick(null);
          }}
        />
      )}
      {quick === 'sponsor' && form.clientId && (
        <QuickStakeholderModal
          clientId={form.clientId}
          clientName={getName(clients.find(c => c.id === form.clientId)?.name, isAr)}
          initialType="sponsor"
          title={isAr ? 'راعي المشروع: صاحب مصلحة جديد' : 'Project sponsor: new stakeholder'}
          onClose={() => setQuick(null)}
          onCreated={(id, list) => {
            setStakeholders(list);
            setForm(f => ({ ...f, sponsorStakeholderId: id }));
            setQuick(null);
          }}
        />
      )}
    </AppShell>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SummaryRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="inline-flex items-center gap-1.5 text-ink-3 shrink-0">{icon}{label}</dt>
      <dd className="text-ink-2 text-end min-w-0 break-words">{value}</dd>
    </div>
  );
}

function Req({ done, label }: { done: boolean; label: string }) {
  return (
    <li className={cn('flex items-center gap-2 text-[12.5px]', done ? 'text-ink' : 'text-ink-3')}>
      {done
        ? <span className="grid place-items-center size-4 rounded-full bg-ok text-white"><Check className="size-2.5" strokeWidth={3.5} /></span>
        : <Circle className="size-4 text-line-strong" />}
      {label}
    </li>
  );
}
