'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  getClient, getStakeholders, createStakeholder, updateStakeholder, removeStakeholder,
  updateClient,
  type CreateStakeholderInput, type UpdateStakeholderInput, type UpdateClientInput,
} from '@/lib/services/clientService';
import { getGoals } from '@/lib/services/goalService';
import { getProjectsByClient } from '@/lib/services/projectService';
import type {
  Client, Stakeholder, ClientGoal, Project,
  ClientStatus, ClientType, ClientSector, RAGStatus,
  StakeholderType, StakeholderAuthorityLevel,
  CommunicationPreference,
} from '@/lib/types';
import { validateStakeholder, validateClient } from '@/lib/validation/forms';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';

// ─── Tab type ─────────────────────────────────────────────────────────────────

type Tab = 'overview' | 'stakeholders' | 'goals' | 'projects';

// ─── Constants ────────────────────────────────────────────────────────────────

const RAG_META: Record<RAGStatus, { bg: string; color: string; ar: string; en: string; dot: string }> = {
  green: { bg: '#dcfce7', color: '#15803d', ar: 'جيد',             en: 'Good',     dot: '🟢' },
  amber: { bg: '#fef3c7', color: '#92400e', ar: 'يحتاج انتباهاً', en: 'At Risk',  dot: '🟡' },
  red:   { bg: '#fee2e2', color: '#dc2626', ar: 'حرج',             en: 'Critical', dot: '🔴' },
};

const PROJECT_STATUS_META: Record<string, { ar: string; en: string; bg: string; color: string }> = {
  planned:   { ar: 'مخطط',        en: 'Planned',   bg: '#f1f5f9', color: '#475569' },
  active:    { ar: 'نشط',         en: 'Active',    bg: '#dcfce7', color: '#15803d' },
  on_hold:   { ar: 'في الانتظار', en: 'On Hold',   bg: '#fef3c7', color: '#92400e' },
  delayed:   { ar: 'متأخر',       en: 'Delayed',   bg: '#fee2e2', color: '#dc2626' },
  completed: { ar: 'مكتمل',       en: 'Completed', bg: '#dbeafe', color: '#1d4ed8' },
  cancelled: { ar: 'ملغى',        en: 'Cancelled', bg: '#f1f5f9', color: '#94a3b8' },
};

const GOAL_PRIORITY_META: Record<string, { ar: string; en: string; color: string }> = {
  critical: { ar: 'حرج',   en: 'Critical', color: '#dc2626' },
  high:     { ar: 'عالي',  en: 'High',     color: '#ea580c' },
  medium:   { ar: 'متوسط', en: 'Medium',   color: '#d97706' },
  low:      { ar: 'منخفض', en: 'Low',      color: '#64748b' },
};

const STAKEHOLDER_TYPE_META: Record<string, { ar: string; en: string; bg: string; color: string }> = {
  decision_maker:   { ar: 'صاحب قرار',    en: 'Decision Maker',   bg: '#fef3c7', color: '#92400e' },
  sponsor:          { ar: 'راعي',          en: 'Sponsor',          bg: '#ede9fe', color: '#6d28d9' },
  technical_contact:{ ar: 'جهة تقنية',    en: 'Technical Contact', bg: '#dbeafe', color: '#1d4ed8' },
  reviewer:         { ar: 'مراجع',         en: 'Reviewer',         bg: '#f1f5f9', color: '#475569' },
  other:            { ar: 'أخرى',          en: 'Other',            bg: '#f1f5f9', color: '#94a3b8' },
};

const TYPE_LABELS: Record<string, { ar: string; en: string }> = {
  government: { ar: 'حكومي', en: 'Government' },
  semi_gov:   { ar: 'شبه حكومي', en: 'Semi-Gov' },
  semi_government: { ar: 'شبه حكومي', en: 'Semi-Gov' },
  private:    { ar: 'خاص', en: 'Private' },
  internal:   { ar: 'داخلي', en: 'Internal' },
  ngo:        { ar: 'منظمة', en: 'NGO' },
  other:      { ar: 'أخرى', en: 'Other' },
};

