'use client';

/**
 * Client 360 — UI v2. Ref 11 (profile card, KPI tiles, journey stepper, tabs
 * with counts), ref 7 (stakeholder person cards), ref 13 (activity feed).
 * See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Pencil, Plus, Target, FolderKanban, FileText, Users2, Mail, Phone, Globe, Star, UserX, Save, TriangleAlert,
  CalendarClock, Wallet, HeartPulse, Building2, Crosshair, Zap, CheckCircle2, Radio, UserPlus, Sparkles,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  getClient, getStakeholders, createStakeholder, updateStakeholder, removeStakeholder,
  updateClient,
  type CreateStakeholderInput, type UpdateStakeholderInput, type UpdateClientInput,
} from '@/lib/services/clientService';
import { getGoals } from '@/lib/services/goalService';
import { getProjectsByClient } from '@/lib/services/projectService';
import { getReportsByClient } from '@/lib/services/reportService';
import type {
  Client, Stakeholder, ClientGoal, Project, Report,
  ClientStatus, ClientType, ClientSector, RAGStatus,
  StakeholderType, StakeholderAuthorityLevel,
  CommunicationPreference,
} from '@/lib/types';
import { validateStakeholder, validateClient } from '@/lib/validation/forms';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { AppShell } from '@/components/shell/Shell';
import {
  Breadcrumbs, Button, IconButton, Card, CardHead, Chip, StatusChip, Stagger, Rise, ProfileCard, StatStrip, PillTabs,
  JourneyStepper, Feed, DataTable, EmptyState, ErrorState, PageSkeleton, Modal, Field, FormGrid, Input, Select, Textarea,
  Toggle, Alert, Avatar, RulerBar,
  CLIENT_STATUS, RAG, PROJECT_STATUS, PRIORITY, GOAL_STATUS, REPORT_STATUS,
  tx, toDate, fmtDate, fmtBudget, fmtNum, relDays, daysUntil, cn, motion, EASE,
  type Column, type FeedItem, type Lang, type StatusMeta, type Tone,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'ملف العميل', en: 'Client profile' };

type Tab = 'overview' | 'stakeholders' | 'goals' | 'projects' | 'reports';

// ─── Labels ──────────────────────────────────────────────────────────────────

/** Relationship health: shared RAG tones, relationship wording */
const HEALTH: Record<string, StatusMeta> = {
  green: { ...RAG.green, ar: 'علاقة جيدة', en: 'Healthy' },
  amber: { ...RAG.amber, ar: 'تحتاج إلى انتباه', en: 'Needs attention' },
  red:   { ...RAG.red, ar: 'علاقة حرجة', en: 'Critical' },
};

const STAKEHOLDER_TYPE: Record<string, StatusMeta> = {
  decision_maker:    { ar: 'صاحب قرار', en: 'Decision maker', tone: 'warn' },
  sponsor:           { ar: 'راعٍ', en: 'Sponsor', tone: 'violet' },
  technical_contact: { ar: 'جهة اتصال تقنية', en: 'Technical contact', tone: 'info' },
  reviewer:          { ar: 'مراجع', en: 'Reviewer', tone: 'neutral' },
  other:             { ar: 'أخرى', en: 'Other', tone: 'neutral' },
};

const AUTH_LEVEL: Record<string, StatusMeta> = {
  high:   { ar: 'صلاحية عالية', en: 'High authority', tone: 'ok' },
  medium: { ar: 'صلاحية متوسطة', en: 'Medium authority', tone: 'info' },
  low:    { ar: 'صلاحية منخفضة', en: 'Low authority', tone: 'neutral' },
  // legacy values
  decision_maker:    { ar: 'صاحب قرار', en: 'Decision maker', tone: 'warn' },
  influencer:        { ar: 'مؤثر', en: 'Influencer', tone: 'violet' },
  stakeholder:       { ar: 'صاحب مصلحة', en: 'Stakeholder', tone: 'neutral' },
  technical_contact: { ar: 'تقني', en: 'Technical', tone: 'info' },
};

const TYPE_LABELS: Record<string, { ar: string; en: string }> = {
  government:      { ar: 'حكومي', en: 'Government' },
  semi_gov:        { ar: 'شبه حكومي', en: 'Semi-government' },
  semi_government: { ar: 'شبه حكومي', en: 'Semi-government' },
  private:         { ar: 'خاص', en: 'Private' },
  internal:        { ar: 'داخلي', en: 'Internal' },
  ngo:             { ar: 'منظمة غير ربحية', en: 'Non-profit' },
  other:           { ar: 'أخرى', en: 'Other' },
};

const SECTOR_LABELS: Record<string, { ar: string; en: string }> = {
  government:      { ar: 'حكومي', en: 'Government' },
  semi_government: { ar: 'شبه حكومي', en: 'Semi-government' },
  healthcare:      { ar: 'الرعاية الصحية', en: 'Healthcare' },
  education:       { ar: 'التعليم', en: 'Education' },
  finance:         { ar: 'المالية', en: 'Finance' },
  technology:      { ar: 'التقنية', en: 'Technology' },
  energy:          { ar: 'الطاقة', en: 'Energy' },
  infrastructure:  { ar: 'البنية التحتية', en: 'Infrastructure' },
  private:         { ar: 'خاص', en: 'Private' },
  health:          { ar: 'الصحة', en: 'Health' },
  other:           { ar: 'أخرى', en: 'Other' },
};

function labelOf(map: Record<string, { ar: string; en: string }>, key: string, lang: Lang): string {
  return map[key]?.[lang] ?? key;
}

const EMPTY_SH: CreateStakeholderInput = {
  name: '', role: '', email: '', phone: '',
  stakeholderType: 'other', authorityLevel: 'medium',
  communicationPreference: { channel: 'email', frequency: 'monthly' },
  isDecisionMaker: false,
};

// ─── Page ────────────────────────────────────────────────────────────────────

