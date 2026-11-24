'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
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

// ─── Classification options ───────────────────────────────────────────────────

const CLASSIFICATION_OPTIONS: {
  value: ProjectClassification;
  ar: string;
  en: string;
  icon: string;
  bg: string;
  color: string;
  border: string;
  helperAr: string;
  helperEn: string;
}[] = [
  {
    value:    'client_engagement',
    ar:       'تنفيذ جهة',
    en:       'Client Engagement',
    icon:     '⚙️',
    bg:       '#fffbeb',
    color:    '#92400e',
    border:   '#fcd34d',
    helperAr: 'مشاريع التنفيذ والاستشارة والتقييم المقدَّمة لجهة عميل.',
    helperEn: 'Implementation, consulting, or assessment projects delivered for a client entity.',
  },
  {
    value:    'portfolio_project',
    ar:       'محفظة مشاريع',
    en:       'Portfolio Project',
    icon:     '📁',
    bg:       '#eff6ff',
    color:    '#1d4ed8',
    border:   '#93c5fd',
    helperAr: 'مشاريع تشغيلية أو استراتيجية تنتمي لمحفظة مشاريع المؤسسة.',
    helperEn: 'Operational or strategic projects belonging to the organization portfolio.',
  },
  {
    value:    'internal_initiative',
    ar:       'مبادرة داخلية',
    en:       'Internal Initiative',
    icon:     '🔧',
    bg:       '#f0fdf4',
    color:    '#15803d',
    border:   '#86efac',
    helperAr: 'مبادرات داخلية لتطوير المنصة أو عمل مكتب إدارة المشاريع الداخلي.',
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

// ─── Other options ────────────────────────────────────────────────────────────

const STATUS_OPTIONS: { value: ProjectStatus; ar: string; en: string }[] = [
  { value: 'planned',  ar: 'مخطط',        en: 'Planned' },
  { value: 'active',   ar: 'نشط',          en: 'Active'  },
  { value: 'on_hold',  ar: 'في الانتظار', en: 'On Hold' },
];

const PRIORITY_OPTIONS: { value: Priority; ar: string; en: string; color: string }[] = [
  { value: 'critical', ar: 'حرج',   en: 'Critical', color: '#dc2626' },
  { value: 'high',     ar: 'عالي',  en: 'High',     color: '#ea580c' },
  { value: 'medium',   ar: 'متوسط', en: 'Medium',   color: '#d97706' },
  { value: 'low',      ar: 'منخفض', en: 'Low',      color: '#64748b' },
];

const RAG_OPTIONS: { value: RAGStatus; ar: string; en: string; dot: string; color: string; bg: string }[] = [
  { value: 'green', ar: 'جيد',             en: 'Good',     dot: '🟢', color: '#15803d', bg: '#dcfce7' },
  { value: 'amber', ar: 'يحتاج انتباهاً', en: 'At Risk',  dot: '🟡', color: '#92400e', bg: '#fef3c7' },
  { value: 'red',   ar: 'حرج',             en: 'Critical', dot: '🔴', color: '#dc2626', bg: '#fee2e2' },
];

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
  const dir  = isAr ? 'rtl' : 'ltr';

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
      setGlobalError(isAr ? 'فشل الحفظ، حاول مرة أخرى' : 'Save failed, please retry');
    } finally {
      setSaving(false);
    }
  }

  if (isLoading || loadingData) return <Spinner isAr={isAr} />;

  // Derived
  const ragMeta = RAG_OPTIONS.find(r => r.value === form.ragStatus) ?? RAG_OPTIONS[0];
  const selectedCls = CLASSIFICATION_OPTIONS.find(c => c.value === form.classification)!;

  return (
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: 800, margin: '0 auto' }}>

      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <button onClick={() => router.push('/projects')} style={linkBtn}>
          ← {isAr ? 'المشاريع' : 'Projects'}
        </button>
        <h1 style={{ margin: '8px 0 4px', fontSize: 22, fontWeight: 800, color: 'var(--color-navy)' }}>
          {isAr ? 'مشروع جديد' : 'New Project'}
        </h1>
        <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
          {isAr
            ? 'كل مشروع يجب أن يرتبط بعميل وهدف استراتيجي'
            : 'Every project must link to a client and a strategic goal'}
        </p>
      </div>

      <DraftNotice draft={draft} />

      <form onSubmit={handleSubmit}>

        {/* ─ Section: Project Classification ─ */}
        <FormSection
          title={isAr ? 'تصنيف المشروع' : 'Project Classification'}
          subtitle={isAr ? 'حدد نوع المشروع — يؤثر على حقول الإدخال المتاحة' : 'Select the project type — affects available input fields'}
        >
          {/* Classification cards */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            {CLASSIFICATION_OPTIONS.map(opt => {
              const selected = form.classification === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onClassificationChange(opt.value)}
                  style={{
                    flex: '1 1 160px', padding: '11px 14px',
                    borderRadius: 10, cursor: 'pointer', textAlign: isAr ? 'right' : 'left',
                    border: `2px solid ${selected ? opt.border : 'var(--color-border, #e2e8f0)'}`,
                    background: selected ? opt.bg : '#fff',
                    transition: 'all 0.15s',
                    outline: 'none',
                  }}
                >
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4,
                    color: selected ? opt.color : '#374151',
                  }}>
                    <span style={{ fontSize: 15 }}>{opt.icon}</span>
                    <span style={{ fontSize: 13, fontWeight: selected ? 700 : 600 }}>
                      {isAr ? opt.ar : opt.en}
                    </span>
                  </div>
                  <p style={{
                    margin: 0, fontSize: 11, lineHeight: 1.5,
                    color: selected ? opt.color : '#94a3b8',
                  }}>
                    {isAr ? opt.helperAr : opt.helperEn}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Conditional: EngagementType (client_engagement only) */}
          {form.classification === 'client_engagement' && (
            <FL label={isAr ? 'نوع التنفيذ (اختياري)' : 'Engagement Type (optional)'}>
              <select
                style={inp(false)}
                value={form.engagementType}
                onChange={e => setForm(f => ({ ...f, engagementType: e.target.value as EngagementType | '' }))}
              >
                <option value="">{isAr ? '— اختر نوع التنفيذ —' : '— Select engagement type —'}</option>
                {ENGAGEMENT_TYPE_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                ))}
              </select>
            </FL>
          )}

          {/* Conditional: PortfolioCategory (portfolio_project only) */}
          {form.classification === 'portfolio_project' && (
            <FL label={isAr ? 'فئة المحفظة (اختياري)' : 'Portfolio Category (optional)'}>
              <select
                style={inp(false)}
                value={form.portfolioCategory}
                onChange={e => setForm(f => ({ ...f, portfolioCategory: e.target.value as PortfolioCategory | '' }))}
              >
                <option value="">{isAr ? '— اختر فئة المحفظة —' : '— Select portfolio category —'}</option>
                {PORTFOLIO_CATEGORY_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                ))}
              </select>
            </FL>
          )}

          {/* Active classification indicator */}
          <div style={{
            marginTop: 10, padding: '7px 12px', borderRadius: 7,
            background: selectedCls.bg,
            border: `1px solid ${selectedCls.border}`,
            fontSize: 11, color: selectedCls.color,
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <span>{selectedCls.icon}</span>
            <span>
              <strong>{isAr ? selectedCls.ar : selectedCls.en}</strong>
              {' — '}
              {isAr ? selectedCls.helperAr : selectedCls.helperEn}
            </span>
          </div>
        </FormSection>

        {/* ─ Section: Project Name ─ */}
        <FormSection title={isAr ? 'اسم المشروع' : 'Project Name'}>
          <div style={grid2}>
            <FL label={isAr ? 'بالعربية' : 'Arabic'} error={errors.name}>
              <input style={inp(!!errors.name)} value={form.nameAr} dir="rtl"
                onChange={e => setForm({ ...form, nameAr: e.target.value })}
                placeholder="مثال: مشروع التحول الرقمي" />
            </FL>
            <FL label={isAr ? 'بالإنجليزية' : 'English'}>
              <input style={inp(false)} value={form.nameEn} dir="ltr"
                onChange={e => setForm({ ...form, nameEn: e.target.value })}
                placeholder="e.g. Digital Transformation Project" />
            </FL>
          </div>
          <div style={{ ...grid2, marginTop: 12 }}>
            <FL label={isAr ? 'الوصف (عربي)' : 'Description (Arabic)'}>
              <textarea style={{ ...inp(false), height: 64, resize: 'vertical' }}
                value={form.descAr} dir="rtl"
                onChange={e => setForm({ ...form, descAr: e.target.value })} />
            </FL>
            <FL label={isAr ? 'الوصف (إنجليزي)' : 'Description (English)'}>
              <textarea style={{ ...inp(false), height: 64, resize: 'vertical' }}
                value={form.descEn} dir="ltr"
                onChange={e => setForm({ ...form, descEn: e.target.value })} />
            </FL>
          </div>
        </FormSection>

        {/* ─ Section: Client + Goal ─ */}
        <FormSection
          title={isAr ? 'العميل والهدف الاستراتيجي' : 'Client & Strategic Goal'}
          subtitle={isAr ? 'لا يمكن إنشاء مشروع بدون هدف مرتبط' : 'A project cannot exist without a linked goal'}
        >
          <FL label={isAr ? 'العميل' : 'Client'} required error={errors.clientId}>
            <select style={inp(!!errors.clientId)} value={form.clientId}
              onChange={e => onClientChange(e.target.value)}>
              <option value="">{isAr ? '— اختر عميلاً —' : '— Select a client —'}</option>
              {clients.map(c => (
                <option key={c.id} value={c.id}>{getName(c.name, isAr)}</option>
              ))}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة عميل جديد…' : 'Add new client…'} />
            </select>
          </FL>

          {form.clientId && (
            <div style={{ marginTop: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                {isAr ? 'الأهداف المرتبطة' : 'Linked Goals'}
                <span style={{ color: '#dc2626' }}> *</span>
              </label>
              {goals.length === 0 ? (
                <div style={{
                  padding: '10px 14px', background: '#fef3c7', borderRadius: 8, fontSize: 13, color: '#92400e',
                  display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
                }}>
                  <span>
                    ⚠️ {isAr
                      ? 'لا توجد أهداف نشطة لهذا العميل بعد — أضف هدفاً هنا مباشرة.'
                      : 'No active goals for this client yet — add one right here.'}
                  </span>
                  <AddNewButton isAr={isAr} label={isAr ? 'إضافة هدف جديد' : 'Add new goal'} onClick={() => setQuick('goal')} />
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {goals.map(g => {
                    const sel = form.linkedGoalIds.includes(g.id);
                    return (
                      <button key={g.id} type="button" onClick={() => toggleGoal(g.id)} style={{
                        padding: '6px 14px', fontSize: 12, borderRadius: 20, cursor: 'pointer',
                        border: `2px solid ${sel ? 'var(--color-navy)' : 'var(--color-border)'}`,
                        background: sel ? 'var(--color-navy)' : '#fff',
                        color: sel ? '#fff' : '#374151', fontWeight: sel ? 700 : 400,
                        transition: 'all 0.15s',
                      }}>
                        {sel ? '✓ ' : ''}{getName(g.name, isAr)}
                      </button>
                    );
                  })}
                  <AddNewButton isAr={isAr} label={isAr ? 'هدف جديد' : 'New goal'} onClick={() => setQuick('goal')} />
                </div>
              )}
              {errors.goals && <p style={{ color: '#dc2626', fontSize: 12, margin: '4px 0 0' }}>{errors.goals}</p>}
            </div>
          )}
        </FormSection>

        {/* ─ Section: Status & Timeline ─ */}
        <FormSection title={isAr ? 'الحالة والجدول الزمني' : 'Status & Timeline'}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
            <FL label={isAr ? 'الحالة' : 'Status'}>
              <select style={inp(false)} value={form.status}
                onChange={e => setForm({ ...form, status: e.target.value as ProjectStatus })}>
                {STATUS_OPTIONS.map(s => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
              </select>
            </FL>
            <FL label={isAr ? 'الأولوية' : 'Priority'}>
              <select style={inp(false)} value={form.priority}
                onChange={e => setForm({ ...form, priority: e.target.value as Priority })}>
                {PRIORITY_OPTIONS.map(p => <option key={p.value} value={p.value}>{isAr ? p.ar : p.en}</option>)}
              </select>
            </FL>
            <FL label={isAr ? 'التقدم الابتدائي %' : 'Initial Progress %'}>
              <input type="number" min={0} max={100} style={inp(false)} value={form.progressPercentage}
                onChange={e => setForm({ ...form, progressPercentage: e.target.value })} />
            </FL>
          </div>
          <div style={grid2}>
            <FL label={isAr ? 'تاريخ البدء' : 'Start Date'} required error={errors.startDate}>
              <input type="date" style={inp(!!errors.startDate)} value={form.startDate}
                onChange={e => setForm({ ...form, startDate: e.target.value })} />
            </FL>
            <FL label={isAr ? 'تاريخ الانتهاء' : 'End Date'} required error={errors.endDate}>
              <input type="date" style={inp(!!errors.endDate)} value={form.endDate}
                min={form.startDate || undefined}
                onChange={e => setForm({ ...form, endDate: e.target.value })} />
            </FL>
          </div>
        </FormSection>

        {/* ─ Section: RAG Status ─ */}
        <FormSection title={isAr ? 'حالة الصحة (RAG)' : 'Health Status (RAG)'}>
          <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
            {RAG_OPTIONS.map(r => (
              <button key={r.value} type="button"
                onClick={() => setForm({ ...form, ragStatus: r.value, ragReason: r.value !== 'red' ? '' : form.ragReason })}
                style={{
                  flex: 1, padding: '10px 8px', borderRadius: 8, cursor: 'pointer',
                  border: `2px solid ${form.ragStatus === r.value ? r.color : 'var(--color-border)'}`,
                  background: form.ragStatus === r.value ? r.bg : '#fff',
                  color: form.ragStatus === r.value ? r.color : '#94a3b8',
                  fontWeight: form.ragStatus === r.value ? 700 : 400,
                  fontSize: 12, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                }}>
                <span style={{ fontSize: 20 }}>{r.dot}</span>
                {isAr ? r.ar : r.en}
              </button>
            ))}
          </div>
          {form.ragStatus === 'red' && (
            <FL label={isAr ? 'سبب الحالة الحمراء' : 'Reason for Red Status'} required error={errors.ragReason}>
              <textarea style={{ ...inp(!!errors.ragReason), height: 72, resize: 'vertical' }}
                value={form.ragReason}
                onChange={e => setForm({ ...form, ragReason: e.target.value })}
                placeholder={isAr ? 'اشرح سبب الحالة الحمراء...' : 'Explain why the project is red...'} />
            </FL>
          )}
          {(form.ragStatus === 'amber' || form.ragStatus === 'red') && (
            <p style={{ margin: '6px 0 0', fontSize: 11, color: ragMeta.color }}>
              💡 {isAr
                ? 'يمكن تحديث حالة الـ RAG لاحقاً من داخل صفحة المشروع'
                : 'RAG status can be updated later from the project workspace'}
            </p>
          )}
        </FormSection>

        {/* ─ Section: Team & Budget ─ */}
        <FormSection title={isAr ? 'الفريق والميزانية' : 'Team & Budget'}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
            <FL label={isAr ? 'مدير المشروع' : 'Project Manager'}>
              <input style={inp(false)} value={form.projectManagerId}
                onChange={e => setForm({ ...form, projectManagerId: e.target.value })}
                placeholder={isAr ? 'معرّف مدير المشروع' : 'Project manager user ID'} />
            </FL>
            <FL label={isAr ? 'الراعي' : 'Sponsor'}>
              <select style={inp(false)} value={form.sponsorStakeholderId}
                onChange={e => {
                  if (e.target.value === ADD_NEW) { setQuick('sponsor'); return; }
                  setForm({ ...form, sponsorStakeholderId: e.target.value });
                }}>
                <option value="">
                  {form.clientId
                    ? (isAr ? '— اختر الراعي —' : '— Select sponsor —')
                    : (isAr ? '— اختر العميل أولاً —' : '— Select a client first —')}
                </option>
                {stakeholders.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}{s.isDecisionMaker ? ' ⭐' : ''}
                  </option>
                ))}
                {form.clientId && (
                  <AddNewOption isAr={isAr} label={isAr ? 'إضافة راعٍ جديد…' : 'Add new sponsor…'} />
                )}
              </select>
            </FL>
          </div>
          <div style={grid2}>
            <FL label={isAr ? 'الميزانية (مليون ريال)' : 'Budget (M SAR)'}>
              <input type="number" min={0} step="0.1" style={inp(false)} value={form.budget}
                onChange={e => setForm({ ...form, budget: e.target.value })} placeholder="0" />
            </FL>
            <FL label={isAr ? 'التصنيفات (فاصلة)' : 'Tags (comma-separated)'}>
              <input style={inp(false)} value={form.tags}
                onChange={e => setForm({ ...form, tags: e.target.value })}
                placeholder={isAr ? 'رقمنة، بنية تحتية' : 'digital, infrastructure'} />
            </FL>
          </div>
        </FormSection>

        {/* Global error */}
        {globalError && (
          <div style={{ padding: '10px 14px', background: '#fef2f2', borderRadius: 8, fontSize: 13, color: '#dc2626', marginBottom: 16 }}>
            {globalError}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 12, paddingTop: 4, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="submit" disabled={saving} style={{ ...btnPri, opacity: saving ? 0.6 : 1 }}>
            {saving
              ? (isAr ? '⏳ جار الحفظ...' : '⏳ Saving...')
              : (isAr ? '✓ إنشاء المشروع' : '✓ Create Project')}
          </button>
          <SaveDraftButton draft={draft} />
          <button type="button" onClick={() => router.push('/projects')} style={btnSec}>
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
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
          title={isAr ? 'راعي المشروع — صاحب مصلحة جديد' : 'Project sponsor — new stakeholder'}
          onClose={() => setQuick(null)}
          onCreated={(id, list) => {
            setStakeholders(list);
            setForm(f => ({ ...f, sponsorStakeholderId: id }));
            setQuick(null);
          }}
        />
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function FormSection({ title, subtitle, children }: {
  title: string; subtitle?: string; children: React.ReactNode;
}) {
  return (
    <div style={{
      background:   'var(--color-bg-card, #fff)',
      border:       '1px solid var(--color-border, #e2e8f0)',
      borderRadius: 12, padding: 18, marginBottom: 14,
      boxShadow:    '0 1px 4px rgba(15,31,61,0.06)',
    }}>
      <div style={{ marginBottom: 14 }}>
        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--color-navy)' }}>{title}</h3>
        {subtitle && <p style={{ margin: '3px 0 0', fontSize: 11, color: '#94a3b8' }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function FL({ label, children, required, error }: {
  label: string; children: React.ReactNode; required?: boolean; error?: string;
}) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 5 }}>
        {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
      </label>
      {children}
      {error && <p style={{ color: '#dc2626', fontSize: 11, margin: '3px 0 0' }}>{error}</p>}
    </div>
  );
}

function Spinner({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <span style={{ color: '#94a3b8' }}>{isAr ? 'جار التحميل...' : 'Loading...'}</span>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const grid2: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 };

const inp = (hasErr: boolean): React.CSSProperties => ({
  width: '100%', padding: '8px 10px', fontSize: 13,
  border: `1px solid ${hasErr ? '#dc2626' : 'var(--color-border, #e2e8f0)'}`,
  borderRadius: 7, background: '#fff', color: 'var(--color-navy, #0f1f3d)',
  outline: 'none', boxSizing: 'border-box',
});

const btnPri: React.CSSProperties = {
  padding: '10px 22px', fontSize: 13, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};

const btnSec: React.CSSProperties = {
  padding: '10px 22px', fontSize: 13, fontWeight: 500,
  background: 'transparent', color: 'var(--color-navy, #0f1f3d)',
  border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 8, cursor: 'pointer',
};

const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  color: '#64748b', fontSize: 13, padding: 0,
};

const linkBtnInline: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  fontSize: 12, padding: 0,
};