const SECTOR_LABELS: Record<string, { ar: string; en: string }> = {
  government: { ar: 'حكومي', en: 'Government' },
  semi_government: { ar: 'شبه حكومي', en: 'Semi-Gov' },
  healthcare: { ar: 'الرعاية الصحية', en: 'Healthcare' },
  education:  { ar: 'التعليم', en: 'Education' },
  finance:    { ar: 'المالية', en: 'Finance' },
  technology: { ar: 'التقنية', en: 'Technology' },
  energy:     { ar: 'الطاقة', en: 'Energy' },
  infrastructure: { ar: 'البنية التحتية', en: 'Infrastructure' },
  private:    { ar: 'خاص', en: 'Private' },
  health:     { ar: 'الصحة', en: 'Health' },
  other:      { ar: 'أخرى', en: 'Other' },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getName(v: string | { ar: string; en: string } | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

function getLabelText(map: Record<string, { ar: string; en: string }>, key: string, isAr: boolean): string {
  return map[key]?.[isAr ? 'ar' : 'en'] ?? key;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Client360Page() {
  const params   = useParams();
  const router   = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const clientId = params.clientId as string;
  const isAr     = locale === 'ar';
  const dir      = isAr ? 'rtl' : 'ltr';

  // ── Core state ──────────────────────────────────────────────────────────
  const [client,       setClient]       = useState<Client | null>(null);
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [goals,        setGoals]        = useState<ClientGoal[]>([]);
  const [projects,     setProjects]     = useState<Project[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [tab,          setTab]          = useState<Tab>('overview');

  // ── Stakeholder form ────────────────────────────────────────────────────
  const [showSHForm,  setShowSHForm]  = useState(false);
  const [shForm,      setShForm]      = useState<CreateStakeholderInput>({
    name: '', role: '', email: '', phone: '',
    stakeholderType:  'other',
    authorityLevel:   'medium',
    communicationPreference: { channel: 'email', frequency: 'monthly' },
    isDecisionMaker:  false,
  });
  const [shSaving, setShSaving]   = useState(false);
  const [shError,  setShError]    = useState('');

  // Edit stakeholder state
  const [editingSH,    setEditingSH]    = useState<Stakeholder | null>(null);
  const [shEditForm,   setShEditForm]   = useState<UpdateStakeholderInput>({});
  const [shEditSaving, setShEditSaving] = useState(false);
  const [shEditError,  setShEditError]  = useState('');

  // ── Edit client form ────────────────────────────────────────────────────
  const [showEdit,   setShowEdit]   = useState(false);
  const [editForm,   setEditForm]   = useState<UpdateClientInput>({});
  const [editSaving, setEditSaving] = useState(false);
  const [editError,  setEditError]  = useState('');

  // ── Drafts ──────────────────────────────────────────────────────────────
  const shDraft = useFormDraft<CreateStakeholderInput>({
    formKey:   `stakeholder:new:${clientId}`,
    value:     shForm,
    onRestore: setShForm,
    open:      showSHForm,
    onFound:   () => { setTab('stakeholders'); setShowSHForm(true); },
  });
  const shEditDraft = useFormDraft<UpdateStakeholderInput>({
    formKey:   editingSH ? `stakeholder:edit:${clientId}:${editingSH.id}` : null,
    value:     shEditForm,
    onRestore: setShEditForm,
  });

  // ── Load ────────────────────────────────────────────────────────────────

  const loadAll = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError('');
    try {
      const [c, s, g, p] = await Promise.all([
        getClient(profile.orgId, clientId),
        getStakeholders(profile.orgId, clientId),
        getGoals(profile.orgId, clientId),
        getProjectsByClient(profile.orgId, clientId),
      ]);
      if (!c) { setError(isAr ? 'العميل غير موجود' : 'Client not found'); return; }
      setClient(c);
      setStakeholders(s);
      setGoals(g);
      setProjects(p);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [profile, clientId, isAr]);

  useEffect(() => {
    if (!isLoading && user && profile) loadAll();
  }, [isLoading, user, profile, loadAll]);

  // ── Stakeholder handlers ────────────────────────────────────────────────

  async function handleAddStakeholder(e: React.FormEvent) {
    e.preventDefault();
    setShError('');
    const shErr = validateStakeholder(shForm, isAr);
    if (shErr) { setShError(shErr); return; }
    setShSaving(true);
    try {
      await createStakeholder(profile!.orgId, clientId, shForm);
      void shDraft.clear();
      setShowSHForm(false);
      setShForm({ name: '', role: '', email: '', phone: '',
        stakeholderType: 'other', authorityLevel: 'medium',
        communicationPreference: { channel: 'email', frequency: 'monthly' },
        isDecisionMaker: false });
      const s = await getStakeholders(profile!.orgId, clientId);
      setStakeholders(s);
    } catch { setShError(isAr ? 'فشل الحفظ' : 'Save failed'); }
    finally { setShSaving(false); }
  }

  function openEditSH(s: Stakeholder) {
    setEditingSH(s);
    setShEditForm({
      name:  s.name, role: s.role, email: s.email, phone: s.phone ?? '',
      stakeholderType:  s.stakeholderType,
      authorityLevel:   s.authorityLevel,
      communicationPreference: s.communicationPreference ?? { channel: 'email', frequency: 'monthly' },
      isDecisionMaker:  s.isDecisionMaker,
      isActive:         s.isActive,
    });
    setShEditError('');
  }

  async function handleEditStakeholder(e: React.FormEvent) {
    e.preventDefault();
    setShEditError('');
    if (!shEditForm.name?.trim()) { setShEditError(isAr ? 'الاسم مطلوب' : 'Name is required'); return; }
    if (!shEditForm.role?.trim()) { setShEditError(isAr ? 'المسمى مطلوب' : 'Role is required'); return; }
    if (shEditForm.isDecisionMaker && shEditForm.authorityLevel === 'low') {
      setShEditError(isAr ? 'صاحب القرار لا يمكن أن يكون مستوى صلاحيته منخفضاً' : 'Decision makers cannot have low authority'); return;
    }
    setShEditSaving(true);
    try {
      await updateStakeholder(profile!.orgId, clientId, editingSH!.id, shEditForm);
      void shEditDraft.clear();
      setEditingSH(null);
      const s = await getStakeholders(profile!.orgId, clientId);
      setStakeholders(s);
    } catch { setShEditError(isAr ? 'فشل الحفظ' : 'Save failed'); }
    finally { setShEditSaving(false); }
  }

  async function handleDeactivateStakeholder(id: string) {
    if (!confirm(isAr ? 'هل تريد إلغاء تفعيل هذا الشخص؟' : 'Deactivate this stakeholder?')) return;
    await removeStakeholder(profile!.orgId, clientId, id);
    setStakeholders(s => s.filter(x => x.id !== id));
  }

  // ── Edit handlers ────────────────────────────────────────────────────────

  function openEdit() {
    if (!client) return;
    setEditForm({
      name: client.name, type: client.type, sector: client.sector,
      status: client.status, relationshipHealth: client.relationshipHealth,
      strategicPriorities: client.strategicPriorities,
      painPoints: client.painPoints, successCriteria: client.successCriteria,
      website: client.website,
    });
    setEditError('');
    setShowEdit(true);
  }

  const editDraft = useFormDraft<UpdateClientInput>({
    formKey:   client ? `client:edit:${clientId}` : null,
    value:     editForm,
    onRestore: setEditForm,
    open:      showEdit,
    onFound:   openEdit,
  });

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    const nameErr = validateClient({ name: editForm.name ?? { ar: '', en: '' } }, isAr);
    if (nameErr) { setEditError(nameErr); return; }
    setEditSaving(true);
    try {
      await updateClient(profile!.orgId, clientId, user!.uid, editForm);
      void editDraft.clear();
      const updated = await getClient(profile!.orgId, clientId);
      if (updated) setClient(updated);
      setShowEdit(false);
    } catch { setEditError(isAr ? 'فشل الحفظ' : 'Save failed'); }
    finally { setEditSaving(false); }
  }

  // ── Guards ────────────────────────────────────────────────────────────────

  if (isLoading || loading) return <Spinner isAr={isAr} />;

  if (error) return (
    <div dir={dir} style={{ padding: 40, textAlign: 'center', color: '#dc2626' }}>
      <p>{error}</p>
      <button onClick={() => router.push('/clients')} style={{ marginTop: 16, ...btnSec }}>
        {isAr ? '← العملاء' : '← Clients'}
      </button>
    </div>
  );

  if (!client) return null;

  // ── Derived values ────────────────────────────────────────────────────────

  const rag           = RAG_META[client.relationshipHealth] ?? RAG_META.green;
  const activeProjects = projects.filter(p => p.status === 'active').length;
  const pendingDecisions = client.pendingDecisionsCount ?? 0;
  const goalsWithoutProjects = goals.filter(g => g.status === 'active' && (!g.linkedProjectIds || g.linkedProjectIds.length === 0));

  const TABS: { id: Tab; ar: string; en: string; badge?: number }[] = [
    { id: 'overview',     ar: 'نظرة عامة',       en: 'Overview' },
    { id: 'stakeholders', ar: `أصحاب المصلحة`,   en: `Stakeholders`, badge: stakeholders.length },
    { id: 'goals',        ar: `الأهداف`,          en: `Goals`,        badge: goals.length },
    { id: 'projects',     ar: `المشاريع`,          en: `Projects`,     badge: projects.length },
  ];

  return (
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: 1100, margin: '0 auto' }}>

      {/* ─ Breadcrumb ─ */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <button onClick={() => router.push('/clients')} style={{ ...btnSec, fontSize: 12 }}>
          ← {isAr ? 'العملاء' : 'Clients'}
        </button>
        <button onClick={openEdit} style={{ ...btnSec, fontSize: 12 }}>
          ✏️ {isAr ? 'تعديل' : 'Edit'}
        </button>
      </div>

      {/* ─ Edit form ─ */}
      {showEdit && (
        <EditForm isAr={isAr} form={editForm} setForm={setEditForm}
          error={editError} saving={editSaving} draft={editDraft}
          onSubmit={handleEditSave}
          onCancel={() => { setShowEdit(false); setEditError(''); }} />
      )}

      {/* ─ Header card ─ */}
      <div style={{ ...card, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>

          {/* Client identity */}
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--color-navy)' }}>
                {getName(client.name, isAr)}
              </h1>
              {/* Type */}
              <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: '#0f1f3d', color: '#fff' }}>
                {getLabelText(TYPE_LABELS, client.type, isAr)}
              </span>
              {/* Status */}
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
                background: client.status === 'active' ? '#dcfce7' : '#f1f5f9',
                color: client.status === 'active' ? '#15803d' : '#64748b',
              }}>
                {client.status === 'active' ? (isAr ? 'نشط' : 'Active') :
                 client.status === 'draft'  ? (isAr ? 'مسودة' : 'Draft') :
                 client.status === 'on_hold'? (isAr ? 'موقوف' : 'On Hold') :
                                              (isAr ? 'مؤرشف' : 'Archived')}
              </span>
            </div>

            {/* Sector + secondary name */}
            <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#64748b' }}>
              <span>🏢 {getLabelText(SECTOR_LABELS, client.sector, isAr)}</span>
              {getName(client.name, !isAr) && (
                <span style={{ color: '#94a3b8' }}>{getName(client.name, !isAr)}</span>
              )}
            </div>
          </div>

          {/* Right: RAG + quick actions */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
            {/* RAG badge */}
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '6px 14px', borderRadius: 8, fontWeight: 700, fontSize: 13,
              background: rag.bg, color: rag.color,
              border: `1.5px solid ${rag.color}40`,
            }}>
              <span style={{ fontSize: 18 }}>{rag.dot}</span>
              {isAr ? rag.ar : rag.en}
            </div>

            {/* Quick actions */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <QuickAction
                label={isAr ? '+ مصلحة' : '+ Stakeholder'}
                onClick={() => { setTab('stakeholders'); setShowSHForm(true); }}
              />
              <QuickAction
                label={isAr ? '+ هدف' : '+ Goal'}
                onClick={() => router.push(`/clients/${clientId}/goals`)}
              />
              <QuickAction
                label={isAr ? '+ مشروع' : '+ Project'}
                onClick={() => router.push(`/projects/new?clientId=${clientId}`)}
                primary
              />
              <QuickAction
                label={isAr ? '📄 تقرير' : '📄 Report'}
                onClick={() => router.push(`/clients/${clientId}/reports/new`)}
              />
            </div>
          </div>
        </div>

        {/* Summary metrics row */}
        <div style={{ display: 'flex', gap: 0, marginTop: 16, borderTop: '1px solid var(--color-border)', paddingTop: 14 }}>
          <SummaryMetric label={isAr ? 'الأهداف' : 'Goals'} value={goals.length} />
          <SummaryMetric label={isAr ? 'المشاريع النشطة' : 'Active Projects'} value={activeProjects}
            alert={projects.filter(p => p.ragStatus === 'red').length > 0} />
          <SummaryMetric
            label={isAr ? 'قرارات مطلوبة ⚡' : 'Decisions Required ⚡'}
            value={pendingDecisions}
            alert={pendingDecisions > 0}
          />
          <SummaryMetric
            label={isAr ? 'تسليمات مفتوحة' : 'Open Deliverables'}
            value={'—'}
            muted
          />
        </div>
      </div>

      {/* ─ Tab nav ─ */}
      <div style={{ display: 'flex', gap: 2, borderBottom: '2px solid var(--color-border)', marginBottom: 20 }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            padding: '8px 18px', fontSize: 13,
            fontWeight: tab === t.id ? 700 : 400,
            border: 'none', background: 'transparent', cursor: 'pointer',
            color: tab === t.id ? 'var(--color-navy)' : '#94a3b8',
            borderBottom: tab === t.id ? '2px solid var(--color-gold, #c9983a)' : '2px solid transparent',
            marginBottom: -2,
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            {isAr ? t.ar : t.en}
            {t.badge !== undefined && t.badge > 0 && (
              <span style={{
                fontSize: 10, padding: '1px 6px', borderRadius: 10,
                background: tab === t.id ? 'var(--color-gold, #c9983a)' : '#e2e8f4',
                color: tab === t.id ? '#fff' : '#64748b', fontWeight: 700,
              }}>{t.badge}</span>
            )}
          </button>
        ))}
      </div>

      {/* ─ Tab content ─ */}
      {tab === 'overview' && (
        <OverviewTab
          client={client} goals={goals} projects={projects} isAr={isAr}
          goalsWithoutProjects={goalsWithoutProjects.length}
        />
      )}

      {tab === 'stakeholders' && (
        <StakeholdersTab
          stakeholders={stakeholders} isAr={isAr}
          showForm={showSHForm} setShowForm={setShowSHForm}
          form={shForm} setForm={setShForm}
          saving={shSaving} error={shError}
          onSubmit={handleAddStakeholder}
          addDraft={shDraft} editDraft={shEditDraft}
          onDeactivate={handleDeactivateStakeholder}
          editingSH={editingSH}
          editForm={shEditForm} setEditForm={setShEditForm}
          editSaving={shEditSaving} editError={shEditError}
          onOpenEdit={openEditSH}
          onEditSubmit={handleEditStakeholder}
          onCancelEdit={() => { setEditingSH(null); setShEditError(''); }}
        />
      )}

      {tab === 'goals' && (
        <GoalsTab
          goals={goals} isAr={isAr} clientId={clientId}
          onManage={() => router.push(`/clients/${clientId}/goals`)}
        />
      )}

      {tab === 'projects' && (
        <ProjectsTab
          projects={projects} goals={goals} isAr={isAr}
          clientId={clientId}
          onNewProject={() => router.push(`/projects/new?clientId=${clientId}`)}
          onOpenProject={(id) => router.push(`/projects/${id}`)}
        />
      )}
    </div>
  );
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({ client, goals, projects, isAr, goalsWithoutProjects }: {
  client: Client; goals: ClientGoal[]; projects: Project[];
  isAr: boolean; goalsWithoutProjects: number;
}) {
  function renderList(items: { ar: string; en: string }[] | string[], emptyMsg: string, accent: string) {
    const texts = items.map((x: any) =>
      typeof x === 'string' ? x : (isAr ? x.ar : x.en)
    ).filter(Boolean);

    if (texts.length === 0) return (
      <p style={{ color: '#94a3b8', fontSize: 13, margin: 0, fontStyle: 'italic' }}>{emptyMsg}</p>
    );
    return (
      <ul style={{ margin: 0, paddingInlineStart: 0, listStyle: 'none' }}>
        {texts.map((item, i) => (
          <li key={i} style={{ display: 'flex', gap: 8, marginBottom: 6, fontSize: 13, color: '#374151', alignItems: 'flex-start' }}>
            <span style={{ color: accent, fontWeight: 700, flexShrink: 0 }}>›</span>
            {item}
          </li>
        ))}
      </ul>
    );
  }

  const activeGoals   = goals.filter(g => g.status === 'active').length;
  const avgProgress   = goals.length
    ? Math.round(goals.reduce((a, b) => a + (b.progressPercentage ?? 0), 0) / goals.length)
    : 0;

  return (
    <div>
      {/* Warning if goals without projects */}
      {goalsWithoutProjects > 0 && (
        <div style={{
          display: 'flex', gap: 10, alignItems: 'center',
          padding: '10px 16px', marginBottom: 16,
          background: '#fef3c7', borderRadius: 8, fontSize: 13, color: '#92400e',
          border: '1px solid #fbbf24',
        }}>
          <span>⚠️</span>
          <span>
            {isAr
              ? `${goalsWithoutProjects} هدف نشط بدون مشاريع مرتبطة`
              : `${goalsWithoutProjects} active goal(s) have no linked projects`}
          </span>
        </div>
      )}

      {/* Goals progress summary */}
      {goals.length > 0 && (
        <div style={{ ...card, marginBottom: 16, padding: '14px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-navy)' }}>
              {isAr ? 'متوسط تحقق الأهداف' : 'Average Goals Progress'}
            </span>
            <span style={{
              fontSize: 16, fontWeight: 800,
              color: avgProgress >= 70 ? '#15803d' : avgProgress >= 40 ? '#d97706' : '#dc2626',
            }}>
              {avgProgress}%
            </span>
          </div>
          <div style={{ height: 8, background: '#e2e8f4', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{
              height: '100%', borderRadius: 4,
              background: avgProgress >= 70 ? '#15803d' : avgProgress >= 40 ? '#d97706' : '#dc2626',
              width: `${avgProgress}%`, transition: 'width 0.4s',
            }} />
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 11, color: '#94a3b8' }}>
            {isAr ? `${activeGoals} هدف نشط من أصل ${goals.length}` : `${activeGoals} active of ${goals.length} goals`}
          </p>
        </div>
      )}

      {/* Priorities / Pain Points / Success Criteria */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
        <SectionCard title={isAr ? 'الأولويات الاستراتيجية' : 'Strategic Priorities'} accent="#c9983a" icon="🎯">
          {renderList(client.strategicPriorities ?? [], isAr ? 'لم تُضَف أولويات بعد' : 'No priorities added yet', '#c9983a')}
        </SectionCard>
        <SectionCard title={isAr ? 'نقاط الألم' : 'Pain Points'} accent="#dc2626" icon="⚡">
          {renderList(client.painPoints ?? [], isAr ? 'لم تُضَف نقاط ألم بعد' : 'No pain points added yet', '#dc2626')}
        </SectionCard>
        <SectionCard title={isAr ? 'معايير النجاح' : 'Success Criteria'} accent="#15803d" icon="✓">
          {renderList(client.successCriteria ?? [], isAr ? 'لم تُضَف معايير بعد' : 'No criteria added yet', '#15803d')}
        </SectionCard>
      </div>

      {/* Additional info */}
      {(client.website || client.notes) && (
        <div style={{ ...card, marginTop: 14, padding: '12px 16px' }}>
          {client.website && (
            <p style={{ margin: 0, fontSize: 13 }}>
              🌐 <a href={client.website} target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>
                {client.website}
              </a>
            </p>
          )}
          {client.notes && (
            <p style={{ margin: client.website ? '6px 0 0' : 0, fontSize: 13, color: '#374151' }}>{client.notes}</p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Stakeholders Tab ─────────────────────────────────────────────────────────

const SH_TYPE_OPTIONS: { value: StakeholderType; ar: string; en: string }[] = [
  { value: 'decision_maker',    ar: 'صاحب قرار',   en: 'Decision Maker' },
  { value: 'sponsor',           ar: 'راعي',         en: 'Sponsor' },
  { value: 'technical_contact', ar: 'جهة تقنية',   en: 'Technical Contact' },
  { value: 'reviewer',          ar: 'مراجع',        en: 'Reviewer' },
  { value: 'other',             ar: 'أخرى',         en: 'Other' },
];

const AUTH_OPTIONS: { value: StakeholderAuthorityLevel; ar: string; en: string }[] = [
  { value: 'high',   ar: 'عالي',   en: 'High' },
  { value: 'medium', ar: 'متوسط', en: 'Medium' },
  { value: 'low',    ar: 'منخفض', en: 'Low' },
];

const AUTH_LEVEL_META: Record<string, { ar: string; en: string; bg: string; color: string }> = {
  high:   { ar: 'صلاحية عالية',   en: 'High Authority',   bg: '#dcfce7', color: '#15803d' },
  medium: { ar: 'صلاحية متوسطة', en: 'Medium Authority', bg: '#dbeafe', color: '#1d4ed8' },
  low:    { ar: 'صلاحية منخفضة', en: 'Low Authority',    bg: '#f1f5f9', color: '#64748b' },
  // legacy values
  decision_maker:   { ar: 'صاحب قرار', en: 'Decision Maker',   bg: '#fef3c7', color: '#92400e' },
  influencer:       { ar: 'مؤثر',       en: 'Influencer',       bg: '#ede9fe', color: '#6d28d9' },
  stakeholder:      { ar: 'مصلحة',      en: 'Stakeholder',      bg: '#f1f5f9', color: '#64748b' },
  technical_contact:{ ar: 'تقني',       en: 'Technical',        bg: '#dbeafe', color: '#1d4ed8' },
};

const FREQ_OPTIONS: { value: CommunicationPreference['frequency']; ar: string; en: string }[] = [
  { value: 'daily',     ar: 'يومي',         en: 'Daily' },
  { value: 'weekly',    ar: 'أسبوعي',       en: 'Weekly' },
  { value: 'bi_weekly', ar: 'كل أسبوعين',  en: 'Bi-weekly' },
  { value: 'monthly',   ar: 'شهري',         en: 'Monthly' },
  { value: 'as_needed', ar: 'عند الحاجة',  en: 'As Needed' },
];

const CHANNEL_OPTIONS: { value: CommunicationPreference['channel']; ar: string; en: string }[] = [
  { value: 'email',     ar: 'بريد إلكتروني', en: 'Email' },
  { value: 'phone',     ar: 'هاتف',           en: 'Phone' },
  { value: 'whatsapp',  ar: 'واتساب',         en: 'WhatsApp' },
  { value: 'teams',     ar: 'Teams',          en: 'Teams' },
  { value: 'zoom',      ar: 'Zoom',           en: 'Zoom' },
  { value: 'in_person', ar: 'حضوري',          en: 'In Person' },
];

function StakeholdersTab({ stakeholders, isAr, showForm, setShowForm, form, setForm,
  saving, error, onSubmit, addDraft, editDraft, onDeactivate,
  editingSH, editForm, setEditForm, editSaving, editError, onOpenEdit, onEditSubmit, onCancelEdit,
}: {
  stakeholders: Stakeholder[]; isAr: boolean;
  showForm: boolean; setShowForm: (v: boolean) => void;
  form: CreateStakeholderInput; setForm: React.Dispatch<React.SetStateAction<CreateStakeholderInput>>;
  saving: boolean; error: string;
  onSubmit:     (e: React.FormEvent) => void;
  addDraft:     FormDraft;
  editDraft:    FormDraft;
  onDeactivate: (id: string) => void;
  editingSH:    Stakeholder | null;
  editForm:     UpdateStakeholderInput;
  setEditForm:  (f: UpdateStakeholderInput) => void;
  editSaving:   boolean;
  editError:    string;
  onOpenEdit:   (s: Stakeholder) => void;
  onEditSubmit: (e: React.FormEvent) => void;
  onCancelEdit: () => void;
}) {
  // DM + low authority warning for add form
  const addDMWarning = form.isDecisionMaker && form.authorityLevel === 'low';
  // DM + low authority warning for edit form
  const editDMWarning = editForm.isDecisionMaker && editForm.authorityLevel === 'low';

  function StakeholderFormFields({ f, setF, isEdit }: {
    f: CreateStakeholderInput | UpdateStakeholderInput;
    setF: (val: any) => void;
    isEdit?: boolean;
  }) {
    const cf = f as any;
    return (
      <>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
          <IFL label={isAr ? 'الاسم' : 'Name'} required>
            <input style={iSt} value={cf.name ?? ''} placeholder={isAr ? 'الاسم الكامل' : 'Full name'}
              onChange={e => setF({ ...cf, name: e.target.value })} />
          </IFL>
          <IFL label={isAr ? 'المسمى الوظيفي' : 'Job Title'} required>
            <input style={iSt} value={cf.role ?? ''} placeholder={isAr ? 'مثال: وكيل وزارة' : 'e.g. VP Engineering'}
              onChange={e => setF({ ...cf, role: e.target.value })} />
          </IFL>
          <IFL label={isAr ? 'البريد الإلكتروني' : 'Email'} required>
            <input style={iSt} type="email" value={cf.email ?? ''}
              onChange={e => setF({ ...cf, email: e.target.value })} />
          </IFL>
          <IFL label={isAr ? 'رقم الهاتف' : 'Phone'}>
            <input style={iSt} value={cf.phone ?? ''} placeholder="+966-5X-XXX-XXXX"
              onChange={e => setF({ ...cf, phone: e.target.value })} />
          </IFL>
          <IFL label={isAr ? 'نوع المشاركة' : 'Stakeholder Type'} required>
            <select style={iSt} value={cf.stakeholderType ?? 'other'}
              onChange={e => setF({ ...cf, stakeholderType: e.target.value as StakeholderType })}>
              {SH_TYPE_OPTIONS.map(t => <option key={t.value} value={t.value}>{isAr ? t.ar : t.en}</option>)}
            </select>
          </IFL>
          <IFL label={isAr ? 'مستوى الصلاحية' : 'Authority Level'}>
            <select style={{
              ...iSt,
              borderColor: (cf.isDecisionMaker && cf.authorityLevel === 'low') ? '#dc2626' : undefined,
            }} value={cf.authorityLevel ?? 'medium'}
              onChange={e => setF({ ...cf, authorityLevel: e.target.value as StakeholderAuthorityLevel })}>
              {AUTH_OPTIONS.map(a => <option key={a.value} value={a.value}>{isAr ? a.ar : a.en}</option>)}
            </select>
          </IFL>
        </div>

        {/* Second row: channel + frequency */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <IFL label={isAr ? 'قناة التواصل المفضلة' : 'Preferred Channel'}>
            <select style={iSt} value={cf.communicationPreference?.channel ?? 'email'}
              onChange={e => setF({ ...cf, communicationPreference: { ...cf.communicationPreference, channel: e.target.value as CommunicationPreference['channel'] } })}>
              {CHANNEL_OPTIONS.map(c => <option key={c.value} value={c.value}>{isAr ? c.ar : c.en}</option>)}
            </select>
          </IFL>
          <IFL label={isAr ? 'تواتر التواصل' : 'Frequency'}>
            <select style={iSt} value={cf.communicationPreference?.frequency ?? 'monthly'}
              onChange={e => setF({ ...cf, communicationPreference: { ...cf.communicationPreference, frequency: e.target.value as CommunicationPreference['frequency'] } })}>
              {FREQ_OPTIONS.map(f => <option key={f.value} value={f.value}>{isAr ? f.ar : f.en}</option>)}
            </select>
          </IFL>
        </div>

        {/* isDecisionMaker toggle */}
        <label style={{
          display: 'flex', alignItems: 'center', gap: 10, fontSize: 13,
          marginBottom: 10, cursor: 'pointer',
          padding: '8px 12px', borderRadius: 8,
          background: cf.isDecisionMaker ? '#fef3c7' : '#f8fafc',
          border: `1px solid ${cf.isDecisionMaker ? '#fbbf24' : 'var(--color-border)'}`,
          transition: 'all 0.15s',
        }}>
          <input type="checkbox" checked={!!cf.isDecisionMaker}
            onChange={e => setF({ ...cf, isDecisionMaker: e.target.checked })}
            style={{ width: 15, height: 15, accentColor: '#c9983a' }} />
          <span style={{ fontWeight: cf.isDecisionMaker ? 700 : 400, color: cf.isDecisionMaker ? '#92400e' : '#374151' }}>
            {isAr ? '⭐ صاحب قرار رئيسي' : '⭐ Primary decision maker'}
          </span>
          {cf.isDecisionMaker && (
            <span style={{ fontSize: 10, color: '#92400e', marginInlineStart: 'auto' }}>
              {isAr ? 'يتلقى التقارير الرئيسية' : 'Receives key reports'}
            </span>
          )}
        </label>

        {/* DM + low authority warning */}
        {cf.isDecisionMaker && cf.authorityLevel === 'low' && (
          <div style={{ padding: '8px 12px', background: '#fef2f2', borderRadius: 6, fontSize: 12, color: '#dc2626', marginBottom: 8 }}>
            ⚠️ {isAr ? 'صاحب القرار يجب أن يكون مستوى صلاحيته متوسطاً أو عالياً' : 'Decision makers must have medium or high authority level'}
          </div>
        )}
      </>
    );
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, color: 'var(--color-navy)' }}>
            {isAr ? `أصحاب المصلحة (${stakeholders.length})` : `Stakeholders (${stakeholders.length})`}
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: 11, color: '#94a3b8' }}>
            {isAr
              ? 'أصحاب المصلحة يحددون من يُشرك في القرارات والتقارير'
              : 'Stakeholders define who is involved in decisions and reports'}
          </p>
        </div>
        <button onClick={() => { setShowForm(!showForm); }} style={btnPri}>
          {showForm ? (isAr ? '✕ إلغاء' : '✕ Cancel') : (isAr ? '+ إضافة شخص' : '+ Add Person')}
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <div style={{ ...card, marginBottom: 16, borderColor: 'var(--color-gold, #c9983a)', borderWidth: 1.5 }}>
          <h4 style={{ margin: '0 0 14px', fontSize: 13, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'إضافة صاحب مصلحة جديد' : 'Add New Stakeholder'}
          </h4>
          <DraftNotice draft={addDraft} />
          <form onSubmit={onSubmit}>
            <StakeholderFormFields f={form} setF={(v) => setForm(v)} />
            {error && <p style={{ color: '#dc2626', fontSize: 12, marginBottom: 8 }}>{error}</p>}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="submit" disabled={saving || addDMWarning}
                style={{ ...btnPri, opacity: (saving || addDMWarning) ? 0.5 : 1 }}>
                {saving ? '...' : (isAr ? '✓ إضافة' : '✓ Add')}
              </button>
              <SaveDraftButton draft={addDraft} />
              <button type="button" onClick={() => setShowForm(false)} style={btnSec}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Empty state */}
      {stakeholders.length === 0 && !showForm && (
        <div style={{ textAlign: 'center', padding: '52px 20px' }}>
          <div style={{ fontSize: 44, marginBottom: 14 }}>👥</div>
          <h3 style={{ margin: '0 0 8px', fontSize: 17, color: 'var(--color-navy)' }}>
            {isAr ? 'لا يوجد أصحاب مصلحة بعد' : 'No stakeholders yet'}
          </h3>
          <p style={{ margin: '0 0 8px', fontSize: 13, color: '#64748b', maxWidth: 380, marginInline: 'auto' }}>
            {isAr
              ? 'أصحاب المصلحة هم من يُصادق على الأهداف والقرارات ويستلم التقارير — أضف صاحب قرار واحد على الأقل للبدء'
              : 'Stakeholders approve goals, make decisions, and receive reports — add at least one decision maker to get started'}
          </p>
          <button onClick={() => setShowForm(true)} style={{ ...btnPri, padding: '9px 20px' }}>
            {isAr ? '+ إضافة أول شخص' : '+ Add First Stakeholder'}
          </button>
        </div>
      )}

      {/* Stakeholder list */}
      <div style={{ display: 'grid', gap: 10 }}>
        {stakeholders.map(s => {
          const typeMeta  = STAKEHOLDER_TYPE_META[s.stakeholderType] ?? STAKEHOLDER_TYPE_META.other;
          const authMeta  = AUTH_LEVEL_META[s.authorityLevel as string] ?? AUTH_LEVEL_META.medium;
          const isEditing = editingSH?.id === s.id;

          return (
            <div key={s.id} style={{ ...card, padding: 0, overflow: 'hidden' }}>
              {/* Card header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px' }}>
                {/* Avatar */}
                <div style={{
                  width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
                  background: s.isDecisionMaker ? '#fef3c7' : '#e2e8f4',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 800, fontSize: 16,
                  color: s.isDecisionMaker ? '#92400e' : 'var(--color-navy)',
                  border: s.isDecisionMaker ? '2px solid #fbbf24' : '2px solid transparent',
                }}>
                  {s.name.charAt(0)}
                </div>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-navy)' }}>{s.name}</span>
                    {/* DM badge — prominent */}
                    {s.isDecisionMaker && (
                      <span style={{
                        fontSize: 10, padding: '2px 7px', borderRadius: 10,
                        background: '#fef3c7', color: '#92400e', fontWeight: 700,
                        border: '1px solid #fbbf24',
                      }}>
                        ⭐ {isAr ? 'صاحب قرار' : 'Decision Maker'}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {s.role && <span>{s.role}</span>}
                    <span>·</span>
                    <span>{s.email}</span>
                    {s.phone && <><span>·</span><span>{s.phone}</span></>}
                  </div>
                </div>

                {/* Right badges */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                  {/* Stakeholder type */}
                  <span style={{
                    fontSize: 10, padding: '2px 8px', borderRadius: 20, fontWeight: 600,
                    background: typeMeta.bg, color: typeMeta.color, whiteSpace: 'nowrap',
                  }}>
                    {isAr ? typeMeta.ar : typeMeta.en}
                  </span>
                  {/* Authority level */}
                  <span style={{
                    fontSize: 10, padding: '2px 8px', borderRadius: 20, fontWeight: 600,
                    background: authMeta.bg, color: authMeta.color, whiteSpace: 'nowrap',
                  }}>
                    {isAr ? authMeta.ar : authMeta.en}
                  </span>
                  {/* Channel */}
                  <span style={{ fontSize: 10, color: '#94a3b8' }}>
                    📡 {s.communicationPreference?.channel ?? 'email'}
                  </span>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  <button onClick={() => isEditing ? onCancelEdit() : onOpenEdit(s)}
                    style={{ ...btnSec, padding: '4px 10px', fontSize: 11 }}>
                    {isEditing ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'تعديل' : 'Edit')}
                  </button>
                  <button onClick={() => onDeactivate(s.id)}
                    title={isAr ? 'إلغاء التفعيل' : 'Deactivate'}
                    style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 14, padding: '4px 6px' }}>
                    ○
                  </button>
                </div>
              </div>

              {/* Inline edit form */}
              {isEditing && (
                <div style={{ borderTop: '1px solid var(--color-border)', padding: '14px 14px 12px', background: '#fafbfc' }}>
                  <DraftNotice draft={editDraft} />
                  <form onSubmit={onEditSubmit}>
                    <StakeholderFormFields f={editForm} setF={setEditForm} isEdit />
                    {editError && <p style={{ color: '#dc2626', fontSize: 12, marginBottom: 8 }}>{editError}</p>}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <button type="submit" disabled={editSaving || editDMWarning}
                        style={{ ...btnPri, padding: '6px 14px', fontSize: 12, opacity: (editSaving || editDMWarning) ? 0.5 : 1 }}>
                        {editSaving ? '...' : (isAr ? '✓ حفظ' : '✓ Save')}
                      </button>
                      <SaveDraftButton draft={editDraft} style={{ padding: '6px 12px', fontSize: 12 }} />
                      <button type="button" onClick={onCancelEdit} style={{ ...btnSec, padding: '6px 14px', fontSize: 12 }}>
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Goals Tab ────────────────────────────────────────────────────────────────

function GoalsTab({ goals, isAr, clientId, onManage }: {
  goals: ClientGoal[]; isAr: boolean; clientId: string; onManage: () => void;
}) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 15, color: 'var(--color-navy)' }}>
          {isAr ? `الأهداف (${goals.length})` : `Goals (${goals.length})`}
        </h3>
        <button onClick={onManage} style={btnPri}>{isAr ? 'إدارة الأهداف' : 'Manage Goals'}</button>
      </div>

      {goals.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px 20px' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>🎯</div>
          <p style={{ color: '#64748b', fontSize: 14, marginBottom: 16 }}>
            {isAr ? 'لا توجد أهداف — الأهداف هي أساس كل مشروع' : 'No goals yet — goals are the foundation for every project'}
          </p>
          <button onClick={onManage} style={btnPri}>{isAr ? '+ إضافة أول هدف' : '+ Add First Goal'}</button>
        </div>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {goals.map(goal => {
          const pMeta = GOAL_PRIORITY_META[goal.priority] ?? GOAL_PRIORITY_META.medium;
          const pct   = goal.progressPercentage ?? 0;
          const noProjects = !goal.linkedProjectIds || goal.linkedProjectIds.length === 0;
          const kpiName    = goal.kpiName ? getName(goal.kpiName, isAr) : '';

          return (
            <div key={goal.id} style={{ ...card }}>
              {/* Goal header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-navy)' }}>
                      {getName(goal.name, isAr)}
                    </span>
                    <span style={{
                      fontSize: 10, padding: '1px 7px', borderRadius: 20, fontWeight: 700,
                      background: `${pMeta.color}18`, color: pMeta.color,
                    }}>
                      {isAr ? pMeta.ar : pMeta.en}
                    </span>
                    <span style={{
                      fontSize: 10, padding: '1px 7px', borderRadius: 20,
                      background: '#f1f5f9', color: '#64748b',
                    }}>
                      {goal.status}
                    </span>
                  </div>
                  {goal.ownerName && (
                    <p style={{ margin: '3px 0 0', fontSize: 12, color: '#94a3b8' }}>
                      👤 {goal.ownerName}
                      {goal.ownerRole && ` — ${goal.ownerRole}`}
                    </p>
                  )}
                </div>
                <span style={{
                  fontSize: 18, fontWeight: 800, lineHeight: 1,
                  color: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                  flexShrink: 0, marginInlineStart: 12,
                }}>
                  {pct}%
                </span>
              </div>

              {/* Progress bar */}
              <div style={{ height: 6, background: '#e2e8f4', borderRadius: 3, overflow: 'hidden', marginBottom: 10 }}>
                <div style={{
                  height: '100%', borderRadius: 3,
                  background: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                  width: `${pct}%`, transition: 'width 0.4s',
                }} />
              </div>

              {/* KPI row */}
              {kpiName && (
                <div style={{
                  display: 'flex', gap: 16, fontSize: 12, color: '#374151',
                  background: '#f8fafc', borderRadius: 6, padding: '7px 12px', marginBottom: 8,
                }}>
                  <span style={{ fontWeight: 500 }}>📊 {kpiName}</span>
                  <span style={{ color: '#64748b' }}>
                    {isAr ? 'الحالي:' : 'Current:'} <strong>{goal.currentValue ?? 0} {goal.unit}</strong>
                  </span>
                  <span style={{ color: '#64748b' }}>
                    {isAr ? 'الهدف:' : 'Target:'} <strong>{goal.targetValue ?? 0} {goal.unit}</strong>
                  </span>
                </div>
              )}

              {/* No-project warning */}
              {noProjects && goal.status === 'active' && (
                <div style={{
                  display: 'flex', gap: 6, alignItems: 'center',
                  fontSize: 11, color: '#d97706', padding: '4px 8px',
                  background: '#fef3c7', borderRadius: 4,
                }}>
                  ⚠️ {isAr ? 'لا توجد مشاريع مرتبطة بهذا الهدف' : 'No projects linked to this goal'}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Projects Tab ─────────────────────────────────────────────────────────────

function ProjectsTab({ projects, goals, isAr, clientId, onNewProject, onOpenProject }: {
  projects: Project[]; goals: ClientGoal[];
  isAr: boolean; clientId: string;
  onNewProject: () => void;
  onOpenProject: (id: string) => void;
}) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 15, color: 'var(--color-navy)' }}>
          {isAr ? `المشاريع (${projects.length})` : `Projects (${projects.length})`}
        </h3>
        <button onClick={onNewProject} style={btnPri}>{isAr ? '+ مشروع جديد' : '+ New Project'}</button>
      </div>

      {projects.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px 20px' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>📁</div>
          <p style={{ color: '#64748b', fontSize: 14, marginBottom: 16 }}>
            {isAr ? 'لا توجد مشاريع مرتبطة بهذا العميل' : 'No projects linked to this client'}
          </p>
          <button onClick={onNewProject} style={btnPri}>{isAr ? '+ إنشاء مشروع' : '+ Create Project'}</button>
        </div>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {projects.map(p => {
          const pRag    = RAG_META[p.ragStatus ?? 'green'];
          const pStatus = PROJECT_STATUS_META[p.status] ?? PROJECT_STATUS_META.planned;
          const pct     = p.progressPercentage ?? p.completionPercentage ?? 0;

          // Find linked goal names
          const linkedGoalNames = (p.linkedGoalIds ?? [])
            .map(gId => goals.find(g => g.id === gId))
            .filter(Boolean)
            .map(g => getName(g!.name, isAr))
            .join(', ');

          return (
            <div key={p.id} onClick={() => onOpenProject(p.id)}
              style={{ ...card, cursor: 'pointer', transition: 'box-shadow 0.15s' }}
              onMouseEnter={e => e.currentTarget.style.boxShadow = '0 4px 16px rgba(15,31,61,0.1)'}
              onMouseLeave={e => e.currentTarget.style.boxShadow = '0 1px 4px rgba(15,31,61,0.06)'}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {/* Name + badges */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>
                      {p.ref}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-navy)' }}>
                      {getName(p.name, isAr)}
                    </span>
                    <span style={{
                      fontSize: 10, padding: '1px 7px', borderRadius: 20, fontWeight: 600,
                      background: pStatus.bg, color: pStatus.color,
                    }}>
                      {isAr ? pStatus.ar : pStatus.en}
                    </span>
                  </div>

                  {/* Linked goals */}
                  {linkedGoalNames && (
                    <p style={{ margin: '0 0 8px', fontSize: 12, color: '#64748b' }}>
                      🎯 {linkedGoalNames}
                    </p>
                  )}

                  {/* Progress bar */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, fontSize: 11, color: '#94a3b8' }}>
                      <span>{isAr ? 'التقدم' : 'Progress'}</span>
                      <span style={{ fontWeight: 600, color: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626' }}>
                        {pct}%
                      </span>
                    </div>
                    <div style={{ height: 5, background: '#e2e8f4', borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', borderRadius: 3,
                        background: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                        width: `${pct}%`,
                      }} />
                    </div>
                  </div>
                </div>

                {/* RAG */}
                <div style={{ textAlign: 'center', flexShrink: 0 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: '50%',
                    background: pRag.bg, border: `2px solid ${pRag.color}40`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 16,
                  }}>
                    {pRag.dot}
                  </div>
                  <div style={{ fontSize: 9, color: pRag.color, marginTop: 2, fontWeight: 600 }}>
                    {isAr ? pRag.ar : pRag.en}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Edit Client Form ──────────────────────────────────────────────────────────

const SECTOR_OPTS: { value: string; ar: string; en: string }[] = [
  { value: 'government',     ar: 'حكومي',           en: 'Government' },
  { value: 'semi_government',ar: 'شبه حكومي',       en: 'Semi-Government' },
  { value: 'healthcare',     ar: 'الرعاية الصحية',  en: 'Healthcare' },
  { value: 'education',      ar: 'التعليم',          en: 'Education' },
  { value: 'finance',        ar: 'المالية',          en: 'Finance' },
  { value: 'technology',     ar: 'التقنية',          en: 'Technology' },
  { value: 'energy',         ar: 'الطاقة',           en: 'Energy' },
  { value: 'infrastructure', ar: 'البنية التحتية',   en: 'Infrastructure' },
  { value: 'private',        ar: 'خاص',              en: 'Private' },
  { value: 'other',          ar: 'أخرى',             en: 'Other' },
];
const TYPE_OPTS: { value: string; ar: string; en: string }[] = [
  { value: 'government',      ar: 'حكومي',           en: 'Government' },
  { value: 'semi_gov',        ar: 'شبه حكومي',       en: 'Semi-Gov' },
  { value: 'private',         ar: 'خاص',             en: 'Private' },
  { value: 'internal',        ar: 'داخلي',           en: 'Internal' },
  { value: 'ngo',             ar: 'منظمة',           en: 'NGO' },
  { value: 'other',           ar: 'أخرى',            en: 'Other' },
];
const STATUS_OPTS: { value: ClientStatus; ar: string; en: string }[] = [
  { value: 'draft',    ar: 'مسودة',  en: 'Draft' },
  { value: 'active',   ar: 'نشط',    en: 'Active' },
  { value: 'on_hold',  ar: 'موقوف',  en: 'On Hold' },
  { value: 'archived', ar: 'مؤرشف', en: 'Archived' },
];
const RAG_OPTS: { value: RAGStatus; ar: string; en: string; dot: string }[] = [
  { value: 'green', ar: 'جيد',             en: 'Good',    dot: '🟢' },
  { value: 'amber', ar: 'يحتاج انتباهاً', en: 'At Risk', dot: '🟡' },
  { value: 'red',   ar: 'حرج',             en: 'Critical',dot: '🔴' },
];

function toLines(items: { ar: string; en: string }[] | string[] | undefined): string {
  return (items ?? []).map((x: any) => typeof x === 'string' ? x : (x.ar || x.en)).join('\n');
}
function fromLines(text: string): { ar: string; en: string }[] {
  return text.split('\n').map((l: string) => l.trim()).filter(Boolean).map((l: string) => ({ ar: l, en: l }));
}

function EditForm({ isAr, form, setForm, error, saving, draft, onSubmit, onCancel }: {
  isAr: boolean; form: UpdateClientInput; setForm: (f: UpdateClientInput) => void;
  error: string; saving: boolean; draft: FormDraft; onSubmit: (e: React.FormEvent) => void; onCancel: () => void;
}) {
  const name = form.name ?? { ar: '', en: '' };
  return (
    <div style={{ ...card, marginBottom: 16, borderColor: 'var(--color-gold, #c9983a)', borderWidth: 1.5 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
          {isAr ? 'تعديل بيانات العميل' : 'Edit Client'}
        </h3>
        <button onClick={onCancel} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 18 }}>✕</button>
      </div>
      <DraftNotice draft={draft} />
      <form onSubmit={onSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <IFL label={isAr ? 'الاسم بالعربية' : 'Name (Arabic)'}>
            <input style={iSt} value={name.ar} dir="rtl"
              onChange={e => setForm({ ...form, name: { ar: e.target.value, en: name.en } })} />
          </IFL>
          <IFL label={isAr ? 'الاسم بالإنجليزية' : 'Name (English)'}>
            <input style={iSt} value={name.en} dir="ltr"
              onChange={e => setForm({ ...form, name: { ar: name.ar, en: e.target.value } })} />
          </IFL>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
          <IFL label={isAr ? 'النوع' : 'Type'}>
            <select style={iSt} value={form.type ?? ''}
              onChange={e => setForm({ ...form, type: e.target.value as ClientType })}>
              {TYPE_OPTS.map(t => <option key={t.value} value={t.value}>{isAr ? t.ar : t.en}</option>)}
            </select>
          </IFL>
          <IFL label={isAr ? 'القطاع' : 'Sector'}>
            <select style={iSt} value={form.sector ?? ''}
              onChange={e => setForm({ ...form, sector: e.target.value as ClientSector })}>
              {SECTOR_OPTS.map(s => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
            </select>
          </IFL>
          <IFL label={isAr ? 'الحالة' : 'Status'}>
            <select style={iSt} value={form.status ?? 'active'}
              onChange={e => setForm({ ...form, status: e.target.value as ClientStatus })}>
              {STATUS_OPTS.map(s => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
            </select>
          </IFL>
          <IFL label={isAr ? 'صحة العلاقة' : 'Health'}>
            <select style={iSt} value={(form.relationshipHealth as string) ?? 'green'}
              onChange={e => setForm({ ...form, relationshipHealth: e.target.value as RAGStatus })}>
              {RAG_OPTS.map(r => <option key={r.value} value={r.value}>{r.dot} {isAr ? r.ar : r.en}</option>)}
            </select>
          </IFL>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
          <IFL label={isAr ? 'الأولويات الاستراتيجية' : 'Strategic Priorities'}
               hint={isAr ? 'سطر لكل أولوية' : 'One per line'}>
            <textarea style={{ ...iSt, height: 80, resize: 'vertical' }}
              value={toLines(form.strategicPriorities)}
              onChange={e => setForm({ ...form, strategicPriorities: fromLines(e.target.value) })} />
          </IFL>
          <IFL label={isAr ? 'نقاط الألم' : 'Pain Points'} hint={isAr ? 'سطر لكل نقطة' : 'One per line'}>
            <textarea style={{ ...iSt, height: 80, resize: 'vertical' }}
              value={toLines(form.painPoints)}
              onChange={e => setForm({ ...form, painPoints: fromLines(e.target.value) })} />
          </IFL>
          <IFL label={isAr ? 'معايير النجاح' : 'Success Criteria'} hint={isAr ? 'سطر لكل معيار' : 'One per line'}>
            <textarea style={{ ...iSt, height: 80, resize: 'vertical' }}
              value={toLines(form.successCriteria)}
              onChange={e => setForm({ ...form, successCriteria: fromLines(e.target.value) })} />
          </IFL>
        </div>
        <div style={{ marginBottom: 12 }}>
          <IFL label={isAr ? 'الموقع الإلكتروني' : 'Website'}>
            <input style={iSt} value={form.website ?? ''}
              onChange={e => setForm({ ...form, website: e.target.value })} placeholder="https://..." />
          </IFL>
        </div>
        {error && <p style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="submit" disabled={saving} style={{ ...btnPri, opacity: saving ? 0.6 : 1 }}>
            {saving ? '...' : (isAr ? '✓ حفظ' : '✓ Save')}
          </button>
          <SaveDraftButton draft={draft} />
          <button type="button" onClick={onCancel} style={btnSec}>{isAr ? 'إلغاء' : 'Cancel'}</button>
        </div>
      </form>
    </div>
  );
}

// ─── Reusable components ──────────────────────────────────────────────────────

function SectionCard({ title, accent, icon, children }: {
  title: string; accent: string; icon: string; children: React.ReactNode;
}) {
  return (
    <div style={{ ...card }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <span style={{ fontSize: 16 }}>{icon}</span>
        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--color-navy)' }}>{title}</h3>
        <div style={{ flex: 1, height: 1, background: `${accent}30` }} />
      </div>
      {children}
    </div>
  );
}

function SummaryMetric({ label, value, alert, muted }: {
  label: string; value: string | number; alert?: boolean; muted?: boolean;
}) {
  return (
    <div style={{ flex: 1, textAlign: 'center', padding: '0 12px', borderInlineEnd: '1px solid var(--color-border)' }}>
      <div style={{
        fontSize: 22, fontWeight: 800, lineHeight: 1,
        color: muted ? '#cbd5e1' : alert && Number(value) > 0 ? '#dc2626' : 'var(--color-navy)',
      }}>
        {value}
      </div>
      <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 3, lineHeight: 1.3 }}>{label}</div>
    </div>
  );
}

function QuickAction({ label, onClick, primary }: { label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button onClick={onClick} style={{
      padding: '5px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
      borderRadius: 6, border: 'none',
      background: primary ? 'var(--color-navy, #0f1f3d)' : 'rgba(255,255,255,0.1)',
      color: primary ? '#fff' : 'var(--color-navy, #0f1f3d)',
      ...(primary ? {} : { border: '1px solid var(--color-border)', background: '#fff' }),
    }}>
      {label}
    </button>
  );
}

function IFL({ label, children, hint, required }: {
  label: string; children: React.ReactNode; hint?: string; required?: boolean;
}) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#374151', marginBottom: hint ? 2 : 4 }}>
        {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
      </label>
      {hint && <p style={{ margin: '0 0 3px', fontSize: 9, color: '#94a3b8' }}>{hint}</p>}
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

// ─── Styles ───────────────────────────────────────────────────────────────────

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

const btnPri: React.CSSProperties = {
  padding: '7px 16px', fontSize: 12, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 7, cursor: 'pointer',
};

const btnSec: React.CSSProperties = {
  padding: '7px 16px', fontSize: 12, fontWeight: 500,
  background: 'transparent', color: 'var(--color-navy, #0f1f3d)',
  border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 7, cursor: 'pointer',
};