export default function Client360Page() {
  const params   = useParams();
  const router   = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const clientId = params.clientId as string;
  const lang: Lang = locale;
  const isAr     = lang === 'ar';

  // ── Core state ──
  const [client,       setClient]       = useState<Client | null>(null);
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [goals,        setGoals]        = useState<ClientGoal[]>([]);
  const [projects,     setProjects]     = useState<Project[]>([]);
  const [reports,      setReports]      = useState<Report[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [tab,          setTab]          = useState<Tab>('overview');

  // ── Stakeholder form ──
  const [showSHForm, setShowSHForm] = useState(false);
  const [shForm,     setShForm]     = useState<CreateStakeholderInput>(EMPTY_SH);
  const [shSaving,   setShSaving]   = useState(false);
  const [shError,    setShError]    = useState('');

  // ── Edit stakeholder ──
  const [editingSH,    setEditingSH]    = useState<Stakeholder | null>(null);
  const [shEditForm,   setShEditForm]   = useState<UpdateStakeholderInput>({});
  const [shEditSaving, setShEditSaving] = useState(false);
  const [shEditError,  setShEditError]  = useState('');

  // ── Edit client ──
  const [showEdit,   setShowEdit]   = useState(false);
  const [editForm,   setEditForm]   = useState<UpdateClientInput>({});
  const [editSaving, setEditSaving] = useState(false);
  const [editError,  setEditError]  = useState('');

  // ── Drafts ──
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

  // ── Load ──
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

  // Reports are read-only context for the KPI tile, the reports tab and the feed;
  // a failure here never blocks the page.
  useEffect(() => {
    if (isLoading || !profile?.orgId) return;
    let alive = true;
    getReportsByClient(profile.orgId, clientId).then(r => { if (alive) setReports(r); }, () => { if (alive) setReports([]); });
    return () => { alive = false; };
  }, [isLoading, profile?.orgId, clientId]);

  // ── Stakeholder handlers ──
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
      setShForm(EMPTY_SH);
      const s = await getStakeholders(profile!.orgId, clientId);
      setStakeholders(s);
    } catch { setShError(isAr ? 'تعذّر الحفظ' : 'Save failed'); }
    finally { setShSaving(false); }
  }

  function openEditSH(s: Stakeholder) {
    setEditingSH(s);
    setShEditForm({
      name: s.name, role: s.role, email: s.email, phone: s.phone ?? '',
      stakeholderType: s.stakeholderType,
      authorityLevel:  s.authorityLevel,
      communicationPreference: s.communicationPreference ?? { channel: 'email', frequency: 'monthly' },
      isDecisionMaker: s.isDecisionMaker,
      isActive:        s.isActive,
    });
    setShEditError('');
  }

  async function handleEditStakeholder(e: React.FormEvent) {
    e.preventDefault();
    setShEditError('');
    if (!shEditForm.name?.trim()) { setShEditError(isAr ? 'الاسم مطلوب' : 'Name is required'); return; }
    if (!shEditForm.role?.trim()) { setShEditError(isAr ? 'المسمى الوظيفي مطلوب' : 'Role is required'); return; }
    if (shEditForm.isDecisionMaker && shEditForm.authorityLevel === 'low') {
      setShEditError(isAr ? 'لا يجوز أن تكون صلاحية صاحب القرار منخفضة' : 'Decision makers cannot have low authority'); return;
    }
    setShEditSaving(true);
    try {
      await updateStakeholder(profile!.orgId, clientId, editingSH!.id, shEditForm);
      void shEditDraft.clear();
      setEditingSH(null);
      const s = await getStakeholders(profile!.orgId, clientId);
      setStakeholders(s);
    } catch { setShEditError(isAr ? 'تعذّر الحفظ' : 'Save failed'); }
    finally { setShEditSaving(false); }
  }

  async function handleDeactivateStakeholder(id: string) {
    if (!confirm(isAr ? 'هل تريد إلغاء تفعيل صاحب المصلحة هذا؟' : 'Deactivate this stakeholder?')) return;
    await removeStakeholder(profile!.orgId, clientId, id);
    setStakeholders(s => s.filter(x => x.id !== id));
  }

  // ── Edit client handlers ──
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
    } catch { setEditError(isAr ? 'تعذّر الحفظ' : 'Save failed'); }
    finally { setEditSaving(false); }
  }

  const openAddSH = () => { setTab('stakeholders'); setShowSHForm(true); };

  return (
    <AppShell pageTitle={PAGE_TITLE} wide>
      {(isLoading || loading) && <PageSkeleton kpis={4} panels={2} />}

      {!isLoading && !loading && error && (
        <div className="space-y-4">
          <ErrorState lang={lang} message={error} onRetry={loadAll} />
          <Button variant="secondary" onClick={() => router.push('/clients')}>{isAr ? 'العودة إلى العملاء' : 'Back to clients'}</Button>
        </div>
      )}

      {!isLoading && !loading && !error && client && (
        <ClientView
          lang={lang} client={client} clientId={clientId}
          stakeholders={stakeholders} goals={goals} projects={projects} reports={reports}
          tab={tab} setTab={setTab}
          onEdit={openEdit} onAddStakeholder={openAddSH}
          onOpenEditSH={openEditSH} onDeactivate={handleDeactivateStakeholder}
          go={href => router.push(href)}
        />
      )}

      {/* Edit client */}
      <Modal open={showEdit} onOpenChange={v => { setShowEdit(v); if (!v) setEditError(''); }} size="lg"
        title={isAr ? 'تعديل بيانات العميل' : 'Edit client'}>
        <EditForm lang={lang} form={editForm} setForm={setEditForm}
          error={editError} saving={editSaving} draft={editDraft}
          onSubmit={handleEditSave}
          onCancel={() => { setShowEdit(false); setEditError(''); }} />
      </Modal>

      {/* Add stakeholder */}
      <Modal open={showSHForm} onOpenChange={setShowSHForm} size="lg"
        title={isAr ? 'إضافة صاحب مصلحة' : 'Add a stakeholder'}
        subtitle={isAr ? 'أصحاب المصلحة هم من يعتمد الأهداف والقرارات ويتسلّم التقارير.' : 'Stakeholders approve goals and decisions and receive reports.'}>
        <DraftNotice draft={shDraft} />
        <form onSubmit={handleAddStakeholder} className="space-y-4">
          <StakeholderFields lang={lang} f={shForm} setF={v => setShForm(v as CreateStakeholderInput)} />
          {shError && <Alert tone="bad">{shError}</Alert>}
          <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-line">
            <Button type="submit" loading={shSaving} disabled={shForm.isDecisionMaker && shForm.authorityLevel === 'low'} icon={<Plus className="size-4" />}>
              {isAr ? 'إضافة' : 'Add'}
            </Button>
            <SaveDraftButton draft={shDraft} />
            <Button type="button" variant="ghost" onClick={() => setShowSHForm(false)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          </div>
        </form>
      </Modal>

      {/* Edit stakeholder */}
      <Modal open={!!editingSH} onOpenChange={v => { if (!v) { setEditingSH(null); setShEditError(''); } }} size="lg"
        title={isAr ? 'تعديل صاحب المصلحة' : 'Edit stakeholder'} subtitle={editingSH?.name}>
        <DraftNotice draft={shEditDraft} />
        <form onSubmit={handleEditStakeholder} className="space-y-4">
          <StakeholderFields lang={lang} f={shEditForm} setF={v => setShEditForm(v as UpdateStakeholderInput)} />
          {shEditError && <Alert tone="bad">{shEditError}</Alert>}
          <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-line">
            <Button type="submit" loading={shEditSaving} disabled={!!shEditForm.isDecisionMaker && shEditForm.authorityLevel === 'low'} icon={<Save className="size-4" />}>
              {isAr ? 'حفظ' : 'Save'}
            </Button>
            <SaveDraftButton draft={shEditDraft} />
            <Button type="button" variant="ghost" onClick={() => { setEditingSH(null); setShEditError(''); }}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

// ─── Main view ───────────────────────────────────────────────────────────────

function ClientView({
  lang, client, clientId, stakeholders, goals, projects, reports, tab, setTab,
  onEdit, onAddStakeholder, onOpenEditSH, onDeactivate, go,
}: {
  lang: Lang; client: Client; clientId: string;
  stakeholders: Stakeholder[]; goals: ClientGoal[]; projects: Project[]; reports: Report[];
  tab: Tab; setTab: (t: Tab) => void;
  onEdit: () => void; onAddStakeholder: () => void;
  onOpenEditSH: (s: Stakeholder) => void; onDeactivate: (id: string) => void;
  go: (href: string) => void;
}) {
  const isAr = lang === 'ar';
  const name = tx(client.name, lang);
  const otherName = typeof client.name === 'string' ? '' : tx(client.name, isAr ? 'en' : 'ar');

  const activeProjects   = projects.filter(p => p.status === 'active').length;
  const redProjects      = projects.filter(p => p.ragStatus === 'red').length;
  const pendingDecisions = client.pendingDecisionsCount ?? 0;
  const goalsWithoutProjects = goals.filter(g => g.status === 'active' && (!g.linkedProjectIds || g.linkedProjectIds.length === 0)).length;

  // KPI tiles (real data only)
  const lastReport = reports[0];
  const budgets    = projects.filter(p => typeof p.budget === 'number' && p.budget > 0);
  const budget     = budgets.reduce((s, p) => s + (p.budget ?? 0), 0);
  const spent      = projects.reduce((s, p) => s + (p.actualCost ?? 0), 0);
  const upcoming   = projects
    .filter(p => p.status !== 'completed' && p.status !== 'cancelled')
    .map(p => ({ p, d: daysUntil(p.endDate) }))
    .filter((x): x is { p: Project; d: number } => x.d != null && x.d >= 0)
    .sort((a, b) => a.d - b.d)[0];
  const decisionMaker = stakeholders.find(s => s.isDecisionMaker && s.isActive !== false) ?? stakeholders.find(s => s.isDecisionMaker);

  // Engagement journey, derived from what exists for this client
  const steps = [
    { label: isAr ? 'ملف العميل' : 'Profile', done: true },
    { label: isAr ? 'أصحاب المصلحة' : 'Stakeholders', done: stakeholders.length > 0 },
    { label: isAr ? 'الأهداف' : 'Goals', done: goals.length > 0 },
    { label: isAr ? 'المشاريع' : 'Projects', done: projects.length > 0 },
    { label: isAr ? 'التقارير' : 'Reports', done: reports.length > 0 },
  ];
  const firstOpen = steps.findIndex(s => !s.done);
  const current = firstOpen === -1 ? steps.length - 1 : firstOpen;

  const TABS = [
    { key: 'overview' as Tab, label: isAr ? 'نظرة عامة' : 'Overview' },
    { key: 'stakeholders' as Tab, label: isAr ? 'أصحاب المصلحة' : 'Stakeholders', count: stakeholders.length },
    { key: 'goals' as Tab, label: isAr ? 'الأهداف' : 'Goals', count: goals.length },
    { key: 'projects' as Tab, label: isAr ? 'المشاريع' : 'Projects', count: projects.length },
    { key: 'reports' as Tab, label: isAr ? 'التقارير' : 'Reports', count: reports.length },
  ];

  return (
    <>
      <Rise className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <Breadcrumbs items={[{ label: isAr ? 'العملاء' : 'Clients', href: '/clients' }, { label: name }]} />
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-ink-3 num">{isAr ? 'عميل منذ' : 'Client since'} {fmtDate(client.createdAt, lang)}</span>
          <Button variant="secondary" size="sm" icon={<Pencil className="size-3.5" />} onClick={onEdit}>{isAr ? 'تعديل' : 'Edit'}</Button>
        </div>
      </Rise>

      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-4">
        {/* Profile card (ref 11) */}
        <ProfileCard
          className="xl:col-span-5"
          avatar={<span className="grid place-items-center size-14 rounded-2xl bg-gradient-to-br from-brand to-brand-mid text-white text-xl font-semibold shrink-0">{(name || '?').trim().slice(0, 1)}</span>}
          name={name}
          sub={<span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1"><Building2 className="size-3.5" />{labelOf(SECTOR_LABELS, client.sector, lang)}{otherName && <span className="text-ink-3">· {otherName}</span>}</span>}
          idLabel={`#${clientId.slice(0, 6).toUpperCase()}`}
          tags={<>
            <StatusChip map={HEALTH} value={client.relationshipHealth ?? 'green'} lang={lang} size="xs" />
            <StatusChip map={CLIENT_STATUS} value={client.status} lang={lang} size="xs" dot={false} />
            <Chip size="xs" tone="neutral">{labelOf(TYPE_LABELS, client.type, lang)}</Chip>
          </>}
          actions={<>
            <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => go(`/projects/new?clientId=${clientId}`)}>{isAr ? 'مشروع' : 'Project'}</Button>
            <Button size="sm" variant="secondary" icon={<UserPlus className="size-3.5" />} onClick={onAddStakeholder}>{isAr ? 'صاحب مصلحة' : 'Stakeholder'}</Button>
            <Button size="sm" variant="secondary" icon={<Target className="size-3.5" />} onClick={() => go(`/clients/${clientId}/goals`)}>{isAr ? 'هدف' : 'Goal'}</Button>
            <Button size="sm" variant="dark" icon={<FileText className="size-3.5" />} onClick={() => go(`/clients/${clientId}/reports/new`)}>{isAr ? 'تقرير' : 'Report'}</Button>
            {decisionMaker?.email && <IconButton label={isAr ? `مراسلة ${decisionMaker.name}` : `Email ${decisionMaker.name}`} href={`mailto:${decisionMaker.email}`}><Mail className="size-4" /></IconButton>}
            {decisionMaker?.phone && <IconButton label={isAr ? `الاتصال بـ ${decisionMaker.name}` : `Call ${decisionMaker.name}`} href={`tel:${decisionMaker.phone}`}><Phone className="size-4" /></IconButton>}
            {client.website && <IconButton label={isAr ? 'الموقع الإلكتروني' : 'Website'} href={client.website}><Globe className="size-4" /></IconButton>}
          </>}
        >
          <StatStrip className="mt-5 bg-surface/70" items={[
            { label: isAr ? 'الأهداف' : 'Goals', value: fmtNum(goals.length, lang) },
            { label: isAr ? 'المشاريع النشطة' : 'Active projects', value: <span className={cn(redProjects > 0 && 'text-bad')}>{fmtNum(activeProjects, lang)}</span> },
            { label: isAr ? 'قرارات مطلوبة' : 'Decisions required', value: <span className={cn(pendingDecisions > 0 && 'text-bad')}>{fmtNum(pendingDecisions, lang)}</span> },
          ]} />
        </ProfileCard>

        {/* KPI tiles (ref 11) */}
        <Rise className="xl:col-span-7">
          <div className="grid grid-cols-2 gap-4 h-full">
            <KpiTile icon={<FileText className="size-4" />} label={isAr ? 'آخر تقرير' : 'Last report'}
              value={lastReport ? fmtDate(lastReport.createdAt, lang, { day: 'numeric', month: 'short' }) : '—'}
              sub={lastReport ? <StatusChip map={REPORT_STATUS} value={lastReport.status} lang={lang} size="xs" /> : (isAr ? 'لم يصدر أي تقرير بعد' : 'No report issued yet')}
              onClick={lastReport ? () => go(`/reports/${lastReport.id}`) : undefined} />
            <KpiTile icon={<Wallet className="size-4" />} label={isAr ? 'ميزانية المشاريع' : 'Project budget'}
              value={budgets.length ? fmtBudget(budget, lang) : '—'} unit={budgets.length ? (isAr ? 'ر.س' : 'SAR') : undefined}
              sub={budgets.length
                ? (spent > 0 ? (isAr ? `المصروف ${fmtNum(Math.round((spent / budget) * 100), lang)}%` : `${Math.round((spent / budget) * 100)}% spent`) : (isAr ? `${fmtNum(budgets.length, lang)} مشروع بميزانية محددة` : `${budgets.length} budgeted project(s)`))
                : (isAr ? 'لم تُحدَّد ميزانيات للمشاريع' : 'No project budgets set')} />
            <KpiTile icon={<HeartPulse className="size-4" />} label={isAr ? 'صحة العلاقة' : 'Relationship health'}
              value={HEALTH[client.relationshipHealth ?? 'green']?.[lang] ?? '—'} small
              sub={redProjects > 0
                ? <span className="text-bad">{isAr ? `${fmtNum(redProjects, lang)} مشروع متعثر` : `${redProjects} project(s) off track`}</span>
                : (isAr ? 'لا توجد مشاريع متعثرة' : 'No projects off track')} />
            <KpiTile dark icon={<CalendarClock className="size-4" />} label={isAr ? 'أقرب موعد تسليم' : 'Next deadline'}
              value={upcoming ? relDays(upcoming.p.endDate, lang) : '—'} small
              sub={upcoming ? <span className="line-clamp-1">{tx(upcoming.p.name, lang)}</span> : (isAr ? 'لا توجد مواعيد قادمة' : 'Nothing upcoming')}
              onClick={upcoming ? () => go(`/projects/${upcoming.p.id}`) : undefined} />
          </div>
        </Rise>
      </Stagger>

      {/* Journey (ref 11) */}
      <Rise className="mb-5">
        <Card>
          <JourneyStepper lang={lang} current={current}
            steps={steps.map(s => ({ label: s.label, sub: s.done ? (isAr ? 'مكتمل' : 'Done') : undefined }))}
            caption={<span className="text-[15px] font-semibold">{isAr ? 'مسار الارتباط مع العميل' : 'Engagement journey'}</span>} />
        </Card>
      </Rise>

      <Rise className="mb-4">
        <PillTabs<Tab> value={tab} onChange={setTab} items={TABS} />
      </Rise>

      {tab === 'overview' && (
        <OverviewTab lang={lang} client={client} goals={goals} projects={projects} reports={reports} stakeholders={stakeholders}
          goalsWithoutProjects={goalsWithoutProjects} />
      )}
      {tab === 'stakeholders' && (
        <StakeholdersTab lang={lang} stakeholders={stakeholders} onAdd={onAddStakeholder} onEdit={onOpenEditSH} onDeactivate={onDeactivate} />
      )}
      {tab === 'goals' && (
        <GoalsTab lang={lang} goals={goals} onManage={() => go(`/clients/${clientId}/goals`)} />
      )}
      {tab === 'projects' && (
        <ProjectsTab lang={lang} projects={projects} goals={goals}
          onNewProject={() => go(`/projects/new?clientId=${clientId}`)}
          onOpenProject={id => go(`/projects/${id}`)} />
      )}
      {tab === 'reports' && (
        <ReportsTab lang={lang} reports={reports} onNew={() => go(`/clients/${clientId}/reports/new`)} onOpen={id => go(`/reports/${id}`)} />
      )}
    </>
  );
}

/** KPI tile (ref 11): small label, big value, one line under it; `dark` for the "next up" tile */
function KpiTile({ icon, label, value, unit, sub, dark, small, onClick }: {
  icon: React.ReactNode; label: string; value: React.ReactNode; unit?: string; sub?: React.ReactNode; dark?: boolean; small?: boolean; onClick?: () => void;
}) {
  return (
    <Card tone={dark ? 'night' : 'default'} onClick={onClick} className="h-full flex flex-col min-h-[132px]">
      <div className={cn('flex items-center gap-2 text-[12.5px]', dark ? 'text-white/70' : 'text-ink-3')}>
        <span className={cn('grid place-items-center size-7 rounded-xl', dark ? 'bg-white/10 text-accent' : 'bg-brand-soft text-brand')}>{icon}</span>
        {label}
      </div>
      <div className="mt-auto pt-4 flex items-baseline gap-1.5">
        <span className={cn('num font-light tracking-tight leading-none', small ? 'text-[24px]' : 'text-[32px]', dark && 'text-white')}>{value}</span>
        {unit && <span className={cn('text-[12px]', dark ? 'text-white/60' : 'text-ink-3')}>{unit}</span>}
      </div>
      {sub && <div className={cn('mt-2 text-[11.5px]', dark ? 'text-white/70' : 'text-ink-3')}>{sub}</div>}
    </Card>
  );
}

// ─── Overview tab ────────────────────────────────────────────────────────────

function OverviewTab({ lang, client, goals, projects, reports, stakeholders, goalsWithoutProjects }: {
  lang: Lang; client: Client; goals: ClientGoal[]; projects: Project[]; reports: Report[]; stakeholders: Stakeholder[];
  goalsWithoutProjects: number;
}) {
  const isAr = lang === 'ar';
  const activeGoals = goals.filter(g => g.status === 'active').length;
  const avgProgress = goals.length
    ? Math.round(goals.reduce((a, b) => a + (b.progressPercentage ?? 0), 0) / goals.length)
    : 0;

  const texts = (items: unknown[] | undefined) =>
    (items ?? []).map(x => (typeof x === 'string' ? x : tx(x as { ar: string; en?: string }, lang))).filter(Boolean);

  // Activity feed from real records (ref 13)
  const events: { at: Date; item: Omit<FeedItem, 'when' | 'whenSub'> }[] = [];
  for (const r of reports) { const d = toDate(r.createdAt); if (d) events.push({ at: d, item: { id: `r-${r.id}`, icon: <FileText className="size-3.5" />, title: tx(r.title, lang) || (isAr ? 'تقرير' : 'Report'), body: isAr ? 'أُنشئ تقرير للعميل' : 'Report created', tags: <StatusChip map={REPORT_STATUS} value={r.status} lang={lang} size="xs" /> } }); }
  for (const p of projects) { const d = toDate(p.createdAt); if (d) events.push({ at: d, item: { id: `p-${p.id}`, icon: <FolderKanban className="size-3.5" />, title: tx(p.name, lang), body: isAr ? 'أُضيف مشروع' : 'Project added', tags: <StatusChip map={PROJECT_STATUS} value={p.status} lang={lang} size="xs" /> } }); }
  for (const g of goals) { const d = toDate(g.createdAt); if (d) events.push({ at: d, item: { id: `g-${g.id}`, icon: <Target className="size-3.5" />, title: tx(g.name, lang), body: isAr ? 'أُضيف هدف' : 'Goal added' } }); }
  for (const s of stakeholders) { const d = toDate(s.createdAt); if (d) events.push({ at: d, item: { id: `s-${s.id}`, icon: <Users2 className="size-3.5" />, title: s.name, body: isAr ? 'أُضيف صاحب مصلحة' : 'Stakeholder added' } }); }
  const feed: FeedItem[] = events.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 8).map(e => ({
    ...e.item,
    when: fmtDate(e.at, lang, { day: 'numeric', month: 'short' }),
    whenSub: String(e.at.getFullYear()),
  }));

  return (
    <div className="space-y-4">
      {goalsWithoutProjects > 0 && (
        <Alert tone="warn" icon={<TriangleAlert className="size-4" />}>
          {isAr ? `${fmtNum(goalsWithoutProjects, lang)} هدف نشط دون مشاريع مرتبطة` : `${goalsWithoutProjects} active goal(s) have no linked projects`}
        </Alert>
      )}

      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 space-y-4">
          {goals.length > 0 && (
            <Rise>
              <Card>
                <CardHead title={isAr ? 'متوسط تحقق الأهداف' : 'Average goal progress'}
                  subtitle={isAr ? `${fmtNum(activeGoals, lang)} هدف نشط من أصل ${fmtNum(goals.length, lang)}` : `${activeGoals} active of ${goals.length} goals`} />
                <RulerBar label={isAr ? 'نسبة التحقق' : 'Progress'} value={avgProgress} target={70} />
              </Card>
            </Rise>
          )}

          <Stagger className="grid md:grid-cols-3 gap-4">
            <ListCard icon={<Crosshair className="size-4" />} tone="brand" title={isAr ? 'الأولويات الاستراتيجية' : 'Strategic priorities'}
              items={texts(client.strategicPriorities)} empty={isAr ? 'لم تُضَف أولويات بعد' : 'No priorities added yet'} />
            <ListCard icon={<Zap className="size-4" />} tone="bad" title={isAr ? 'التحديات الرئيسية' : 'Pain points'}
              items={texts(client.painPoints)} empty={isAr ? 'لم تُضَف تحديات بعد' : 'No pain points added yet'} />
            <ListCard icon={<CheckCircle2 className="size-4" />} tone="ok" title={isAr ? 'معايير النجاح' : 'Success criteria'}
              items={texts(client.successCriteria)} empty={isAr ? 'لم تُضَف معايير بعد' : 'No criteria added yet'} />
          </Stagger>

          {(client.website || client.notes) && (
            <Rise>
              <Card>
                {client.website && (
                  <a href={client.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[13px] text-info hover:underline break-all">
                    <Globe className="size-4 shrink-0" />{client.website}
                  </a>
                )}
                {client.notes && <p className={cn('text-[13px] text-ink-2 leading-relaxed', client.website && 'mt-2')}>{client.notes}</p>}
              </Card>
            </Rise>
          )}
        </div>

        <Rise className="xl:col-span-4">
          <Card className="h-full">
            <CardHead title={isAr ? 'آخر النشاطات' : 'Recent activity'} icon={<Sparkles className="size-4" />} />
            <Feed items={feed} lang={lang} />
          </Card>
        </Rise>
      </Stagger>
    </div>
  );
}

function ListCard({ icon, tone, title, items, empty }: { icon: React.ReactNode; tone: Tone; title: string; items: string[]; empty: string }) {
  const dot = tone === 'bad' ? 'bg-bad' : tone === 'ok' ? 'bg-ok' : 'bg-brand';
  return (
    <Rise>
      <Card className="h-full">
        <CardHead title={title} icon={<Chip tone={tone} size="xs" className="px-1.5">{icon}</Chip>} />
        {items.length === 0 ? (
          <p className="text-[12.5px] text-ink-3">{empty}</p>
        ) : (
          <ul className="space-y-2">
            {items.map((t, i) => (
              <li key={i} className="flex items-start gap-2 text-[13px] text-ink-2 leading-relaxed">
                <span className={cn('mt-[7px] size-1.5 rounded-full shrink-0', dot)} />{t}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Rise>
  );
}

// ─── Stakeholders tab ────────────────────────────────────────────────────────

const SH_TYPE_OPTIONS: StakeholderType[] = ['decision_maker', 'sponsor', 'technical_contact', 'reviewer', 'other'];
const AUTH_OPTIONS: StakeholderAuthorityLevel[] = ['high', 'medium', 'low'];

const FREQ_OPTIONS: { value: CommunicationPreference['frequency']; ar: string; en: string }[] = [
  { value: 'daily',     ar: 'يومي',        en: 'Daily' },
  { value: 'weekly',    ar: 'أسبوعي',      en: 'Weekly' },
  { value: 'bi_weekly', ar: 'كل أسبوعين', en: 'Bi-weekly' },
  { value: 'monthly',   ar: 'شهري',        en: 'Monthly' },
  { value: 'as_needed', ar: 'عند الحاجة', en: 'As needed' },
];

const CHANNEL_OPTIONS: { value: CommunicationPreference['channel']; ar: string; en: string }[] = [
  { value: 'email',     ar: 'البريد الإلكتروني', en: 'Email' },
  { value: 'phone',     ar: 'الهاتف',            en: 'Phone' },
  { value: 'whatsapp',  ar: 'واتساب',            en: 'WhatsApp' },
  { value: 'teams',     ar: 'Teams',             en: 'Teams' },
  { value: 'zoom',      ar: 'Zoom',              en: 'Zoom' },
  { value: 'in_person', ar: 'حضوري',             en: 'In person' },
];

type SHForm = CreateStakeholderInput | UpdateStakeholderInput;

function StakeholderFields({ lang, f, setF }: { lang: Lang; f: SHForm; setF: (v: SHForm) => void }) {
  const isAr = lang === 'ar';
  const cf = f as Partial<CreateStakeholderInput>;
  const pref = cf.communicationPreference ?? { channel: 'email', frequency: 'monthly' };
  const dmLow = !!cf.isDecisionMaker && cf.authorityLevel === 'low';
  return (
    <div className="space-y-4">
      <FormGrid cols={3}>
        <Field label={isAr ? 'الاسم' : 'Name'} required>
          <Input value={cf.name ?? ''} placeholder={isAr ? 'الاسم الكامل' : 'Full name'} onChange={e => setF({ ...cf, name: e.target.value } as SHForm)} />
        </Field>
        <Field label={isAr ? 'المسمى الوظيفي' : 'Job title'} required>
          <Input value={cf.role ?? ''} placeholder={isAr ? 'مثال: وكيل الوزارة' : 'e.g. VP Engineering'} onChange={e => setF({ ...cf, role: e.target.value } as SHForm)} />
        </Field>
        <Field label={isAr ? 'البريد الإلكتروني' : 'Email'} required>
          <Input type="email" dir="ltr" value={cf.email ?? ''} onChange={e => setF({ ...cf, email: e.target.value } as SHForm)} />
        </Field>
        <Field label={isAr ? 'رقم الهاتف' : 'Phone'}>
          <Input dir="ltr" value={cf.phone ?? ''} placeholder="+966-5X-XXX-XXXX" onChange={e => setF({ ...cf, phone: e.target.value } as SHForm)} />
        </Field>
        <Field label={isAr ? 'نوع المشاركة' : 'Stakeholder type'} required>
          <Select value={cf.stakeholderType ?? 'other'} onChange={e => setF({ ...cf, stakeholderType: e.target.value as StakeholderType } as SHForm)}>
            {SH_TYPE_OPTIONS.map(t => <option key={t} value={t}>{STAKEHOLDER_TYPE[t][lang]}</option>)}
          </Select>
        </Field>
        <Field label={isAr ? 'مستوى الصلاحية' : 'Authority level'}>
          <Select invalid={dmLow} value={cf.authorityLevel ?? 'medium'} onChange={e => setF({ ...cf, authorityLevel: e.target.value as StakeholderAuthorityLevel } as SHForm)}>
            {AUTH_OPTIONS.map(a => <option key={a} value={a}>{AUTH_LEVEL[a][lang]}</option>)}
          </Select>
        </Field>
      </FormGrid>

      <FormGrid>
        <Field label={isAr ? 'قناة التواصل المفضلة' : 'Preferred channel'}>
          <Select value={pref.channel ?? 'email'} onChange={e => setF({ ...cf, communicationPreference: { ...pref, channel: e.target.value as CommunicationPreference['channel'] } } as SHForm)}>
            {CHANNEL_OPTIONS.map(c => <option key={c.value} value={c.value}>{c[lang]}</option>)}
          </Select>
        </Field>
        <Field label={isAr ? 'وتيرة التواصل' : 'Frequency'}>
          <Select value={pref.frequency ?? 'monthly'} onChange={e => setF({ ...cf, communicationPreference: { ...pref, frequency: e.target.value as CommunicationPreference['frequency'] } } as SHForm)}>
            {FREQ_OPTIONS.map(o => <option key={o.value} value={o.value}>{o[lang]}</option>)}
          </Select>
        </Field>
      </FormGrid>

      <div className={cn('flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 transition-colors', cf.isDecisionMaker ? 'bg-warn/10 border-warn/30' : 'bg-surface-2 border-line')}>
        <Toggle checked={!!cf.isDecisionMaker} onChange={v => setF({ ...cf, isDecisionMaker: v } as SHForm)}
          label={<span className={cn('inline-flex items-center gap-1.5', cf.isDecisionMaker && 'font-semibold text-warn')}><Star className="size-3.5" />{isAr ? 'صاحب قرار رئيسي' : 'Primary decision maker'}</span>} />
        {cf.isDecisionMaker && <span className="ms-auto text-[11.5px] text-warn">{isAr ? 'يتسلّم التقارير الرئيسية' : 'Receives key reports'}</span>}
      </div>

      {dmLow && (
        <Alert tone="bad" icon={<TriangleAlert className="size-4" />}>
          {isAr ? 'يجب أن يكون مستوى صلاحية صاحب القرار متوسطًا أو عاليًا' : 'Decision makers must have medium or high authority'}
        </Alert>
      )}
    </div>
  );
}

function StakeholdersTab({ lang, stakeholders, onAdd, onEdit, onDeactivate }: {
  lang: Lang; stakeholders: Stakeholder[]; onAdd: () => void; onEdit: (s: Stakeholder) => void; onDeactivate: (id: string) => void;
}) {
  const isAr = lang === 'ar';
  return (
    <Card>
      <CardHead
        title={isAr ? `أصحاب المصلحة (${fmtNum(stakeholders.length, lang)})` : `Stakeholders (${stakeholders.length})`}
        subtitle={isAr ? 'يحدد أصحاب المصلحة مَن يُشرَك في القرارات والتقارير.' : 'Stakeholders define who is involved in decisions and reports.'}
        action={<Button size="sm" icon={<UserPlus className="size-3.5" />} onClick={onAdd}>{isAr ? 'إضافة شخص' : 'Add person'}</Button>}
      />
      {stakeholders.length === 0 ? (
        <EmptyState lang={lang} icon={<Users2 className="size-6" />}
          title={isAr ? 'لا يوجد أصحاب مصلحة بعد' : 'No stakeholders yet'}
          body={isAr ? 'أصحاب المصلحة هم من يعتمد الأهداف والقرارات ويتسلّم التقارير. أضف صاحب قرار واحدًا على الأقل للبدء.' : 'Stakeholders approve goals, make decisions and receive reports. Add at least one decision maker to get started.'}
          action={<Button onClick={onAdd} icon={<Plus className="size-4" />}>{isAr ? 'إضافة أول شخص' : 'Add first stakeholder'}</Button>} />
      ) : (
        <Stagger className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {stakeholders.map(s => (
            <Rise key={s.id}><PersonCard s={s} lang={lang} onEdit={() => onEdit(s)} onDeactivate={() => onDeactivate(s.id)} /></Rise>
          ))}
        </Stagger>
      )}
    </Card>
  );
}

/** Person card with contact buttons (ref 7) */
function PersonCard({ s, lang, onEdit, onDeactivate }: { s: Stakeholder; lang: Lang; onEdit: () => void; onDeactivate: () => void }) {
  const isAr = lang === 'ar';
  const channel = CHANNEL_OPTIONS.find(c => c.value === (s.communicationPreference?.channel ?? 'email'));
  return (
    <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.25, ease: EASE }}
      className={cn('h-full rounded-inner border p-4 flex flex-col', s.isDecisionMaker ? 'bg-warn/5 border-warn/30' : 'bg-surface-2 border-line/70')}>
      <div className="flex items-start gap-3">
        <div className="relative">
          <Avatar name={s.name} size={44} />
          {s.isDecisionMaker && <span className="absolute -bottom-1 -end-1 grid place-items-center size-5 rounded-full bg-warn text-white ring-2 ring-surface"><Star className="size-3" /></span>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[14px] truncate">{s.name}</div>
          <div className="text-[12px] text-ink-3 truncate">{s.role || '—'}</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-3">
        {s.isDecisionMaker && <Chip tone="warn" size="xs" icon={<Star className="size-3" />}>{isAr ? 'صاحب قرار' : 'Decision maker'}</Chip>}
        <StatusChip map={STAKEHOLDER_TYPE} value={s.stakeholderType} lang={lang} size="xs" dot={false} />
        <StatusChip map={AUTH_LEVEL} value={s.authorityLevel as string} lang={lang} size="xs" dot={false} />
      </div>
      <div className="mt-3 space-y-1 text-[12px] text-ink-2 min-w-0">
        <div className="flex items-center gap-1.5 truncate" dir="ltr"><Mail className="size-3.5 text-ink-3 shrink-0" /><span className="truncate">{s.email}</span></div>
        {s.phone && <div className="flex items-center gap-1.5 truncate" dir="ltr"><Phone className="size-3.5 text-ink-3 shrink-0" /><span className="truncate num">{s.phone}</span></div>}
        <div className="flex items-center gap-1.5 text-ink-3"><Radio className="size-3.5 shrink-0" />{channel ? channel[lang] : (s.communicationPreference?.channel ?? 'email')}</div>
      </div>
      <div className="flex items-center gap-1.5 mt-auto pt-4">
        {s.email && <IconButton label={isAr ? 'مراسلة' : 'Email'} href={`mailto:${s.email}`} className="size-8"><Mail className="size-3.5" /></IconButton>}
        {s.phone && <IconButton label={isAr ? 'اتصال' : 'Call'} href={`tel:${s.phone}`} className="size-8"><Phone className="size-3.5" /></IconButton>}
        <div className="flex-1" />
        <Button size="sm" variant="secondary" icon={<Pencil className="size-3" />} onClick={onEdit}>{isAr ? 'تعديل' : 'Edit'}</Button>
        <IconButton label={isAr ? 'إلغاء التفعيل' : 'Deactivate'} variant="ghost" className="size-8 hover:text-bad" onClick={onDeactivate}><UserX className="size-3.5" /></IconButton>
      </div>
    </motion.div>
  );
}

// ─── Goals tab ───────────────────────────────────────────────────────────────

function GoalsTab({ lang, goals, onManage }: { lang: Lang; goals: ClientGoal[]; onManage: () => void }) {
  const isAr = lang === 'ar';
  return (
    <Card>
      <CardHead title={isAr ? `الأهداف (${fmtNum(goals.length, lang)})` : `Goals (${goals.length})`}
        action={<Button size="sm" icon={<Target className="size-3.5" />} onClick={onManage}>{isAr ? 'إدارة الأهداف' : 'Manage goals'}</Button>} />
      {goals.length === 0 ? (
        <EmptyState lang={lang} icon={<Target className="size-6" />}
          title={isAr ? 'لا توجد أهداف بعد' : 'No goals yet'}
          body={isAr ? 'الأهداف هي الأساس الذي يُبنى عليه كل مشروع.' : 'Goals are the foundation for every project.'}
          action={<Button onClick={onManage} icon={<Plus className="size-4" />}>{isAr ? 'إضافة أول هدف' : 'Add first goal'}</Button>} />
      ) : (
        <Stagger className="grid lg:grid-cols-2 gap-3">
          {goals.map(goal => {
            const pct = goal.progressPercentage ?? 0;
            const noProjects = !goal.linkedProjectIds || goal.linkedProjectIds.length === 0;
            const kpiName = goal.kpiName ? tx(goal.kpiName, lang) : '';
            return (
              <Rise key={goal.id}>
                <div className="h-full rounded-inner bg-surface-2 border border-line/70 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-[14px] leading-snug">{tx(goal.name, lang)}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <StatusChip map={PRIORITY} value={goal.priority} lang={lang} size="xs" />
                        <StatusChip map={GOAL_STATUS} value={goal.status} lang={lang} size="xs" dot={false} />
                      </div>
                      {goal.ownerName && <div className="text-[12px] text-ink-3 mt-1.5">{goal.ownerName}{goal.ownerRole && ` · ${goal.ownerRole}`}</div>}
                    </div>
                    <span className={cn('num text-[22px] font-light leading-none shrink-0', pct >= 70 ? 'text-ok' : pct >= 40 ? 'text-warn' : 'text-bad')}>{fmtNum(pct, lang)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden mt-3">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, pct)}%` }} transition={{ duration: 0.8, ease: EASE }}
                      className={cn('h-full rounded-full', pct >= 70 ? 'bg-ok' : pct >= 40 ? 'bg-warn' : 'bg-bad')} />
                  </div>
                  {kpiName && (
                    <StatStrip className="mt-3 bg-surface" items={[
                      { label: isAr ? 'المؤشر' : 'KPI', value: <span className="text-[12.5px] font-normal">{kpiName}</span> },
                      { label: isAr ? 'الحالي' : 'Current', value: `${fmtNum(goal.currentValue ?? 0, lang)} ${goal.unit ?? ''}` },
                      { label: isAr ? 'المستهدف' : 'Target', value: `${fmtNum(goal.targetValue ?? 0, lang)} ${goal.unit ?? ''}` },
                    ]} />
                  )}
                  {noProjects && goal.status === 'active' && (
                    <Chip tone="warn" size="xs" className="mt-3" icon={<TriangleAlert className="size-3" />}>
                      {isAr ? 'لا توجد مشاريع مرتبطة بهذا الهدف' : 'No projects linked to this goal'}
                    </Chip>
                  )}
                </div>
              </Rise>
            );
          })}
        </Stagger>
      )}
    </Card>
  );
}

// ─── Projects tab ────────────────────────────────────────────────────────────

function ProjectsTab({ lang, projects, goals, onNewProject, onOpenProject }: {
  lang: Lang; projects: Project[]; goals: ClientGoal[]; onNewProject: () => void; onOpenProject: (id: string) => void;
}) {
  const isAr = lang === 'ar';
  const goalNames = (p: Project) => (p.linkedGoalIds ?? [])
    .map(gId => goals.find(g => g.id === gId))
    .filter(Boolean)
    .map(g => tx(g!.name, lang))
    .join('، ');

  const columns: Column<Project>[] = [
    {
      key: 'name', header: isAr ? 'المشروع' : 'Project', sort: p => tx(p.name, lang),
      cell: p => (
        <div className="min-w-[220px]">
          <div className="font-medium line-clamp-1">{tx(p.name, lang)}</div>
          <div className="text-[11.5px] text-ink-3 truncate"><span className="num">{p.ref}</span>{goalNames(p) && <> · <Target className="size-3 inline-block -mt-0.5" /> {goalNames(p)}</>}</div>
        </div>
      ),
    },
    {
      key: 'progress', header: isAr ? 'التقدم' : 'Progress', sort: p => p.progressPercentage ?? p.completionPercentage ?? 0,
      cell: p => {
        const v = p.progressPercentage ?? p.completionPercentage ?? 0;
        return (
          <div className="flex items-center gap-2 min-w-[120px]">
            <div className="h-1.5 flex-1 rounded-full bg-surface-3 overflow-hidden">
              <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, v)}%` }} transition={{ duration: 0.8, ease: EASE }}
                className={cn('h-full rounded-full', v >= 70 ? 'bg-ok' : v >= 40 ? 'bg-warn' : 'bg-bad')} />
            </div>
            <span className="num text-[12px] text-ink-2 w-9 text-end">{Math.round(v)}%</span>
          </div>
        );
      },
    },
    { key: 'end', header: isAr ? 'النهاية' : 'End', hideBelow: 'md', sort: p => toDate(p.endDate)?.getTime() ?? 0, cell: p => <span className="num text-[12.5px] text-ink-2">{fmtDate(p.endDate, lang)}</span> },
    { key: 'rag', header: isAr ? 'الصحة' : 'Health', sort: p => ({ red: 0, amber: 1, green: 2 } as Record<string, number>)[p.ragStatus ?? 'green'], cell: p => <StatusChip map={RAG} value={p.ragStatus ?? 'green'} lang={lang} size="xs" /> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: p => p.status, cell: p => <StatusChip map={PROJECT_STATUS} value={p.status} lang={lang} size="xs" dot={false} /> },
  ];

  return (
    <Card>
      <CardHead title={isAr ? `المشاريع (${fmtNum(projects.length, lang)})` : `Projects (${projects.length})`}
        action={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={onNewProject}>{isAr ? 'مشروع جديد' : 'New project'}</Button>} />
      <DataTable lang={lang} rows={projects} columns={columns} rowKey={p => p.id} onRowClick={p => onOpenProject(p.id)}
        empty={<EmptyState lang={lang} icon={<FolderKanban className="size-6" />}
          title={isAr ? 'لا توجد مشاريع مرتبطة بهذا العميل' : 'No projects linked to this client'}
          action={<Button onClick={onNewProject} icon={<Plus className="size-4" />}>{isAr ? 'إنشاء مشروع' : 'Create project'}</Button>} />} />
    </Card>
  );
}

// ─── Reports tab ─────────────────────────────────────────────────────────────

function ReportsTab({ lang, reports, onNew, onOpen }: { lang: Lang; reports: Report[]; onNew: () => void; onOpen: (id: string) => void }) {
  const isAr = lang === 'ar';
  const columns: Column<Report>[] = [
    { key: 'title', header: isAr ? 'التقرير' : 'Report', sort: r => tx(r.title, lang), cell: r => <span className="font-medium line-clamp-1 min-w-[220px] block">{tx(r.title, lang) || '—'}</span> },
    { key: 'created', header: isAr ? 'تاريخ الإنشاء' : 'Created', sort: r => toDate(r.createdAt)?.getTime() ?? 0, cell: r => <span className="num text-[12.5px] text-ink-2">{fmtDate(r.createdAt, lang)}</span> },
    { key: 'delivered', header: isAr ? 'تاريخ التسليم' : 'Delivered', hideBelow: 'md', sort: r => toDate(r.deliveredAt)?.getTime() ?? 0, cell: r => <span className="num text-[12.5px] text-ink-3">{fmtDate(r.deliveredAt, lang)}</span> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: r => r.status, cell: r => <StatusChip map={REPORT_STATUS} value={r.status} lang={lang} size="xs" /> },
  ];
  return (
    <Card>
      <CardHead title={isAr ? `التقارير (${fmtNum(reports.length, lang)})` : `Reports (${reports.length})`}
        action={<Button size="sm" variant="dark" icon={<FileText className="size-3.5" />} onClick={onNew}>{isAr ? 'تقرير جديد' : 'New report'}</Button>} />
      <DataTable lang={lang} rows={reports} columns={columns} rowKey={r => r.id} onRowClick={r => onOpen(r.id)} initialSort={{ key: 'created', dir: 'desc' }}
        empty={<EmptyState lang={lang} icon={<FileText className="size-6" />}
          title={isAr ? 'لا توجد تقارير لهذا العميل' : 'No reports for this client'}
          body={isAr ? 'أنشئ التقرير الأول ليتابع العميل التقدم المحرز.' : 'Create the first report so the client can follow progress.'}
          action={<Button onClick={onNew} icon={<Plus className="size-4" />}>{isAr ? 'إنشاء تقرير' : 'Create report'}</Button>} />} />
    </Card>
  );
}

// ─── Edit client form ────────────────────────────────────────────────────────

const SECTOR_OPTS: string[] = ['government', 'semi_government', 'healthcare', 'education', 'finance', 'technology', 'energy', 'infrastructure', 'private', 'other'];
const TYPE_OPTS: string[] = ['government', 'semi_gov', 'private', 'internal', 'ngo', 'other'];
const STATUS_OPTS: ClientStatus[] = ['draft', 'active', 'on_hold', 'archived'];
const RAG_OPTS: RAGStatus[] = ['green', 'amber', 'red'];

function toLines(items: unknown[] | undefined): string {
  return (items ?? []).map(x => (typeof x === 'string' ? x : ((x as { ar?: string; en?: string }).ar || (x as { en?: string }).en || ''))).join('\n');
}
function fromLines(text: string): { ar: string; en: string }[] {
  return text.split('\n').map((l: string) => l.trim()).filter(Boolean).map((l: string) => ({ ar: l, en: l }));
}

function EditForm({ lang, form, setForm, error, saving, draft, onSubmit, onCancel }: {
  lang: Lang; form: UpdateClientInput; setForm: (f: UpdateClientInput) => void;
  error: string; saving: boolean; draft: FormDraft; onSubmit: (e: React.FormEvent) => void; onCancel: () => void;
}) {
  const isAr = lang === 'ar';
  const name = (form.name ?? { ar: '', en: '' }) as { ar: string; en: string };
  return (
    <>
      <DraftNotice draft={draft} />
      <form onSubmit={onSubmit} className="space-y-4">
        <FormGrid>
          <Field label={isAr ? 'الاسم بالعربية' : 'Name (Arabic)'}>
            <Input value={name.ar} dir="rtl" onChange={e => setForm({ ...form, name: { ar: e.target.value, en: name.en } })} />
          </Field>
          <Field label={isAr ? 'الاسم بالإنجليزية' : 'Name (English)'}>
            <Input value={name.en} dir="ltr" onChange={e => setForm({ ...form, name: { ar: name.ar, en: e.target.value } })} />
          </Field>
        </FormGrid>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={isAr ? 'النوع' : 'Type'}>
            <Select value={form.type ?? ''} onChange={e => setForm({ ...form, type: e.target.value as ClientType })}>
              {TYPE_OPTS.map(t => <option key={t} value={t}>{labelOf(TYPE_LABELS, t, lang)}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'القطاع' : 'Sector'}>
            <Select value={form.sector ?? ''} onChange={e => setForm({ ...form, sector: e.target.value as ClientSector })}>
              {SECTOR_OPTS.map(s => <option key={s} value={s}>{labelOf(SECTOR_LABELS, s, lang)}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الحالة' : 'Status'}>
            <Select value={form.status ?? 'active'} onChange={e => setForm({ ...form, status: e.target.value as ClientStatus })}>
              {STATUS_OPTS.map(s => <option key={s} value={s}>{CLIENT_STATUS[s][lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'صحة العلاقة' : 'Health'}>
            <Select value={(form.relationshipHealth as string) ?? 'green'} onChange={e => setForm({ ...form, relationshipHealth: e.target.value as RAGStatus })}>
              {RAG_OPTS.map(r => <option key={r} value={r}>{HEALTH[r][lang]}</option>)}
            </Select>
          </Field>
        </div>
        <FormGrid cols={3}>
          <Field label={isAr ? 'الأولويات الاستراتيجية' : 'Strategic priorities'} hint={isAr ? 'سطر لكل أولوية' : 'One per line'}>
            <Textarea value={toLines(form.strategicPriorities)} onChange={e => setForm({ ...form, strategicPriorities: fromLines(e.target.value) })} />
          </Field>
          <Field label={isAr ? 'التحديات الرئيسية' : 'Pain points'} hint={isAr ? 'سطر لكل تحدٍّ' : 'One per line'}>
            <Textarea value={toLines(form.painPoints)} onChange={e => setForm({ ...form, painPoints: fromLines(e.target.value) })} />
          </Field>
          <Field label={isAr ? 'معايير النجاح' : 'Success criteria'} hint={isAr ? 'سطر لكل معيار' : 'One per line'}>
            <Textarea value={toLines(form.successCriteria)} onChange={e => setForm({ ...form, successCriteria: fromLines(e.target.value) })} />
          </Field>
        </FormGrid>
        <Field label={isAr ? 'الموقع الإلكتروني' : 'Website'}>
          <Input dir="ltr" value={form.website ?? ''} placeholder="https://…" onChange={e => setForm({ ...form, website: e.target.value })} />
        </Field>
        {error && <Alert tone="bad">{error}</Alert>}
        <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-line">
          <Button type="submit" loading={saving} icon={<Save className="size-4" />}>{isAr ? 'حفظ' : 'Save'}</Button>
          <SaveDraftButton draft={draft} />
          <Button type="button" variant="ghost" onClick={onCancel}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
        </div>
      </form>
    </>
  );
}
