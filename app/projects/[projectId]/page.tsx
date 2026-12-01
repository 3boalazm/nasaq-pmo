'use client';

/**
 * Project workspace — UI v2. Refs 8 (entity hero + tabs, marker bar), 11 (journey
 * stepper), 7 (completion ring + checklist), 12 (team avatars), 5 (stacked
 * readiness card), 13 (activity feed). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ChevronLeft, ChevronRight, ArrowRight, ArrowLeft, Pencil, Check, X, Plus, Target, ShieldAlert, Scale,
  Package, Users, Wallet, Flame, Hourglass, Gauge as GaugeIcon, Tag, Activity, Handshake, ListChecks,
  FileText, Link2, StickyNote, BadgeCheck, CalendarDays, BarChart3, Image as ImageIcon, Paperclip,
  ExternalLink, Gem, Library, Archive, Trash2, Pause, CircleSlash, Sparkles, Clock,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  getProject, updateRAGStatus, updateProgress, updateProject,
} from '@/lib/services/projectService';
import {
  getDeliverablesByProject, submitForReview, startWork,
  acceptDeliverable, rejectDeliverable,
} from '@/lib/services/deliverableService';
import { getClient, getStakeholders } from '@/lib/services/clientService';
import { getGoals } from '@/lib/services/goalService';
import {
  createRisk, updateRiskStatus, deleteRisk, calcRiskLevel,
  type CreateRiskInput,
} from '@/lib/services/riskService';
import {
  createDecision, closeDecision, deferDecision,
  cancelDecision, isOverdue, type CreateDecisionInput,
} from '@/lib/services/decisionService';
import { getBenefitsForProject, createBenefit, type CreateBenefitInput } from '@/lib/services/benefitService';
import { assessProjectGovernanceReadiness } from '@/lib/services/governanceReadinessService';
import { getStandardAlignments, getStandardFrameworks } from '@/lib/services/standardsAlignmentService';
import {
  getClosureRecordForProject,
  createOrUpdateClosureRecord,
  assessClosureReadiness,
  type ClosureRecordInput,
  type ClosureReadinessContext,
} from '@/lib/services/closureService';
import type { GovernanceReadinessResult } from '@/lib/types';
import { getEvidenceItems, createEvidenceItem, type CreateEvidenceItemInput } from '@/lib/services/evidenceService';
import { getRaciAssignments, createRaciAssignment, type CreateRaciInput } from '@/lib/services/accountabilityService';
import {
  collection, getDocs, query, where, orderBy,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import { CLIENT_ENGAGEMENT_CHECKLIST } from '@/lib/services/engagementService';
import OrganizationContextCard from '@/components/projects/OrganizationContextCard';
import NasaqExecutionCard from '@/components/projects/NasaqExecutionCard';
import ProjectClassificationBadge from '@/components/projects/ProjectClassificationBadge';
import type {
  Project, Client, ClientGoal, Stakeholder,
  RAGStatus, Risk, Decision, Deliverable, RiskStatus, RiskType, Benefit, EvidenceItem, RaciAssignment,
  StandardAlignment, StandardFramework,
  ProjectClosureRecord, ClosureReadinessResult,
} from '@/lib/types';
import { AppShell } from '@/components/shell/Shell';
import {
  Card, CardHead, Button, IconButton, Chip, Avatar, AvatarStack, StatusChip, Stagger, Rise, KpiCard,
  EntityHero, HeroChip, PillTabs, StatStrip, MiniStat, DataTable, EmptyState, ErrorState, PageSkeleton, Skeleton,
  Ring, MarkerBar, ProgressRow, SplitProgress, Legend, C, JourneyStepper, Checklist, Feed, StackCard,
  Modal, Field, FormGrid, Input, Select, Textarea, Alert,
  PROJECT_STATUS, RAG, PRIORITY, RISK_STATUS, RISK_TYPE, DELIVERABLE_STATUS, DECISION_STATUS, BENEFIT_STATUS,
  tx, toDate, fmtDate, fmtNum, daysUntil, cn, motion, EASE,
  type Column, type Lang, type StatusMeta, type Tone, type CheckItem, type FeedItem, type TabItem,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'ملف المشروع', en: 'Project workspace' };

// --- Tab type -----------------------------------------------------------------

type Tab = 'overview' | 'charter' | 'deliverables' | 'tasks' | 'risks' | 'decisions' | 'reports' | 'benefits' | 'evidence' | 'raci' | 'standards' | 'closure';

// --- Helpers ------------------------------------------------------------------

function getName(v: string | { ar: string; en?: string } | undefined, isAr: boolean): string {
  return tx(v, isAr ? 'ar' : 'en');
}

function daysRemaining(endDate: unknown): number | null {
  const d = toDate(endDate);
  if (!d) return null;
  return Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

/** Lifecycle stage from status + progress (ref 11) */
const LIFECYCLE = {
  ar: [{ label: 'التخطيط' }, { label: 'التنفيذ' }, { label: 'المتابعة والرقابة' }, { label: 'الإغلاق' }],
  en: [{ label: 'Planning' }, { label: 'Execution' }, { label: 'Monitoring' }, { label: 'Closure' }],
};
function lifecycleStage(p: Project): number {
  const pct = p.progressPercentage ?? p.completionPercentage ?? 0;
  if (p.status === 'completed') return 3;
  if (p.status === 'planned') return 0;
  return pct >= 60 ? 2 : 1;
}

const RAG_DOT: Record<RAGStatus, string> = { green: 'bg-ok', amber: 'bg-warn', red: 'bg-bad' };
const RAG_PICK: Record<RAGStatus, string> = {
  green: 'border-ok bg-ok/10 text-ok font-semibold',
  amber: 'border-warn bg-warn/10 text-warn font-semibold',
  red:   'border-bad bg-bad/10 text-bad font-semibold',
};

const m = (ar: string, en: string, tone: Tone): StatusMeta => ({ ar, en, tone });

/** Small native select that fits inside table rows */
function MiniSelect({ value, onChange, disabled, label, children }: {
  value: string; onChange: (v: string) => void; disabled?: boolean; label: string; children: React.ReactNode;
}) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)}
      className="h-8 rounded-full border border-line bg-surface-2 ps-3 pe-7 text-[12px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 cursor-pointer disabled:opacity-50">
      {children}
    </select>
  );
}

function TabSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-card" />)}</div>
      <Skeleton className="h-64 rounded-card" />
    </div>
  );
}

/** Footer used by every create/edit modal */
function FormFooter({ draft, onCancel, onSave, saving, disabled, isAr, saveLabel }: {
  draft: FormDraft; onCancel: () => void; onSave: () => void;
  saving: boolean; disabled?: boolean; isAr: boolean; saveLabel?: string;
}) {
  return (
    <>
      <SaveDraftButton draft={draft} />
      <div className="flex-1" />
      <Button variant="secondary" onClick={onCancel}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
      <Button onClick={onSave} loading={saving} disabled={disabled} icon={<Check className="size-4" />}>{saveLabel ?? (isAr ? 'حفظ' : 'Save')}</Button>
    </>
  );
}

// --- Page ---------------------------------------------------------------------

export default function ProjectWorkspacePage() {
  const params    = useParams();
  const { user, profile, isLoading, locale } = useAuth();
  const projectId = params.projectId as string;
  const isAr      = locale === 'ar';
  const lang: Lang = isAr ? 'ar' : 'en';
  const dir       = isAr ? 'rtl' : 'ltr';

  const [project,      setProject]      = useState<Project | null>(null);
  const [client,       setClient]       = useState<Client | null>(null);
  const [goals,        setGoals]        = useState<ClientGoal[]>([]);
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [risks,        setRisks]        = useState<Risk[]>([]);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [decisions,    setDecisions]    = useState<Decision[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [tab,          setTab]          = useState<Tab>('overview');

  // RAG modal
  const [showRAGModal, setShowRAGModal] = useState(false);
  const [newRAG,       setNewRAG]       = useState<RAGStatus>('green');
  const [ragComment,   setRagComment]   = useState('');
  const [ragSaving,    setRagSaving]    = useState(false);
  const [ragError,     setRagError]     = useState('');

  // Progress edit
  const [editProgress, setEditProgress] = useState(false);
  const [progressVal,  setProgressVal]  = useState(0);
  const [progSaving,   setProgSaving]   = useState(false);

  // -- Load ------------------------------------------------------------------

  const loadAll = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError('');
    try {
      const p = await getProject(profile.orgId, projectId);
      if (!p) { setError(isAr ? 'المشروع غير موجود' : 'Project not found'); return; }
      setProject(p);
      setProgressVal(p.progressPercentage ?? 0);

      // Load client + related data in parallel
      const clientId = p.clientId;
      const loads: Promise<any>[] = [
        clientId ? getClient(profile.orgId, clientId) : Promise.resolve(null),
        clientId ? getGoals(profile.orgId, clientId)  : Promise.resolve([]),
        clientId ? getStakeholders(profile.orgId, clientId) : Promise.resolve([]),
      ];

      // Deliverables scoped to this project
      getDeliverablesByProject(profile.orgId, projectId)
        .then(d => setDeliverables(d))
        .catch(() => setDeliverables([]));

      // Risks scoped to this project
      loads.push(
        getDocs(query(
          collection(db, COLLECTIONS.risks(profile.orgId)),
          where('projectId', '==', projectId),
          where('isDeleted', '==', false),
          orderBy('createdAt', 'desc')
        )).then(s => s.docs.map(d => ({ id: d.id, ...d.data() } as Risk)))
        .catch(() => [] as Risk[])
      );

      // Decisions scoped to this project
      loads.push(
        getDocs(query(
          collection(db, COLLECTIONS.decisions(profile.orgId)),
          where('linkedProjectId', '==', projectId),
          where('isDeleted', '==', false),
          orderBy('createdAt', 'desc')
        )).then(s => s.docs.map(d => ({ id: d.id, ...d.data() } as Decision)))
        .catch(() => [] as Decision[])
      );

      const [c, g, s, r, dec] = await Promise.all(loads);
      setClient(c);
      setGoals(g ?? []);
      setStakeholders(s ?? []);
      setRisks(r ?? []);
      setDecisions(dec ?? []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [profile, projectId, isAr]);

  useEffect(() => {
    if (!isLoading && user && profile) loadAll();
  }, [isLoading, user, profile, loadAll]);

  // -- RAG update ------------------------------------------------------------

  function openRAGModal() {
    setNewRAG(project?.ragStatus ?? 'green');
    setRagComment(project?.ragReason ?? '');
    setRagError('');
    setShowRAGModal(true);
  }

  async function handleRAGUpdate() {
    if (newRAG === 'red' && !ragComment.trim()) {
      setRagError(isAr ? 'يجب ذكر السبب عندما تكون الحالة متعثرة' : 'A reason is required when the status is off track');
      return;
    }
    setRagSaving(true);
    try {
      await updateRAGStatus(profile!.orgId, projectId, user!.uid, newRAG, ragComment);
      setProject(p => p ? { ...p, ragStatus: newRAG, ragReason: ragComment } : p);
      setShowRAGModal(false);
      setRagComment('');
      setRagError('');
    } finally {
      setRagSaving(false);
    }
  }

  // -- Progress update -------------------------------------------------------

  async function handleProgressSave() {
    setProgSaving(true);
    try {
      await updateProgress(profile!.orgId, projectId, user!.uid, progressVal);
      setProject(p => p ? { ...p, progressPercentage: progressVal } : p);
      setEditProgress(false);
    } finally {
      setProgSaving(false);
    }
  }

  // -- Guards ----------------------------------------------------------------

  if (isLoading || (loading && !project && !error)) {
    return <AppShell pageTitle={PAGE_TITLE}><PageSkeleton kpis={0} panels={2} /></AppShell>;
  }

  if (error) return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div className="space-y-4" dir={dir}>
        <ErrorState lang={lang} message={error} onRetry={loadAll} />
        <Button variant="secondary" href="/projects" icon={isAr ? <ArrowRight className="size-4" /> : <ArrowLeft className="size-4" />}>
          {isAr ? 'العودة إلى المشاريع' : 'Back to projects'}
        </Button>
      </div>
    </AppShell>
  );

  if (!project) return null;

  // -- Derived values --------------------------------------------------------

  const ragKey         = project.ragStatus ?? 'green';
  const pct            = project.progressPercentage ?? 0;
  const daysLeft       = daysRemaining(project.endDate);
  const linkedGoals    = goals.filter(g => (project.linkedGoalIds ?? []).includes(g.id));
  const sponsor        = stakeholders.find(s => s.id === project.sponsorStakeholderId);
  const openRisks      = risks.filter(r => r.status === 'open').length;
  const highRisks      = risks.filter(r => r.status === 'open' && (r.riskLevel === 'critical' || r.riskLevel === 'high')).length;
  const pendingDecs    = decisions.filter(d => d.status === 'pending').length;
  const overdueDecs    = decisions.filter(d =>
    d.status === 'pending' && d.requiredByDate && new Date(d.requiredByDate as any) < new Date()
  ).length;
  const team = Array.from(new Set([sponsor?.name, project.projectManagerId, ...stakeholders.map(s => s.name)].filter(Boolean) as string[]));

  const canEdit = profile?.role === 'org_admin' || profile?.role === 'platform_admin' ||
    profile?.role === 'pmo_director' || profile?.role === 'consultant' ||
    profile?.role === 'project_manager';

  // Tab definitions
  const TABS: { id: Tab; ar: string; en: string; badge?: number; comingSoon?: boolean }[] = [
    { id: 'overview',     ar: 'نظرة عامة',  en: 'Overview' },
    { id: 'charter',      ar: 'الميثاق',     en: 'Charter',      comingSoon: true },
    { id: 'deliverables', ar: 'المخرجات',    en: 'Deliverables' },
    { id: 'tasks',        ar: 'المهام',       en: 'Tasks',        comingSoon: true },
    { id: 'risks',        ar: 'المخاطر',      en: 'Risks',        badge: openRisks },
    { id: 'decisions',    ar: 'القرارات',     en: 'Decisions',    badge: pendingDecs },
    { id: 'benefits',     ar: 'المنافع',      en: 'Benefits' },
    { id: 'evidence',     ar: 'الأدلة',       en: 'Evidence' },
    { id: 'raci',         ar: 'RACI',          en: 'RACI' },
    { id: 'standards',    ar: 'المعايير',     en: 'Standards' },
    { id: 'closure',      ar: 'الإغلاق',      en: 'Closure' },
    { id: 'reports',      ar: 'التقارير',     en: 'Reports',      comingSoon: true },
  ];
  const tabItems: TabItem<Tab>[] = TABS.map(t => ({
    key: t.id,
    count: t.badge && !t.comingSoon ? t.badge : undefined,
    label: t.comingSoon
      ? <span className="inline-flex items-center gap-1 opacity-50">{isAr ? t.ar : t.en}<span className="text-[10px] rounded-full px-1.5 bg-white/10">{isAr ? 'قريبًا' : 'Soon'}</span></span>
      : (isAr ? t.ar : t.en),
  }));
  const pickTab = (k: Tab) => { const t = TABS.find(x => x.id === k); if (t && !t.comingSoon) setTab(k); };

  const Sep = () => <><ChevronLeft className="size-3.5 rtl:block ltr:hidden" /><ChevronRight className="size-3.5 rtl:hidden ltr:block" /></>;
  const ringColor = pct >= 70 ? C.accent : pct >= 40 ? C.warn : C.bad;

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={dir}>
        {/* - Header (ref 8) - */}
        <EntityHero
          eyebrow={
            <nav className="flex flex-wrap items-center gap-1.5" aria-label="breadcrumb">
              <Link href="/projects" className="hover:text-white transition-colors">{isAr ? 'المشاريع' : 'Projects'}</Link>
              {client && <><Sep /><Link href={`/clients/${client.id}`} className="hover:text-white transition-colors">{getName(client.name, isAr)}</Link></>}
              <Sep /><span className="num text-white/80">{project.ref}</span>
            </nav>
          }
          title={getName(project.name, isAr)}
          chips={
            <>
              <StatusChip map={PROJECT_STATUS} value={project.status} lang={lang} />
              <button type="button" onClick={openRAGModal} title={isAr ? 'انقر لتحديث الحالة' : 'Click to update'}
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-black/35 backdrop-blur text-[12px] text-white/90 border border-white/10 hover:bg-black/50 transition-colors">
                <span className={cn('size-2 rounded-full', RAG_DOT[ragKey])} />
                {RAG[ragKey][lang]}
                <Pencil className="size-3 opacity-70" />
              </button>
              <ProjectClassificationBadge project={project} lang={lang} />
              {daysLeft !== null && (
                <HeroChip icon={<Clock className="size-3.5" />}>
                  {daysLeft < 0
                    ? (isAr ? `متأخر ${fmtNum(Math.abs(daysLeft), lang)} يوم` : `${Math.abs(daysLeft)} days overdue`)
                    : (isAr ? `${fmtNum(daysLeft, lang)} يوم متبقٍ` : `${daysLeft} days left`)}
                </HeroChip>
              )}
            </>
          }
          actions={
            <>
              <Button variant="accent" size="sm" icon={<Activity className="size-3.5" />} onClick={openRAGModal}>{isAr ? 'تحديث الحالة' : 'Update status'}</Button>
              <IconButton label={isAr ? 'العودة إلى المشاريع' : 'Back to projects'} variant="dark" href="/projects">
                {isAr ? <ArrowRight className="size-4" /> : <ArrowLeft className="size-4" />}
              </IconButton>
            </>
          }
          tabs={<PillTabs<Tab> tone="dark" items={tabItems} value={tab} onChange={pickTab} layoutKey="project-tabs" />}
        >
          {getName(project.description, isAr) && (
            <p className="text-[13px] text-white/70 max-w-3xl mb-4 leading-relaxed">{getName(project.description, isAr)}</p>
          )}
          <div className="flex flex-wrap items-center gap-5">
            {/* Completion ring (ref 7) with inline edit */}
            <div className="flex items-center gap-3">
              <Ring value={pct} size={84} stroke={8} color={ringColor} track="rgb(255 255 255 / .14)">
                <span className="num text-[18px] font-medium">{pct}%</span>
              </Ring>
              <div>
                <div className="text-[12px] text-white/60 mb-1">{isAr ? 'نسبة الإنجاز' : 'Completion'}</div>
                {editProgress ? (
                  <div className="flex items-center gap-1.5">
                    <input type="number" min={0} max={100} value={progressVal} aria-label={isAr ? 'نسبة الإنجاز' : 'Completion'}
                      onChange={e => setProgressVal(Number(e.target.value))}
                      className="num w-16 h-8 rounded-full bg-white/10 border border-white/20 px-3 text-[12.5px] text-white outline-none focus:border-accent" />
                    <button type="button" onClick={handleProgressSave} disabled={progSaving} aria-label={isAr ? 'حفظ' : 'Save'}
                      className="grid place-items-center size-8 rounded-full bg-accent text-accent-ink disabled:opacity-50">
                      {progSaving ? <span className="text-[11px]">…</span> : <Check className="size-4" />}
                    </button>
                    <button type="button" onClick={() => setEditProgress(false)} aria-label={isAr ? 'إلغاء' : 'Cancel'}
                      className="grid place-items-center size-8 rounded-full bg-white/10 text-white hover:bg-white/20">
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setEditProgress(true)} className="inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
                    <Pencil className="size-3" />{isAr ? 'تحديث النسبة' : 'Update'}
                  </button>
                )}
              </div>
            </div>
            <StatStrip onDark className="flex-1 min-w-[280px]" items={[
              { label: isAr ? 'تاريخ البدء' : 'Start', value: fmtDate(project.startDate, lang) },
              { label: isAr ? 'تاريخ الانتهاء' : 'End', value: fmtDate(project.endDate, lang) },
              {
                label: daysLeft !== null && daysLeft < 0 ? (isAr ? 'أيام التأخير' : 'Days overdue') : (isAr ? 'الأيام المتبقية' : 'Days left'),
                value: daysLeft === null ? '—' : <span className={daysLeft < 0 ? 'text-bad' : daysLeft < 30 ? 'text-warn' : ''}>{fmtNum(Math.abs(daysLeft), lang)}</span>,
              },
              {
                label: isAr ? 'فريق المشروع' : 'Project team',
                value: team.length ? <AvatarStack names={team} size={24} max={5} /> : '—',
              },
            ]} />
          </div>
        </EntityHero>

        {/* - Tab: Overview - */}
        {tab === 'overview' && (
          <OverviewTab
            project={project} client={client} linkedGoals={linkedGoals}
            sponsor={sponsor} stakeholders={stakeholders}
            risks={risks} decisions={decisions} deliverables={deliverables}
            openRisks={openRisks} highRisks={highRisks}
            pendingDecs={pendingDecs} overdueDecs={overdueDecs}
            isAr={isAr}
            onEditRAG={openRAGModal}
            deliverableCount={deliverables.length}
            orgId={profile!.orgId}
            userId={user!.uid}
            lang={lang}
            onUpdate={loadAll}
          />
        )}

        {tab === 'deliverables' && (
          <ProjectDeliverablesTab
            deliverables={deliverables}
            isAr={isAr}
            orgId={profile!.orgId}
            userId={user!.uid}
            projectId={projectId}
            clientId={project.clientId ?? ''}
            onRefresh={loadAll}
          />
        )}

        {tab === 'risks' && (
          <ProjectRisksTab
            risks={risks} isAr={isAr} dir={dir}
            orgId={profile!.orgId} userId={user!.uid} projectId={projectId}
            canEdit={canEdit} onRefresh={loadAll}
          />
        )}

        {tab === 'decisions' && (
          <ProjectDecisionsTab
            decisions={decisions} isAr={isAr} dir={dir}
            orgId={profile!.orgId} userId={user!.uid} projectId={projectId}
            projectName={getName(project.name, isAr)}
            canEdit={canEdit} onRefresh={loadAll}
          />
        )}

        {tab === 'benefits' && (
          <ProjectBenefitsTab isAr={isAr} dir={dir} orgId={profile!.orgId} userId={user!.uid} projectId={projectId} canEdit={canEdit} />
        )}

        {tab === 'evidence' && (
          <ProjectEvidenceTab isAr={isAr} dir={dir} orgId={profile!.orgId} userId={user!.uid} projectId={projectId} canEdit={canEdit} />
        )}

        {tab === 'raci' && (
          <ProjectRaciTab isAr={isAr} dir={dir} orgId={profile!.orgId} userId={user!.uid} projectId={projectId} canEdit={canEdit} />
        )}

        {tab === 'standards' && (
          <ProjectStandardsTab isAr={isAr} dir={dir} orgId={profile!.orgId} projectId={projectId} />
        )}

        {tab === 'closure' && (
          <ProjectClosureTab
            isAr={isAr} dir={dir} orgId={profile!.orgId} userId={user!.uid}
            project={project} canEdit={canEdit}
            decisionsCount={decisions.length} risksCount={risks.length}
          />
        )}

        {tab !== 'overview' && tab !== 'deliverables' && tab !== 'risks' && tab !== 'decisions' && tab !== 'benefits' && tab !== 'evidence' && tab !== 'raci' && tab !== 'standards' && tab !== 'closure' && (
          <ComingSoonPlaceholder tab={tab} isAr={isAr} />
        )}

        {/* - RAG Modal - */}
        <Modal
          open={showRAGModal}
          onOpenChange={v => { if (!v) { setShowRAGModal(false); setRagError(''); } }}
          title={isAr ? 'تحديث حالة المشروع (RAG)' : 'Update project RAG status'}
          subtitle={isAr ? 'اختر الحالة الصحية الحالية للمشروع واذكر السبب.' : 'Pick the current health of the project and explain why.'}
          size="sm"
          footer={
            <>
              <Button onClick={handleRAGUpdate} loading={ragSaving} icon={<Check className="size-4" />}>{isAr ? 'تأكيد' : 'Confirm'}</Button>
              <Button variant="secondary" onClick={() => { setShowRAGModal(false); setRagError(''); }}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
            </>
          }
        >
          <div className="grid grid-cols-3 gap-2 mb-4">
            {(['green', 'amber', 'red'] as RAGStatus[]).map(r => (
              <button key={r} type="button" onClick={() => { setNewRAG(r); setRagError(''); }} aria-pressed={newRAG === r}
                className={cn('rounded-2xl border-2 py-3 px-2 flex flex-col items-center gap-1.5 text-[12.5px] transition-colors',
                  newRAG === r ? RAG_PICK[r] : 'border-line text-ink-3 hover:border-line-strong')}>
                <span className={cn('size-3 rounded-full', RAG_DOT[r])} />
                {RAG[r][lang]}
              </button>
            ))}
          </div>
          <Field label={isAr ? 'التعليق / السبب' : 'Comment / reason'} required={newRAG === 'red'} error={ragError || undefined}>
            <Textarea
              value={ragComment}
              onChange={e => { setRagComment(e.target.value); setRagError(''); }}
              rows={3}
              invalid={!!ragError}
              placeholder={isAr ? 'اشرح سبب تغيير الحالة…' : 'Describe why the status is changing…'}
            />
          </Field>
        </Modal>
      </div>
    </AppShell>
  );
}

// --- Overview Tab -------------------------------------------------------------

function OverviewTab({ project, client, linkedGoals, sponsor, stakeholders,
  risks, decisions, deliverables, openRisks, highRisks, pendingDecs, overdueDecs,
  isAr, onEditRAG, deliverableCount, orgId, userId, lang, onUpdate,
}: {
  project:      Project;
  client:       Client | null;
  linkedGoals:  ClientGoal[];
  sponsor:      Stakeholder | undefined;
  stakeholders: Stakeholder[];
  risks:        Risk[];
  decisions:    Decision[];
  deliverables: Deliverable[];
  openRisks:    number;
  highRisks:    number;
  pendingDecs:  number;
  overdueDecs:  number;
  isAr:         boolean;
  onEditRAG:    () => void;
  deliverableCount: number;
  orgId: string;
  userId: string;
  lang: Lang;
  onUpdate: () => Promise<void>;
}) {
  const pm   = project.projectManagerId ?? null;
  const ragKey = project.ragStatus ?? 'green';

  function riskDesc(r: Risk): string {
    const d = r.description;
    return d ? (typeof d === 'string' ? d : (isAr ? d.ar : d.en)) : r.title ?? r.id;
  }

  // Sprint 2K: governance readiness — computed from available context
  const govReadiness = assessProjectGovernanceReadiness(project, {
    linkedGoalsCount: linkedGoals.length,
    risksCount:       risks.length,
    decisionsCount:   decisions.length,
    deliverableCount,
  });

  const days = project.endDate ? daysUntil(project.endDate) : null;
  const hot = risks.filter(r => r.status === 'open' && (r.riskLevel === 'critical' || r.riskLevel === 'high')).slice(0, 3);
  const pend = decisions.filter(d => d.status === 'pending').slice(0, 3);

  // Recent activity (ref 13) from what this page already loaded
  const feed: (FeedItem & { at: number })[] = [
    ...risks.map(r => ({ r, d: toDate(r.createdAt) })).filter(x => x.d).map(({ r, d }) => ({
      id: `r-${r.id}`, at: d!.getTime(), when: fmtDate(d, lang, { day: 'numeric', month: 'short' }),
      icon: <ShieldAlert className="size-3.5" />, title: riskDesc(r),
      body: isAr ? `خطر مسجّل · ${r.ref ?? ''}` : `Risk raised · ${r.ref ?? ''}`,
      tags: <StatusChip map={RISK_STATUS} value={r.status} lang={lang} size="xs" />,
    })),
    ...decisions.map(dc => ({ dc, d: toDate(dc.createdAt) })).filter(x => x.d).map(({ dc, d }) => ({
      id: `d-${dc.id}`, at: d!.getTime(), when: fmtDate(d, lang, { day: 'numeric', month: 'short' }),
      icon: <Scale className="size-3.5" />, title: dc.title,
      body: isAr ? 'قرار مرتبط بالمشروع' : 'Decision linked to the project',
      tags: <StatusChip map={DECISION_STATUS} value={dc.status} lang={lang} size="xs" />,
    })),
    ...deliverables.map(dl => ({ dl, d: toDate(dl.updatedAt ?? dl.createdAt) })).filter(x => x.d).map(({ dl, d }) => ({
      id: `v-${dl.id}`, at: d!.getTime(), when: fmtDate(d, lang, { day: 'numeric', month: 'short' }),
      icon: <Package className="size-3.5" />, title: getName(dl.name, isAr),
      body: isAr ? `مخرج · الإصدار ${dl.version}` : `Deliverable · v${dl.version}`,
      tags: <StatusChip map={DELIVERABLE_STATUS} value={dl.status} lang={lang} size="xs" />,
    })),
  ].sort((a, b) => b.at - a.at).slice(0, 6);

  return (
    <div className="space-y-4">
      {/* -- Engagement Context (shown only for client_engagement) -- */}
      {project.projectContext === 'client_engagement' && (
        <EngagementContextCard project={project} isAr={isAr} />
      )}

      {/* KPI row */}
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard tone="night" label={isAr ? 'المخرجات' : 'Deliverables'} value={deliverableCount} icon={<Package className="size-4" />}
          hint={isAr ? `${fmtNum(deliverables.filter(d => d.status === 'accepted').length, lang)} مقبول` : `${deliverables.filter(d => d.status === 'accepted').length} accepted`} />
        <KpiCard label={isAr ? 'المخاطر المفتوحة' : 'Open risks'} value={openRisks} icon={<ShieldAlert className="size-4" />}
          hint={highRisks > 0
            ? <span className="text-bad">{isAr ? `${fmtNum(highRisks, lang)} عالية أو حرجة` : `${highRisks} high or critical`}</span>
            : (isAr ? 'لا مخاطر عالية' : 'No high risks')} />
        <KpiCard label={isAr ? 'القرارات المعلّقة' : 'Pending decisions'} value={pendingDecs} icon={<Scale className="size-4" />}
          hint={overdueDecs > 0
            ? <span className="text-bad">{isAr ? `${fmtNum(overdueDecs, lang)} متأخرة` : `${overdueDecs} overdue`}</span>
            : (isAr ? 'لا قرارات متأخرة' : 'None overdue')} />
        <KpiCard label={isAr ? 'الأهداف المرتبطة' : 'Linked goals'} value={linkedGoals.length} icon={<Target className="size-4" />}
          hint={isAr ? 'أهداف استراتيجية للعميل' : 'Client strategic goals'} />
      </Stagger>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* -- Main column -- */}
        <Stagger className="xl:col-span-8 space-y-4 min-w-0">
          {/* Lifecycle (ref 11) + timeline */}
          <Rise>
            <Card>
              <CardHead title={isAr ? 'دورة حياة المشروع' : 'Project lifecycle'} icon={<CalendarDays className="size-4" />}
                subtitle={isAr ? 'المرحلة الحالية وفق الحالة ونسبة الإنجاز' : 'Current stage from status and completion'} />
              <JourneyStepper steps={LIFECYCLE[lang]} current={lifecycleStage(project)} lang={lang} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-5">
                <MiniStat label={isAr ? 'تاريخ البدء' : 'Start date'} value={<span className="text-[15px]">{fmtDate(project.startDate, lang)}</span>} />
                <MiniStat label={isAr ? 'تاريخ الانتهاء' : 'End date'} value={<span className="text-[15px]">{fmtDate(project.endDate, lang)}</span>} />
                <div className={cn('rounded-inner border p-3.5',
                  days === null ? 'bg-surface-2 border-line/70' : days < 0 ? 'bg-bad/8 border-bad/20 text-bad' : days < 30 ? 'bg-warn/10 border-warn/25 text-warn' : 'bg-surface-2 border-line/70')}>
                  <div className="text-[11.5px] opacity-80">{isAr ? 'المدة المتبقية' : 'Time left'}</div>
                  <div className="mt-2 text-[15px] font-medium">
                    {days === null ? '—'
                      : days < 0 ? (isAr ? `متأخر ${fmtNum(Math.abs(days), lang)} يوم` : `${Math.abs(days)} days overdue`)
                      : (isAr ? `${fmtNum(days, lang)} يوم متبقٍ` : `${days} days remaining`)}
                  </div>
                </div>
              </div>
            </Card>
          </Rise>

          {/* Linked Goals */}
          <Rise>
            <Card>
              <CardHead title={isAr ? 'الأهداف الاستراتيجية المرتبطة' : 'Linked strategic goals'} icon={<Target className="size-4" />} />
              {linkedGoals.length === 0 ? (
                <EmptyState lang={lang} compact icon={<Target className="size-6" />}
                  title={isAr ? 'لا توجد أهداف مرتبطة' : 'No linked goals'}
                  body={isAr ? 'تُربط الأهداف عند إنشاء المشروع أو تعديله.' : 'Goals are linked when the project is created or edited.'} />
              ) : (
                <div className="space-y-4">
                  {linkedGoals.map(g => (
                    <div key={g.id} className="rounded-inner bg-surface-2 p-3.5">
                      <ProgressRow label={getName(g.name, isAr)} value={g.progressPercentage ?? 0} color={C.brand} />
                      {g.kpiName && (
                        <div className="text-[11.5px] text-ink-3 mt-2 num">
                          {getName(g.kpiName, isAr)}: {g.currentValue ?? 0}/{g.targetValue ?? 0} {g.unit}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </Rise>

          {/* High risks + pending decisions previews */}
          {(highRisks > 0 || pendingDecs > 0) && (
            <Rise>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {highRisks > 0 && (
                  <Card className="h-full">
                    <CardHead title={<span className="text-bad">{isAr ? 'المخاطر العالية والحرجة' : 'High and critical risks'}</span>} icon={<Flame className="size-4 text-bad" />} />
                    <ul className="space-y-2">
                      {hot.map(r => (
                        <li key={r.id} className="flex items-start gap-2.5 rounded-xl bg-surface-2 px-3 py-2.5">
                          <StatusChip map={PRIORITY} value={r.riskLevel} lang={lang} size="xs" />
                          <span className="text-[12.5px] text-ink-2 leading-snug">{riskDesc(r)}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
                {pendingDecs > 0 && (
                  <Card className="h-full">
                    <CardHead title={<span className="text-warn">{isAr ? 'قرارات معلّقة' : 'Pending decisions'}</span>} icon={<Hourglass className="size-4 text-warn" />} />
                    <ul className="space-y-2">
                      {pend.map(d => {
                        const overdue = d.requiredByDate && new Date(d.requiredByDate as any) < new Date();
                        return (
                          <li key={d.id} className="flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2.5">
                            <span className="text-[12.5px] text-ink-2 truncate">{d.title}</span>
                            {overdue && <Chip tone="bad" size="xs">{isAr ? 'متأخر' : 'Overdue'}</Chip>}
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                )}
              </div>
            </Rise>
          )}

          {/* Sprint 2K: Governance Readiness (refs 5, 7) */}
          <Rise>
            <ReadinessStack
              title={isAr ? 'جاهزية الحوكمة' : 'Governance readiness'}
              readiness={govReadiness}
              labels={{ ready: m('جاهز للحوكمة', 'Governance ready', 'ok'), partially_ready: m('جاهز جزئيًا', 'Partially ready', 'warn'), not_ready: m('يحتاج إلى اهتمام', 'Needs attention', 'bad') }}
              isAr={isAr}
              showSuggestions
            />
          </Rise>

          {/* Organization Context */}
          <Rise>
            <OrganizationContextCard
              project={project}
              orgId={orgId}
              userId={userId}
              lang={lang}
              onUpdate={onUpdate}
            />
          </Rise>

          {/* Recent activity (ref 13) */}
          <Rise>
            <Card>
              <CardHead title={isAr ? 'آخر النشاطات' : 'Recent activity'} icon={<Activity className="size-4" />}
                subtitle={isAr ? 'المخاطر والقرارات والمخرجات الأحدث' : 'Latest risks, decisions and deliverables'} />
              <Feed items={feed} lang={lang} />
            </Card>
          </Rise>
        </Stagger>

        {/* -- Side column -- */}
        <Stagger className="xl:col-span-4 space-y-4 min-w-0">
          {/* Team (ref 12) */}
          <Rise>
            <Card>
              <CardHead title={isAr ? 'فريق المشروع' : 'Project team'} icon={<Users className="size-4" />}
                action={stakeholders.length > 0 ? <AvatarStack names={stakeholders.map(s => s.name)} size={26} /> : undefined} />
              <div className="space-y-2">
                <div className="flex items-center gap-3 rounded-inner bg-surface-2 p-3">
                  {sponsor ? <Avatar name={sponsor.name} size={36} /> : <span className="grid place-items-center size-9 rounded-full bg-surface-3 text-ink-3"><Sparkles className="size-4" /></span>}
                  <div className="min-w-0">
                    <div className="text-[11px] text-ink-3">{isAr ? 'الراعي' : 'Sponsor'}</div>
                    {sponsor ? (
                      <>
                        <div className="text-[13px] font-medium truncate">{sponsor.name}</div>
                        <div className="text-[11px] text-ink-3 truncate">{sponsor.role && <span>{sponsor.role} · </span>}<span dir="ltr">{sponsor.email}</span></div>
                      </>
                    ) : <div className="text-[12.5px] text-ink-3">{isAr ? 'لم يُحدَّد راعٍ بعد' : 'No sponsor assigned yet'}</div>}
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-inner bg-surface-2 p-3">
                  {pm ? <Avatar name={pm} size={36} /> : <span className="grid place-items-center size-9 rounded-full bg-surface-3 text-ink-3"><Users className="size-4" /></span>}
                  <div className="min-w-0">
                    <div className="text-[11px] text-ink-3">{isAr ? 'مدير المشروع' : 'Project manager'}</div>
                    {pm
                      ? <div className="text-[13px] font-medium truncate">{pm}</div>
                      : <div className="text-[12.5px] text-ink-3">{isAr ? 'لم يُعيَّن مدير للمشروع' : 'No project manager assigned'}</div>}
                  </div>
                </div>
              </div>
            </Card>
          </Rise>

          {/* RAG reason (if exists) */}
          {(project.ragReason || project.ragStatus !== 'green') && (
            <Rise>
              <Card>
                <CardHead title={isAr ? 'حالة المشروع' : 'RAG status'} icon={<span className={cn('block size-2.5 rounded-full mt-1', RAG_DOT[ragKey])} />}
                  action={<Button variant="ghost" size="sm" icon={<Pencil className="size-3.5" />} onClick={onEditRAG}>{isAr ? 'تحديث' : 'Update'}</Button>} />
                <StatusChip map={RAG} value={ragKey} lang={lang} />
                {project.ragReason
                  ? <p className="text-[13px] text-ink-2 mt-3 leading-relaxed">{project.ragReason}</p>
                  : <p className="text-[12px] text-ink-3 mt-3">{isAr ? 'لا يوجد تعليق' : 'No comment added'}</p>}
              </Card>
            </Rise>
          )}

          {/* Budget vs actual (ref 8) */}
          {project.budget && (
            <Rise>
              <Card>
                <CardHead title={isAr ? 'الميزانية' : 'Budget'} icon={<Wallet className="size-4" />}
                  subtitle={isAr ? 'المصروف الفعلي مقابل المخطط' : 'Actual spend against plan'} />
                <MarkerBar
                  value={project.actualCost ?? 0}
                  max={project.budget}
                  label={`${fmtNum(project.actualCost ?? 0, lang, { maximumFractionDigits: 1 })} ${isAr ? 'مليون' : 'M'}`}
                />
                <StatStrip items={[
                  { label: isAr ? 'المخطط' : 'Planned', value: `${project.budget.toFixed(1)} ${isAr ? 'مليون ريال' : 'M SAR'}` },
                  ...(project.actualCost ? [{ label: isAr ? 'الفعلي' : 'Actual', value: `${project.actualCost.toFixed(1)} ${isAr ? 'مليون ريال' : 'M SAR'}` }] : []),
                ]} />
              </Card>
            </Rise>
          )}

          {/* Execution in نسق (the AI engine) */}
          <Rise>
            <NasaqExecutionCard
              projectId={project.id}
              projectName={getName(project.name, isAr)}
              projectGoal={getName(project.description, isAr)}
              isAr={isAr}
            />
          </Rise>

          {/* Tags */}
          {project.tags && project.tags.length > 0 && (
            <Rise>
              <Card>
                <CardHead title={isAr ? 'الوسوم' : 'Tags'} icon={<Tag className="size-4" />} className="mb-3" />
                <div className="flex flex-wrap gap-1.5">
                  {project.tags.map(t => <Chip key={t}>{t}</Chip>)}
                </div>
              </Card>
            </Rise>
          )}
        </Stagger>
      </div>
    </div>
  );
}

// --- Readiness stack (refs 5, 7) — used by governance and closure readiness ---

function ReadinessStack({ title, readiness, labels, isAr, showSuggestions }: {
  title: string;
  readiness: GovernanceReadinessResult | ClosureReadinessResult;
  labels: Record<'ready' | 'partially_ready' | 'not_ready', StatusMeta>;
  isAr: boolean;
  showSuggestions?: boolean;
}) {
  const lang: Lang = isAr ? 'ar' : 'en';
  const fails = readiness.checks.filter(c => c.status === 'fail');
  const warns = readiness.checks.filter(c => c.status === 'warning');
  const pass  = readiness.checks.filter(c => c.status === 'pass');
  const meta  = labels[readiness.status];
  const color = readiness.status === 'ready' ? C.accent : readiness.status === 'partially_ready' ? C.warn : C.bad;

  const items: CheckItem[] = readiness.checks.map(c => ({
    id: c.id,
    title: c.label,
    done: c.status === 'pass',
    chip: c.status === 'warning' ? <Chip tone="warn" size="xs">{isAr ? 'تحسين' : 'Improve'}</Chip>
      : c.status === 'fail' ? <Chip tone="bad" size="xs">{isAr ? 'ناقص' : 'Missing'}</Chip> : undefined,
  }));

  return (
    <StackCard title={title} badge={<Chip tone={meta.tone} size="xs" dot>{meta[lang]}</Chip>}>
      <div className="grid gap-5 md:grid-cols-[auto_1fr] items-start">
        <div className="flex md:flex-col items-center gap-3">
          <Ring value={readiness.score} size={96} stroke={9} color={color} track="rgb(255 255 255 / .12)">
            <div className="text-center leading-none">
              <div className="num text-[24px] font-light">{readiness.score}</div>
              <div className="text-[10px] text-white/50 mt-1">/100</div>
            </div>
          </Ring>
          <div className="text-[11.5px] text-white/60 num">
            {fmtNum(pass.length, lang)}/{fmtNum(readiness.checks.length, lang)} {isAr ? 'فحوصات ناجحة' : 'checks passed'}
          </div>
        </div>
        <div className="min-w-0">
          <Checklist items={items} dark lang={lang} />
          {fails.length > 0 && (
            <div className="mt-3 rounded-xl bg-bad/20 border border-bad/30 px-3 py-2 text-[12px] text-white/90">
              {fails[0].message}
              {fails.length > 1 && ` (+${fails.length - 1} ${isAr ? 'أخرى' : 'more'})`}
            </div>
          )}
          {showSuggestions && fails.length === 0 && warns.length > 0 && (
            <div className="mt-3 text-[12px] text-warn">
              {fmtNum(warns.length, lang)} {isAr ? 'اقتراحات للتحسين' : `suggestion${warns.length !== 1 ? 's' : ''} to improve`}
            </div>
          )}
        </div>
      </div>
    </StackCard>
  );
}

// --- Engagement Context Card ---

const ENGAGEMENT_META: Record<string, { ar: string; en: string }> = {
  implementation: { ar: 'تنفيذ',      en: 'Implementation' },
  advisory:       { ar: 'استشاري',    en: 'Advisory' },
  internal:       { ar: 'داخلي',      en: 'Internal' },
  operational:    { ar: 'تشغيلي',     en: 'Operational' },
  strategic:      { ar: 'استراتيجي',  en: 'Strategic' },
};
const DATA_META: Record<string, StatusMeta> = {
  not_started:      m('لم يبدأ', 'Not started', 'neutral'),
  partial:          m('جزئي', 'Partial', 'warn'),
  ready_for_import: m('جاهز للاستيراد', 'Ready for import', 'info'),
  imported:         m('مستورد', 'Imported', 'ok'),
  validated:        m('تم التحقق', 'Validated', 'violet'),
};
const PROD_META: Record<string, StatusMeta> = {
  local_only:              m('محلي فقط', 'Local only', 'neutral'),
  deployed_pending_review: m('منشور، بانتظار المراجعة', 'Deployed, pending review', 'warn'),
  deployed_verified:       m('منشور وتم التحقق منه', 'Deployed and verified', 'info'),
  production_ready:        m('جاهز للإنتاج', 'Production ready', 'ok'),
};
const SRC_META: Record<string, { ar: string; en: string }> = {
  not_available:    { ar: 'غير متاح',     en: 'Not available' },
  uploaded:         { ar: 'مرفوع',        en: 'Uploaded' },
  manually_entered: { ar: 'مُدخل يدويًا', en: 'Manually entered' },
  imported:         { ar: 'مستورد',       en: 'Imported' },
};

function EngagementContextCard({ project, isAr }: { project: Project; isAr: boolean }) {
  if (project.projectContext !== 'client_engagement') return null;
  const lang: Lang = isAr ? 'ar' : 'en';

  const engType = ENGAGEMENT_META[project.engagementType ?? ''];
  const srcSt   = SRC_META[project.sourceDataStatus ?? ''];

  // Group checklist by phase
  const phases: Record<string, typeof CLIENT_ENGAGEMENT_CHECKLIST> = {};
  for (const item of CLIENT_ENGAGEMENT_CHECKLIST) {
    phases[item.phase] = phases[item.phase] ?? [];
    phases[item.phase].push(item);
  }
  const doneCount = CLIENT_ENGAGEMENT_CHECKLIST.filter(i => i.status === 'done').length;
  const totalCount = CLIENT_ENGAGEMENT_CHECKLIST.length;

  const rows: { label: string; val: React.ReactNode }[] = [
    { label: isAr ? 'نوع الارتباط' : 'Engagement type', val: engType ? (isAr ? engType.ar : engType.en) : '—' },
    { label: isAr ? 'جاهزية البيانات' : 'Data readiness', val: project.dataReadinessStatus ? <StatusChip map={DATA_META} value={project.dataReadinessStatus} lang={lang} size="xs" /> : '—' },
    { label: isAr ? 'حالة الإنتاج' : 'Production status', val: project.productionStatus ? <StatusChip map={PROD_META} value={project.productionStatus} lang={lang} size="xs" /> : '—' },
    { label: isAr ? 'بيانات المصدر' : 'Source data', val: srcSt ? (isAr ? srcSt.ar : srcSt.en) : '—' },
    { label: isAr ? 'المرحلة' : 'Phase', val: project.implementationPhase ?? '—' },
    { label: isAr ? 'السبرنت' : 'Sprint', val: project.implementationSprint ?? '—' },
    { label: isAr ? 'الجهة المرتبطة' : 'Linked entity', val: project.organizationEntityId ? <span className="num" dir="ltr">ID: {project.organizationEntityId.slice(0, 8)}…</span> : (isAr ? 'يمكن ربطها لاحقًا' : 'Can be linked later') },
  ];

  return (
    <div className="space-y-4">
      <Alert tone="warn" icon={<Handshake className="size-4" />}>
        {isAr
          ? 'يمثّل هذا المشروع تنفيذ المنصة وتخصيصها للجهة العميلة، وليس مشاريع محفظتها التشغيلية التي ستُستورد لاحقًا.'
          : "This project represents platform implementation/customization for the client entity, not the client's operational portfolio projects, which will be imported later."}
      </Alert>
      <Stagger className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Rise>
          <Card className="h-full">
            <CardHead title={isAr ? 'سياق الارتباط' : 'Engagement context'} icon={<Handshake className="size-4" />} />
            <dl className="divide-y divide-line">
              {rows.map((row, i) => (
                <div key={i} className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]">
                  <dt className="text-ink-3">{row.label}</dt>
                  <dd className="font-medium text-ink text-end">{row.val}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </Rise>
        <Rise>
          <Card className="h-full">
            <CardHead title={isAr ? 'قائمة مهام التنفيذ' : 'Implementation checklist'} icon={<ListChecks className="size-4" />}
              action={<span className="num text-[12px] font-semibold text-ink-2">{doneCount}/{totalCount}</span>} />
            <ProgressRow label={isAr ? 'المنجز' : 'Done'} value={doneCount} max={totalCount} color={C.brand} className="mb-3" />
            <div className="max-h-[280px] overflow-y-auto pe-1 space-y-3">
              {Object.entries(phases).map(([phase, items]) => (
                <div key={phase}>
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-3 mb-1">{phase}</div>
                  <Checklist lang={lang} items={items.map(item => ({
                    id: item.id,
                    title: isAr ? item.titleAr : item.titleEn,
                    done: item.status === 'done',
                    chip: <span className="flex items-center gap-1">
                      {item.status === 'in_progress' && <Chip tone="info" size="xs">{isAr ? 'جارٍ' : 'In progress'}</Chip>}
                      {item.sprint && <Chip size="xs">{item.sprint}</Chip>}
                    </span>,
                  }))} />
                </div>
              ))}
            </div>
          </Card>
        </Rise>
      </Stagger>
    </div>
  );
}

// --- Project Deliverables Tab ---

function ProjectDeliverablesTab({ deliverables, isAr, orgId, userId, projectId, clientId, onRefresh }: {
  deliverables: Deliverable[];
  isAr:         boolean;
  orgId:        string;
  userId:       string;
  projectId:    string;
  clientId:     string;
  onRefresh:    () => Promise<void>;
}) {
  const router = useRouter();
  const lang: Lang = isAr ? 'ar' : 'en';
  const accepted  = deliverables.filter(d => d.status === 'accepted').length;
  const pending   = deliverables.filter(d => d.status !== 'accepted' && d.status !== 'rejected').length;

  const columns: Column<Deliverable>[] = [
    {
      key: 'name', header: isAr ? 'المخرج' : 'Deliverable', sort: d => getName(d.name, isAr),
      cell: d => (
        <div className="min-w-[220px]">
          <div className="flex items-center gap-2">
            <Chip size="xs" className="num">v{d.version}</Chip>
            <span className="font-medium text-ink">{getName(d.name, isAr)}</span>
          </div>
          {d.status === 'rejected' && d.rejectionFeedback && (
            <div className="mt-1.5 rounded-lg bg-bad/8 px-2 py-1 text-[11.5px] text-bad">{d.rejectionFeedback}</div>
          )}
        </div>
      ),
    },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: d => d.status, cell: d => <StatusChip map={DELIVERABLE_STATUS} value={d.status} lang={lang} size="xs" /> },
    {
      key: 'due', header: isAr ? 'الاستحقاق' : 'Due', hideBelow: 'md', sort: d => toDate(d.dueDate)?.getTime() ?? 0,
      cell: d => {
        const isOver = d.dueDate && new Date(d.dueDate) < new Date() && d.status !== 'accepted';
        return (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-ink-2 num">{d.dueDate ? fmtDate(d.dueDate, lang, { day: 'numeric', month: 'short' }) : '—'}</span>
            {isOver && <Chip tone="bad" size="xs">{isAr ? 'متأخر' : 'Overdue'}</Chip>}
          </div>
        );
      },
    },
    {
      key: 'criteria', header: isAr ? 'معايير القبول' : 'Acceptance criteria', hideBelow: 'lg',
      sort: d => d.acceptanceCriteria.length ? d.acceptanceCriteria.filter(c => c.checked).length / d.acceptanceCriteria.length : 0,
      cell: d => {
        const checked = d.acceptanceCriteria.filter(c => c.checked).length;
        const total   = d.acceptanceCriteria.length;
        if (!total) return <span className="text-ink-3">—</span>;
        return <ProgressRow className="min-w-[140px]" label={isAr ? `${fmtNum(checked, lang)}/${fmtNum(total, lang)} معايير` : `${checked}/${total} criteria`} value={checked} max={total} color={C.ok} />;
      },
    },
    {
      key: 'signoff', header: isAr ? 'الاعتماد' : 'Sign-off', hideBelow: 'lg',
      cell: d => d.status === 'accepted' && d.signOff
        ? <span className="inline-flex items-center gap-1 text-[12px] text-ok"><BadgeCheck className="size-3.5" />{d.signOff.acceptedBy}</span>
        : <span className="text-ink-3">—</span>,
    },
  ];

  return (
    <Stagger className="space-y-4">
      <Rise>
        <Card>
          <CardHead
            title={isAr ? `المخرجات (${fmtNum(deliverables.length, lang)})` : `Deliverables (${deliverables.length})`}
            subtitle={deliverables.length > 0
              ? `${fmtNum(accepted, lang)} ${isAr ? 'مقبول' : 'accepted'} · ${fmtNum(pending, lang)} ${isAr ? 'قيد التنفيذ' : 'in progress'}`
              : undefined}
            icon={<Package className="size-4" />}
            action={<Button variant="secondary" size="sm" onClick={() => router.push(`/deliverables?projectId=${projectId}`)}>{isAr ? 'إدارة المخرجات' : 'Manage deliverables'}</Button>}
          />
          {deliverables.length > 0 && (
            <SplitProgress className="mb-5"
              a={{ label: isAr ? 'مقبولة' : 'Accepted', value: accepted }}
              b={{ label: isAr ? 'المتبقية' : 'Remaining', value: deliverables.length - accepted }} />
          )}
          <DataTable lang={lang} rows={deliverables} columns={columns} rowKey={d => d.id}
            empty={
              <EmptyState lang={lang} icon={<Package className="size-6" />}
                title={isAr ? 'لا توجد مخرجات لهذا المشروع' : 'No deliverables for this project'}
                body={isAr ? 'أضف أول مخرج وحدد معايير قبوله لمتابعة التسليم والاعتماد.' : 'Add the first deliverable and its acceptance criteria to track delivery and sign-off.'}
                action={<Button icon={<Plus className="size-4" />} onClick={() => router.push(`/deliverables?projectId=${projectId}`)}>{isAr ? 'إضافة مخرج' : 'Add deliverable'}</Button>} />
            } />
        </Card>
      </Rise>
    </Stagger>
  );
}

// --- Coming Soon Placeholder --------------------------------------------------

function ComingSoonPlaceholder({ tab, isAr }: { tab: Tab; isAr: boolean }) {
  const LABELS: Record<Tab, { ar: string; en: string }> = {
    overview:     { ar: 'نظرة عامة', en: 'Overview' },
    charter:      { ar: 'الميثاق',    en: 'Charter' },
    deliverables: { ar: 'المخرجات',   en: 'Deliverables' },
    tasks:        { ar: 'المهام',      en: 'Tasks' },
    risks:        { ar: 'المخاطر',     en: 'Risks' },
    decisions:    { ar: 'القرارات',    en: 'Decisions' },
    reports:      { ar: 'التقارير',    en: 'Reports' },
    benefits:     { ar: 'المنافع',     en: 'Benefits' },
    evidence:     { ar: 'الأدلة',      en: 'Evidence' },
    raci:         { ar: 'RACI',         en: 'RACI' },
    standards:    { ar: 'المعايير',    en: 'Standards' },
    closure:      { ar: 'الإغلاق',     en: 'Closure' },
  };
  const l = LABELS[tab];
  return (
    <Card>
      <EmptyState lang={isAr ? 'ar' : 'en'} icon={<Clock className="size-6" />}
        title={isAr ? l.ar : l.en}
        body={isAr ? 'هذا القسم قادم في الإصدار التالي.' : 'This section is coming in the next release.'} />
    </Card>
  );
}

// --- Project Risks Tab --------------------------------------------------------

const BLANK_RISK: CreateRiskInput = {
  descriptionAr: '', descriptionEn: '', type: 'operational',
  probability: 3, impact: 3, owner: '', mitigationAr: '', mitigationEn: '',
};

/** 5×5 cell band based on prob × impact */
function heatCell(prob: number, imp: number): string {
  const s = prob * imp;
  if (s >= 15) return 'bg-bad/85 text-white';
  if (s >= 8)  return 'bg-warn/75 text-white';
  if (s >= 4)  return 'bg-accent/80 text-accent-ink';
  return 'bg-ok/70 text-white';
}

function ProjectRisksTab({ risks, isAr, dir, orgId, userId, projectId, canEdit, onRefresh }: {
  risks: Risk[];
  isAr: boolean;
  dir: string;
  orgId: string;
  userId: string;
  projectId: string;
  canEdit: boolean;
  onRefresh: () => void;
}) {
  const lang: Lang = isAr ? 'ar' : 'en';
  const [showForm, setShowForm]   = React.useState(false);
  const [form,     setForm]       = React.useState<CreateRiskInput>({ ...BLANK_RISK, projectId });
  const draft = useFormDraft({
    formKey: `project:${projectId}:risk:new`, value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const [saving,   setSaving]     = React.useState(false);
  const [busy,     setBusy]       = React.useState<string | null>(null);
  const [view,     setView]       = React.useState<'list' | 'heatmap'>('list');

  const open      = risks.filter(r => r.status === 'open').length;
  const critical  = risks.filter(r => r.riskLevel === 'critical' || r.riskLevel === 'high').length;
  const avgScore  = risks.length ? Math.round(risks.reduce((s, r) => s + (r.score ?? 0), 0) / risks.length) : 0;

  async function handleCreate() {
    if (!form.descriptionAr.trim() || !form.owner.trim()) return;
    setSaving(true);
    try {
      await createRisk(orgId, userId, { ...form, projectId }, risks);
      void draft.clear();
      setShowForm(false);
      setForm({ ...BLANK_RISK, projectId });
      onRefresh();
    } catch (e) { alert(String(e)); }
    finally { setSaving(false); }
  }

  async function handleStatusChange(riskId: string, status: RiskStatus) {
    setBusy(riskId);
    try {
      await updateRiskStatus(orgId, riskId, userId, status);
      onRefresh();
    } catch (e) { alert(String(e)); }
    finally { setBusy(null); }
  }

  async function handleDelete(riskId: string) {
    if (!confirm(isAr ? 'هل تريد حذف هذا الخطر؟' : 'Delete this risk?')) return;
    setBusy(riskId);
    try {
      await deleteRisk(orgId, riskId, userId);
      onRefresh();
    } catch (e) { alert(String(e)); }
    finally { setBusy(null); }
  }

  const desc = (r: Risk) => typeof r.description === 'object' ? (isAr ? r.description.ar : r.description.en) : (r.description ?? '');

  const columns: Column<Risk>[] = [
    {
      key: 'score', header: isAr ? 'الدرجة' : 'Score', sort: r => r.score ?? 0, width: '72px',
      cell: r => (
        <span className={cn('grid place-items-center size-10 rounded-xl num text-[13px] font-semibold leading-none',
          r.riskLevel === 'critical' ? 'bg-bad text-white' : r.riskLevel === 'high' ? 'bg-warn/20 text-warn' : r.riskLevel === 'medium' ? 'bg-info/12 text-info' : 'bg-ok/12 text-ok')}>
          {r.score}
        </span>
      ),
    },
    {
      key: 'desc', header: isAr ? 'الخطر' : 'Risk', sort: r => desc(r),
      cell: r => (
        <div className="min-w-[240px] max-w-[460px]">
          <div className="font-medium text-ink leading-snug">{desc(r)}</div>
          <div className="text-[11.5px] text-ink-3 mt-0.5 flex flex-wrap gap-x-3">
            <span className="num">{r.ref}</span>
            <span>{isAr ? 'المسؤول:' : 'Owner:'} {r.owner}</span>
          </div>
          {r.mitigation && (typeof r.mitigation === 'object' ? r.mitigation.ar : r.mitigation) && (
            <div className="text-[11.5px] text-ink-3 mt-1 italic">
              {isAr ? 'المعالجة: ' : 'Mitigation: '}{typeof r.mitigation === 'object' ? (isAr ? r.mitigation.ar : r.mitigation.en) : r.mitigation}
            </div>
          )}
        </div>
      ),
    },
    { key: 'type', header: isAr ? 'النوع' : 'Type', hideBelow: 'md', sort: r => r.type, cell: r => <StatusChip map={RISK_TYPE} value={r.type} lang={lang} size="xs" dot={false} /> },
    { key: 'pi', header: isAr ? 'احتمال × أثر' : 'P × I', hideBelow: 'lg', cell: r => <span className="num text-ink-2">{r.probability} × {r.impact}</span> },
    { key: 'level', header: isAr ? 'المستوى' : 'Level', sort: r => ({ critical: 0, high: 1, medium: 2, low: 3 } as Record<string, number>)[r.riskLevel ?? 'low'] ?? 4, cell: r => <StatusChip map={PRIORITY} value={r.riskLevel ?? 'low'} lang={lang} size="xs" /> },
    {
      key: 'status', header: isAr ? 'الحالة' : 'Status', sort: r => r.status,
      cell: r => canEdit ? (
        <MiniSelect label={isAr ? 'حالة الخطر' : 'Risk status'} value={r.status} disabled={busy === r.id} onChange={v => handleStatusChange(r.id, v as RiskStatus)}>
          {Object.entries(RISK_STATUS).map(([k, v]) => <option key={k} value={k}>{v[lang]}</option>)}
        </MiniSelect>
      ) : <StatusChip map={RISK_STATUS} value={r.status} lang={lang} size="xs" />,
    },
    ...(canEdit ? [{
      key: 'actions', header: '', width: '48px',
      cell: (r: Risk) => (
        <IconButton label={isAr ? 'حذف' : 'Delete'} variant="ghost" className="size-8 text-bad hover:bg-bad/10 hover:text-bad" disabled={busy === r.id} onClick={() => handleDelete(r.id)}>
          <Trash2 className="size-4" />
        </IconButton>
      ),
    } as Column<Risk>] : []),
  ];

  const level = calcRiskLevel(form.probability, form.impact);

  return (
    <div dir={dir} className="space-y-4">
      {/* Stats */}
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard tone="night" label={isAr ? 'إجمالي المخاطر' : 'Total risks'} value={risks.length} icon={<ShieldAlert className="size-4" />} />
        <KpiCard label={isAr ? 'مفتوحة' : 'Open'} value={open} icon={<Flame className="size-4" />} />
        <KpiCard label={isAr ? 'عالية / حرجة' : 'High / critical'} value={critical} icon={<ShieldAlert className="size-4" />} />
        <KpiCard label={isAr ? 'متوسط الدرجة' : 'Average score'} value={avgScore} icon={<GaugeIcon className="size-4" />} unit="/25" />
      </Stagger>

      <Rise>
        <Card>
          <CardHead
            title={isAr ? 'سجل مخاطر المشروع' : 'Project risk register'}
            icon={<ShieldAlert className="size-4" />}
            action={
              <>
                <PillTabs<'list' | 'heatmap'> size="sm" value={view} onChange={setView} layoutKey="risk-view" items={[
                  { key: 'list', label: isAr ? 'قائمة' : 'List', icon: <ListChecks className="size-3.5" /> },
                  { key: 'heatmap', label: isAr ? 'خريطة حرارية' : 'Heat map', icon: <Flame className="size-3.5" /> },
                ]} />
                {canEdit && <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setShowForm(true)}>{isAr ? 'خطر' : 'Risk'}</Button>}
              </>
            }
          />

          {/* Heat Map View */}
          {view === 'heatmap' && (
            <div className="max-w-md">
              <div className="text-[12.5px] text-ink-3 mb-3">{isAr ? 'مصفوفة المخاطر (الاحتمالية × التأثير)' : 'Risk matrix (probability × impact)'}</div>
              <div className="flex gap-2" dir="ltr">
                <div className="flex flex-col justify-between py-1 text-[10.5px] text-ink-3 num">{[5, 4, 3, 2, 1].map(n => <span key={n} className="h-12 grid place-items-center">{n}</span>)}</div>
                <div className="flex-1 grid grid-cols-5 gap-1.5">
                  {[5, 4, 3, 2, 1].map(prob =>
                    [1, 2, 3, 4, 5].map(imp => {
                      const cellRisks = risks.filter(r => r.probability === prob && r.impact === imp);
                      return (
                        <motion.div key={`${prob}-${imp}`}
                          initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3, ease: EASE, delay: (5 - prob) * 0.04 + imp * 0.02 }}
                          className={cn('h-12 rounded-xl grid place-items-center', heatCell(prob, imp), cellRisks.length === 0 && 'opacity-45', cellRisks.length > 0 && 'cursor-pointer')}
                          title={cellRisks.map(r => r.ref).join(', ')}>
                          {cellRisks.length > 0
                            ? <span className="num grid place-items-center size-6 rounded-full bg-night/30 text-[12px] font-semibold">{cellRisks.length}</span>
                            : <span className="num text-[9px] opacity-60">{prob}×{imp}</span>}
                        </motion.div>
                      );
                    })
                  )}
                </div>
              </div>
              <div className="flex justify-between ps-6 mt-1.5 text-[10.5px] text-ink-3 num" dir="ltr">{[1, 2, 3, 4, 5].map(n => <span key={n} className="flex-1 text-center">{n}</span>)}</div>
              <div className="text-[11px] text-ink-3 mt-2">{isAr ? '↑ الاحتمالية · التأثير ←' : '↑ Probability · Impact →'}</div>
              <Legend className="mt-3" items={[
                { label: isAr ? 'منخفض (1-3)' : 'Low (1-3)', color: C.ok },
                { label: isAr ? 'متوسط (4-7)' : 'Medium (4-7)', color: C.accent },
                { label: isAr ? 'عالٍ (8-14)' : 'High (8-14)', color: C.warn },
                { label: isAr ? 'حرج (15-25)' : 'Critical (15-25)', color: C.bad },
              ]} />
            </div>
          )}

          {/* List View */}
          {view === 'list' && (
            <DataTable lang={lang} rows={risks} columns={columns} rowKey={r => r.id} exportName="project-risks"
              empty={
                <EmptyState lang={lang} icon={<ShieldAlert className="size-6" />}
                  title={isAr ? 'لا توجد مخاطر مسجلة' : 'No risks registered'}
                  body={canEdit ? (isAr ? 'سجّل أول خطر لتقييمه ومتابعة معالجته.' : 'Register the first risk to assess it and track its mitigation.') : undefined}
                  action={canEdit ? <Button icon={<Plus className="size-4" />} onClick={() => setShowForm(true)}>{isAr ? 'تسجيل خطر' : 'Register risk'}</Button> : undefined} />
              } />
          )}
        </Card>
      </Rise>

      {/* Create Form */}
      <Modal open={showForm} onOpenChange={setShowForm} size="lg"
        title={isAr ? 'تسجيل خطر جديد' : 'Register a new risk'}
        subtitle={isAr ? 'تُحسب الدرجة من الاحتمالية مضروبةً في التأثير.' : 'The score is probability multiplied by impact.'}
        footer={<FormFooter draft={draft} isAr={isAr} saving={saving} onCancel={() => setShowForm(false)} onSave={handleCreate} />}>
        <DraftNotice draft={draft} />
        <FormGrid>
          <Field label={isAr ? 'وصف الخطر (بالعربية)' : 'Risk description (Arabic)'} required className="sm:col-span-2">
            <Textarea dir="rtl" rows={2} value={form.descriptionAr} onChange={e => setForm(f => ({ ...f, descriptionAr: e.target.value }))} placeholder={isAr ? 'صف الخطر…' : 'Describe the risk…'} />
          </Field>
          <Field label={isAr ? 'النوع' : 'Type'}>
            <Select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as RiskType }))}>
              {Object.entries(RISK_TYPE).map(([k, v]) => <option key={k} value={k}>{v[lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'المسؤول' : 'Owner'} required>
            <Input value={form.owner} onChange={e => setForm(f => ({ ...f, owner: e.target.value }))} placeholder={isAr ? 'الاسم…' : 'Name…'} />
          </Field>
          <Field label={isAr ? `الاحتمالية: ${form.probability}/5` : `Probability: ${form.probability}/5`}>
            <input type="range" min={1} max={5} value={form.probability} onChange={e => setForm(f => ({ ...f, probability: +e.target.value }))} className="w-full accent-brand" />
          </Field>
          <Field label={isAr ? `التأثير: ${form.impact}/5` : `Impact: ${form.impact}/5`}>
            <input type="range" min={1} max={5} value={form.impact} onChange={e => setForm(f => ({ ...f, impact: +e.target.value }))} className="w-full accent-brand" />
          </Field>
          {/* Live score preview */}
          <div className="sm:col-span-2 flex items-center gap-3 rounded-inner bg-surface-2 px-4 py-3">
            <span className="text-[12px] text-ink-3">{isAr ? 'الدرجة:' : 'Score:'}</span>
            <span className="num text-[22px] font-light">{form.probability * form.impact}</span>
            <StatusChip map={PRIORITY} value={level} lang={lang} />
          </div>
          <Field label={isAr ? 'خطة المعالجة' : 'Mitigation plan'} className="sm:col-span-2">
            <Textarea dir="rtl" rows={2} value={form.mitigationAr ?? ''} onChange={e => setForm(f => ({ ...f, mitigationAr: e.target.value }))} placeholder={isAr ? 'كيف ستُعالَج هذه المخاطرة؟' : 'How will you mitigate this risk?'} />
          </Field>
        </FormGrid>
      </Modal>
    </div>
  );
}

// --- Project Decisions Tab ----------------------------------------------------

const BLANK_DEC: CreateDecisionInput = {
  title: '', titleEn: '', context: '', options: ['', ''],
  recommendation: '', approver: '', impact: 'medium',
  linkedProjectId: '', linkedProjectName: '',
};

function ProjectDecisionsTab({ decisions, isAr, dir, orgId, userId, projectId, projectName, canEdit, onRefresh }: {
  decisions: Decision[];
  isAr: boolean;
  dir: string;
  orgId: string;
  userId: string;
  projectId: string;
  projectName: string;
  canEdit: boolean;
  onRefresh: () => void;
}) {
  const lang: Lang = isAr ? 'ar' : 'en';
  const [showForm,  setShowForm]  = React.useState(false);
  const [form,      setForm]      = React.useState<CreateDecisionInput & { requiredByDateStr: string }>({ ...BLANK_DEC, linkedProjectId: projectId, linkedProjectName: projectName, requiredByDateStr: '' });
  const draft = useFormDraft({
    formKey: `project:${projectId}:decision:new`, value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const [saving,    setSaving]    = React.useState(false);
  const [showClose, setShowClose] = React.useState<string | null>(null);
  const [closeForm, setCloseForm] = React.useState({ decision: '', rationale: '', decidedBy: '' });

  const pending  = decisions.filter(d => d.status === 'pending').length;
  const overdue_ = decisions.filter(d => isOverdue(d)).length;
  const decided  = decisions.filter(d => d.status === 'decided').length;

  async function handleCreate() {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      await createDecision(orgId, userId, '', {
        ...form,
        requiredByDate: form.requiredByDateStr ? new Date(form.requiredByDateStr) : undefined,
      });
      void draft.clear();
      setShowForm(false);
      setForm({ ...BLANK_DEC, linkedProjectId: projectId, linkedProjectName: projectName, requiredByDateStr: '' });
      onRefresh();
    } catch (e) { alert(String(e)); }
    finally { setSaving(false); }
  }

  async function handleClose(id: string) {
    if (!closeForm.decision.trim()) return;
    setSaving(true);
    try {
      await closeDecision(orgId, id, userId, closeForm.decision, closeForm.rationale, closeForm.decidedBy);
      setShowClose(null);
      setCloseForm({ decision: '', rationale: '', decidedBy: '' });
      onRefresh();
    } catch (e) { alert(String(e)); }
    finally { setSaving(false); }
  }

  async function handleDefer(id: string) {
    try { await deferDecision(orgId, id, userId); onRefresh(); }
    catch (e) { alert(String(e)); }
  }

  async function handleCancel(id: string) {
    if (!confirm(isAr ? 'هل تريد إلغاء هذا القرار؟' : 'Cancel this decision?')) return;
    try { await cancelDecision(orgId, id, userId); onRefresh(); }
    catch (e) { alert(String(e)); }
  }

  const closing = decisions.find(d => d.id === showClose);

  const columns: Column<Decision>[] = [
    {
      key: 'title', header: isAr ? 'القرار' : 'Decision', sort: d => d.title,
      cell: d => {
        const over = isOverdue(d);
        return (
          <div className="min-w-[240px] max-w-[460px]">
            <div className="font-medium text-ink">{d.title}</div>
            <div className="text-[11.5px] text-ink-3 mt-0.5 flex flex-wrap gap-x-3">
              {d.approver && <span>{isAr ? 'المعتمِد:' : 'Approver:'} {d.approver}</span>}
              {d.context && <span className="truncate max-w-[220px]">{d.context}</span>}
            </div>
            {d.status === 'decided' && d.decision && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-ok/10 px-2 py-1 text-[12px] font-medium text-ok">
                <Check className="size-3.5" />{d.decision}
              </div>
            )}
            {over && <span className="sr-only">{isAr ? 'متأخر' : 'Overdue'}</span>}
          </div>
        );
      },
    },
    {
      key: 'status', header: isAr ? 'الحالة' : 'Status', sort: d => d.status ?? 'pending',
      cell: d => (
        <div className="flex flex-wrap items-center gap-1.5">
          {isOverdue(d) && <Chip tone="bad" size="xs">{isAr ? 'متأخر' : 'Overdue'}</Chip>}
          <StatusChip map={DECISION_STATUS} value={d.status ?? 'pending'} lang={lang} size="xs" />
        </div>
      ),
    },
    {
      key: 'due', header: isAr ? 'مطلوب بحلول' : 'Required by', hideBelow: 'md', sort: d => toDate(d.requiredByDate)?.getTime() ?? 0,
      cell: d => <span className={cn('num whitespace-nowrap', isOverdue(d) ? 'text-bad' : 'text-ink-2')}>{d.requiredByDate ? fmtDate(d.requiredByDate, lang) : '—'}</span>,
    },
    ...(canEdit ? [{
      key: 'actions', header: '',
      cell: (d: Decision) => d.status === 'pending' ? (
        <div className="flex items-center gap-1.5 justify-end">
          <Button size="sm" variant="dark" icon={<Scale className="size-3.5" />}
            onClick={() => { setShowClose(d.id); setCloseForm({ decision: '', rationale: '', decidedBy: '' }); }}>
            {isAr ? 'اتخاذ القرار' : 'Decide'}
          </Button>
          <IconButton label={isAr ? 'تأجيل' : 'Defer'} variant="ghost" className="size-8" onClick={() => handleDefer(d.id)}><Pause className="size-4" /></IconButton>
          <IconButton label={isAr ? 'إلغاء القرار' : 'Cancel decision'} variant="ghost" className="size-8 text-bad hover:bg-bad/10 hover:text-bad" onClick={() => handleCancel(d.id)}><CircleSlash className="size-4" /></IconButton>
        </div>
      ) : null,
    } as Column<Decision>] : []),
  ];

  return (
    <div dir={dir} className="space-y-4">
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard tone="night" label={isAr ? 'الإجمالي' : 'Total'} value={decisions.length} icon={<Scale className="size-4" />} />
        <KpiCard label={isAr ? 'معلّقة' : 'Pending'} value={pending} icon={<Hourglass className="size-4" />} />
        <KpiCard label={isAr ? 'متأخرة' : 'Overdue'} value={overdue_} icon={<Clock className="size-4" />} />
        <KpiCard label={isAr ? 'تم الحسم' : 'Decided'} value={decided} icon={<BadgeCheck className="size-4" />} />
      </Stagger>

      <Rise>
        <Card>
          <CardHead title={isAr ? 'قرارات المشروع' : 'Project decisions'} icon={<Scale className="size-4" />}
            action={canEdit ? <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setShowForm(true)}>{isAr ? 'قرار' : 'Decision'}</Button> : undefined} />
          <DataTable lang={lang} rows={decisions} columns={columns} rowKey={d => d.id}
            empty={
              <EmptyState lang={lang} icon={<Scale className="size-6" />}
                title={isAr ? 'لا توجد قرارات مرتبطة بهذا المشروع' : 'No decisions linked to this project'}
                body={canEdit ? (isAr ? 'أضف قرارًا لتوثيق سياقه والمعتمِد وموعد حسمه.' : 'Add a decision to record its context, approver and deadline.') : undefined}
                action={canEdit ? <Button icon={<Plus className="size-4" />} onClick={() => setShowForm(true)}>{isAr ? 'إضافة قرار' : 'Add decision'}</Button> : undefined} />
            } />
        </Card>
      </Rise>

      {/* Create Form */}
      <Modal open={showForm} onOpenChange={setShowForm} size="lg"
        title={isAr ? 'قرار جديد' : 'New decision'}
        footer={<FormFooter draft={draft} isAr={isAr} saving={saving} disabled={!form.title.trim()} onCancel={() => setShowForm(false)} onSave={handleCreate} />}>
        <DraftNotice draft={draft} />
        <FormGrid>
          <Field label={isAr ? 'العنوان (بالعربية)' : 'Title (Arabic)'} required>
            <Input dir="rtl" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder={isAr ? 'عنوان واضح…' : 'Clear title…'} />
          </Field>
          <Field label={isAr ? 'العنوان (بالإنجليزية)' : 'Title (English)'}>
            <Input dir="ltr" value={form.titleEn ?? ''} onChange={e => setForm(f => ({ ...f, titleEn: e.target.value }))} placeholder="Decision title…" />
          </Field>
          <Field label={isAr ? 'السياق' : 'Context'} required className="sm:col-span-2">
            <Textarea rows={2} value={form.context} onChange={e => setForm(f => ({ ...f, context: e.target.value }))} placeholder={isAr ? 'لماذا يلزم هذا القرار؟' : 'Why is this decision needed?'} />
          </Field>
          <Field label={isAr ? 'المعتمِد' : 'Approver'}>
            <Input value={form.approver} onChange={e => setForm(f => ({ ...f, approver: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'مطلوب بحلول' : 'Required by'}>
            <Input type="date" value={form.requiredByDateStr} onChange={e => setForm(f => ({ ...f, requiredByDateStr: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'التأثير' : 'Impact'}>
            <Select value={form.impact} onChange={e => setForm(f => ({ ...f, impact: e.target.value }))}>
              <option value="low">{PRIORITY.low[lang]}</option>
              <option value="medium">{PRIORITY.medium[lang]}</option>
              <option value="high">{PRIORITY.high[lang]}</option>
              <option value="critical">{PRIORITY.critical[lang]}</option>
            </Select>
          </Field>
          <Field label={isAr ? 'التوصية' : 'Recommendation'}>
            <Input value={form.recommendation ?? ''} onChange={e => setForm(f => ({ ...f, recommendation: e.target.value }))} />
          </Field>
        </FormGrid>
      </Modal>

      {/* Close (decide) form */}
      <Modal open={showClose !== null} onOpenChange={v => { if (!v) setShowClose(null); }} size="md"
        title={isAr ? 'اتخاذ القرار' : 'Record the decision'}
        subtitle={closing?.title}
        footer={
          <>
            <div className="flex-1" />
            <Button variant="secondary" onClick={() => setShowClose(null)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
            <Button onClick={() => showClose && handleClose(showClose)} loading={saving} disabled={!closeForm.decision.trim()} icon={<Check className="size-4" />}>{isAr ? 'تأكيد' : 'Confirm'}</Button>
          </>
        }>
        <FormGrid>
          <Field label={isAr ? 'القرار' : 'Decision'} required>
            <Input value={closeForm.decision} onChange={e => setCloseForm(f => ({ ...f, decision: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'اتخذه' : 'Decided by'}>
            <Input value={closeForm.decidedBy} onChange={e => setCloseForm(f => ({ ...f, decidedBy: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'المبررات' : 'Rationale'} className="sm:col-span-2">
            <Input value={closeForm.rationale} onChange={e => setCloseForm(f => ({ ...f, rationale: e.target.value }))} />
          </Field>
        </FormGrid>
      </Modal>
    </div>
  );
}

// --- Project Benefits Tab (Sprint 2E) -----------------------------------------

const BENEFIT_CATEGORY: Record<string, { ar: string; en: string; tone: Tone; color: string }> = {
  financial:      { ar: 'مالي',         en: 'Financial',      tone: 'warn',    color: C.warn },
  operational:    { ar: 'تشغيلي',       en: 'Operational',    tone: 'info',    color: C.info },
  customer:       { ar: 'العملاء',      en: 'Customer',       tone: 'violet',  color: C.violet },
  compliance:     { ar: 'الامتثال',     en: 'Compliance',     tone: 'ok',      color: C.ok },
  risk_reduction: { ar: 'خفض المخاطر',  en: 'Risk reduction', tone: 'bad',     color: C.bad },
  capability:     { ar: 'القدرات',      en: 'Capability',     tone: 'brand',   color: C.brand },
  other:          { ar: 'أخرى',         en: 'Other',          tone: 'neutral', color: C.ink3 },
};

const BLANK_BENEFIT: CreateBenefitInput = {
  name: '', category: 'other', status: 'planned',
  baselineValue: 0, targetValue: 0, actualValue: 0,
  unit: '', ownerName: '', notes: '',
};

function ProjectBenefitsTab({ isAr, dir, orgId, userId, projectId, canEdit }: {
  isAr:      boolean;
  dir:       string;
  orgId:     string;
  userId:    string;
  projectId: string;
  canEdit:   boolean;
}) {
  const lang: Lang = isAr ? 'ar' : 'en';
  const [benefits,  setBenefits]  = React.useState<Benefit[]>([]);
  const [loading,   setLoading]   = React.useState(true);
  const [showForm,  setShowForm]  = React.useState(false);
  const [form,      setForm]      = React.useState<CreateBenefitInput>({ ...BLANK_BENEFIT });
  const draft = useFormDraft({
    formKey: `project:${projectId}:benefit:new`, value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const [saving,    setSaving]    = React.useState(false);
  const [formError, setFormError] = React.useState('');

  // Load benefits for this project
  React.useEffect(() => {
    setLoading(true);
    getBenefitsForProject(orgId, projectId)
      .then(b => { setBenefits(b); setLoading(false); })
      .catch(() => setLoading(false));
  }, [orgId, projectId]);

  // Derived
  const realized    = benefits.filter(b => b.status === 'realized' || b.status === 'achieved').length;
  const inProgress  = benefits.filter(b => b.status === 'in_progress' || b.status === 'tracking').length;
  const avgActual   = benefits.length
    ? Math.round(benefits.reduce((s, b) => {
        const target = b.targetValue ?? b.target ?? 0;
        const actual = b.actualValue ?? b.actual ?? 0;
        return s + (target > 0 ? (actual / target) * 100 : b.achievementPercentage ?? 0);
      }, 0) / benefits.length)
    : 0;

  async function handleCreate() {
    if (!form.name.trim()) { setFormError(isAr ? 'اسم المنفعة مطلوب' : 'Benefit name is required'); return; }
    setSaving(true); setFormError('');
    try {
      const id = await createBenefit(orgId, userId, { ...form, projectId });
      const newBenefit: Benefit = {
        id, orgId, ref: `BEN-${benefits.length + 1}`.padStart(7, '0'),
        name: form.name, description: { ar: form.name, en: form.name },
        owner: form.ownerName ?? '', type: (form.category ?? 'other') as Benefit['type'],
        baseline: form.baselineValue ?? 0, target: form.targetValue ?? 0, actual: form.actualValue ?? 0,
        achievementPercentage: 0, unit: form.unit ?? '', status: form.status ?? 'planned',
        projectId,
        category: form.category, baselineValue: form.baselineValue, targetValue: form.targetValue,
        actualValue: form.actualValue, ownerName: form.ownerName, notes: form.notes,
        createdAt: new Date(), updatedAt: new Date(), createdBy: userId, updatedBy: userId,
      };
      setBenefits(prev => [newBenefit, ...prev]);
      void draft.clear();
      setShowForm(false);
      setForm({ ...BLANK_BENEFIT });
    } catch { setFormError(isAr ? 'تعذّر الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  if (loading) return <TabSkeleton />;

  return (
    <div dir={dir} className="space-y-4">
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard tone="night" label={isAr ? 'إجمالي المنافع' : 'Total benefits'} value={benefits.length} icon={<Gem className="size-4" />} />
        <KpiCard label={isAr ? 'متحققة' : 'Realized'} value={realized} icon={<BadgeCheck className="size-4" />} />
        <KpiCard label={isAr ? 'قيد التنفيذ' : 'In progress'} value={inProgress} icon={<Hourglass className="size-4" />} />
        <KpiCard label={isAr ? 'متوسط التقدم' : 'Average progress'} value={avgActual} unit="%" icon={<GaugeIcon className="size-4" />} />
      </Stagger>

      <Rise>
        <Card>
          <CardHead title={isAr ? 'منافع المشروع' : 'Project benefits'} icon={<Gem className="size-4" />}
            subtitle={isAr ? 'القيمة الأساسية والمستهدفة والفعلية لكل منفعة' : 'Baseline, target and actual for each benefit'}
            action={canEdit ? <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => { setShowForm(true); setFormError(''); }}>{isAr ? 'منفعة' : 'Benefit'}</Button> : undefined} />

          {benefits.length === 0 ? (
            <EmptyState lang={lang} icon={<Gem className="size-6" />}
              title={isAr ? 'لا توجد منافع مرتبطة بهذا المشروع' : 'No benefits linked to this project'}
              body={canEdit ? (isAr ? 'سجّل أول منفعة بقيمها الأساسية والمستهدفة لمتابعة تحققها.' : 'Register the first benefit with its baseline and target to track realization.') : undefined}
              action={canEdit ? <Button icon={<Plus className="size-4" />} onClick={() => { setShowForm(true); setFormError(''); }}>{isAr ? 'تسجيل منفعة' : 'Register benefit'}</Button> : undefined} />
          ) : (
            <Stagger className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {benefits.map(b => {
                const nameDisplay  = b.name || b.description?.ar || b.description?.en || '—';
                const baselineDisp = b.baselineValue ?? b.baseline ?? 0;
                const targetDisp   = b.targetValue   ?? b.target   ?? 0;
                const actualDisp   = b.actualValue   ?? b.actual   ?? 0;
                const pct          = targetDisp > 0 ? Math.min(100, Math.round((actualDisp / targetDisp) * 100)) : (b.achievementPercentage ?? 0);
                const cat          = BENEFIT_CATEGORY[b.category ?? b.type ?? 'other'] ?? BENEFIT_CATEGORY.other;
                const unit         = b.unit ? ` ${b.unit}` : '';
                return (
                  <Rise key={b.id}>
                    <div className="rounded-inner border border-line bg-surface-2/60 p-4 h-full">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="num text-[10.5px] text-ink-3">{b.ref}</span>
                            <Chip tone={cat.tone} size="xs">{cat[lang]}</Chip>
                          </div>
                          <div className="font-semibold text-[14px] leading-snug">{nameDisplay}</div>
                          {(b.owner || b.ownerName) && <div className="text-[11.5px] text-ink-3 mt-0.5">{isAr ? 'المسؤول:' : 'Owner:'} {b.ownerName || b.owner}</div>}
                        </div>
                        <StatusChip map={BENEFIT_STATUS} value={b.status ?? 'planned'} lang={lang} size="xs" />
                      </div>
                      <StatStrip className="my-3 bg-surface" items={[
                        { label: isAr ? 'الأساس' : 'Baseline', value: `${baselineDisp}${unit}` },
                        { label: isAr ? 'المستهدف' : 'Target', value: `${targetDisp}${unit}` },
                        { label: isAr ? 'الفعلي' : 'Actual', value: `${actualDisp}${unit}` },
                      ]} />
                      <ProgressRow label={isAr ? 'التقدم نحو المستهدف' : 'Progress to target'} value={pct} color={cat.color} />
                      {b.notes && <div className="mt-2 text-[11.5px] text-ink-3 italic">{b.notes}</div>}
                    </div>
                  </Rise>
                );
              })}
            </Stagger>
          )}
        </Card>
      </Rise>

      {/* Create form */}
      <Modal open={showForm} onOpenChange={setShowForm} size="lg"
        title={isAr ? 'تسجيل منفعة جديدة' : 'Register a new benefit'}
        footer={<FormFooter draft={draft} isAr={isAr} saving={saving} onCancel={() => setShowForm(false)} onSave={handleCreate} />}>
        <DraftNotice draft={draft} />
        <FormGrid>
          <Field label={isAr ? 'اسم المنفعة' : 'Benefit name'} required className="sm:col-span-2" error={formError || undefined}>
            <Input value={form.name} invalid={!!formError} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder={isAr ? 'مثال: خفض التكاليف التشغيلية بنسبة 20%' : 'e.g. Reduce operational costs by 20%'} />
          </Field>
          <Field label={isAr ? 'الفئة' : 'Category'}>
            <Select value={form.category ?? 'other'} onChange={e => setForm(f => ({ ...f, category: e.target.value as Benefit['category'] }))}>
              {Object.entries(BENEFIT_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v[lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الحالة' : 'Status'}>
            <Select value={form.status ?? 'planned'} onChange={e => setForm(f => ({ ...f, status: e.target.value as Benefit['status'] }))}>
              {['planned', 'in_progress', 'realized', 'partially_realized', 'not_realized', 'cancelled'].map(s => (
                <option key={s} value={s}>{BENEFIT_STATUS[s][lang]}</option>
              ))}
            </Select>
          </Field>
          <Field label={isAr ? 'القيمة الأساسية' : 'Baseline value'}>
            <Input type="number" value={form.baselineValue ?? ''} onChange={e => setForm(f => ({ ...f, baselineValue: Number(e.target.value) }))} placeholder="0" min="0" />
          </Field>
          <Field label={isAr ? 'القيمة المستهدفة' : 'Target value'}>
            <Input type="number" value={form.targetValue ?? ''} onChange={e => setForm(f => ({ ...f, targetValue: Number(e.target.value) }))} placeholder="0" min="0" />
          </Field>
          <Field label={isAr ? 'القيمة الفعلية' : 'Actual value'}>
            <Input type="number" value={form.actualValue ?? ''} onChange={e => setForm(f => ({ ...f, actualValue: Number(e.target.value) }))} placeholder="0" min="0" />
          </Field>
          <Field label={isAr ? 'الوحدة' : 'Unit'}>
            <Input value={form.unit ?? ''} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))} placeholder={isAr ? 'مثال: ريال، %، ساعات' : 'e.g. SAR, %, hours'} />
          </Field>
          <Field label={isAr ? 'المسؤول' : 'Owner'} className="sm:col-span-2">
            <Input value={form.ownerName ?? ''} onChange={e => setForm(f => ({ ...f, ownerName: e.target.value }))} placeholder={isAr ? 'اسم المسؤول' : 'Owner name'} />
          </Field>
          <Field label={isAr ? 'ملاحظات' : 'Notes'} className="sm:col-span-2">
            <Input value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder={isAr ? 'ملاحظات إضافية…' : 'Additional notes…'} />
          </Field>
        </FormGrid>
      </Modal>
    </div>
  );
}

// --- Project Evidence Tab (Sprint 2F) -----------------------------------------

const EVTYPE_CFG: Record<string, { ar: string; en: string; icon: React.ReactNode; tone: Tone }> = {
  document:        { ar: 'مستند',       en: 'Document',        icon: <FileText className="size-4" />,     tone: 'info' },
  link:            { ar: 'رابط',         en: 'Link',            icon: <Link2 className="size-4" />,        tone: 'violet' },
  note:            { ar: 'ملاحظة',       en: 'Note',            icon: <StickyNote className="size-4" />,   tone: 'neutral' },
  approval:        { ar: 'اعتماد',       en: 'Approval',        icon: <BadgeCheck className="size-4" />,   tone: 'ok' },
  meeting_minutes: { ar: 'محضر اجتماع',  en: 'Meeting minutes', icon: <CalendarDays className="size-4" />, tone: 'warn' },
  report:          { ar: 'تقرير',        en: 'Report',          icon: <BarChart3 className="size-4" />,    tone: 'brand' },
  screenshot:      { ar: 'لقطة شاشة',    en: 'Screenshot',      icon: <ImageIcon className="size-4" />,    tone: 'bad' },
  other:           { ar: 'أخرى',         en: 'Other',           icon: <Paperclip className="size-4" />,    tone: 'neutral' },
};

const EVSTATUS: Record<string, StatusMeta> = {
  draft:     m('مسودة', 'Draft', 'neutral'),
  submitted: m('مُقدَّم', 'Submitted', 'info'),
  accepted:  m('مقبول', 'Accepted', 'ok'),
  rejected:  m('مرفوض', 'Rejected', 'bad'),
  archived:  m('مؤرشف', 'Archived', 'neutral'),
};

const BLANK_EV: CreateEvidenceItemInput = {
  targetType: 'project', targetId: '',
  title: '', evidenceType: 'document',
  description: '', url: '', referenceCode: '', ownerName: '', status: 'draft',
};

function ProjectEvidenceTab({ isAr, dir, orgId, userId, projectId, canEdit }: {
  isAr:      boolean;
  dir:       string;
  orgId:     string;
  userId:    string;
  projectId: string;
  canEdit:   boolean;
}) {
  const lang: Lang = isAr ? 'ar' : 'en';
  const [items,     setItems]     = React.useState<EvidenceItem[]>([]);
  const [loading,   setLoading]   = React.useState(true);
  const [showForm,  setShowForm]  = React.useState(false);
  const [form,      setForm]      = React.useState<CreateEvidenceItemInput>({ ...BLANK_EV, targetId: projectId });
  const draft = useFormDraft({
    formKey: `project:${projectId}:evidence:new`, value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const [saving,    setSaving]    = React.useState(false);
  const [formError, setFormError] = React.useState('');

  React.useEffect(() => {
    setLoading(true);
    getEvidenceItems(orgId, 'project', projectId)
      .then(list => { setItems(list); setLoading(false); })
      .catch(() => setLoading(false));
  }, [orgId, projectId]);

  async function handleCreate() {
    if (!form.title.trim()) { setFormError(isAr ? 'العنوان مطلوب' : 'Title is required'); return; }
    setSaving(true); setFormError('');
    try {
      const id = await createEvidenceItem(orgId, userId, { ...form, targetType: 'project', targetId: projectId });
      const newItem: EvidenceItem = {
        id, orgId, targetType: 'project', targetId: projectId,
        title: form.title, evidenceType: form.evidenceType ?? 'other',
        description: form.description, url: form.url,
        referenceCode: form.referenceCode, ownerName: form.ownerName,
        status: form.status ?? 'draft',
        createdAt: new Date(), updatedAt: new Date(), createdBy: userId, updatedBy: userId,
      };
      setItems(prev => [newItem, ...prev]);
      void draft.clear();
      setShowForm(false);
      setForm({ ...BLANK_EV, targetId: projectId });
    } catch { setFormError(isAr ? 'تعذّر الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  if (loading) return <TabSkeleton />;

  const columns: Column<EvidenceItem>[] = [
    {
      key: 'title', header: isAr ? 'الدليل' : 'Evidence', sort: ev => ev.title,
      cell: ev => {
        const tc = EVTYPE_CFG[ev.evidenceType ?? 'other'] ?? EVTYPE_CFG.other;
        return (
          <div className="flex items-start gap-3 min-w-[240px] max-w-[440px]">
            <Chip tone={tc.tone} className="size-9 h-9 px-0 justify-center rounded-xl shrink-0">{tc.icon}</Chip>
            <div className="min-w-0">
              <div className="font-medium text-ink">{ev.title}</div>
              {ev.description && <div className="text-[11.5px] text-ink-3 mt-0.5 line-clamp-2">{ev.description}</div>}
            </div>
          </div>
        );
      },
    },
    {
      key: 'type', header: isAr ? 'النوع' : 'Type', hideBelow: 'md', sort: ev => ev.evidenceType ?? 'other',
      cell: ev => { const tc = EVTYPE_CFG[ev.evidenceType ?? 'other'] ?? EVTYPE_CFG.other; return <Chip tone={tc.tone} size="xs">{tc[lang]}</Chip>; },
    },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: ev => ev.status ?? 'draft', cell: ev => <StatusChip map={EVSTATUS} value={ev.status ?? 'draft'} lang={lang} size="xs" /> },
    {
      key: 'meta', header: isAr ? 'المرجع والمسؤول' : 'Reference & owner', hideBelow: 'lg',
      cell: ev => (
        <div className="text-[11.5px] text-ink-3 space-y-0.5">
          {ev.referenceCode && <div className="num">{ev.referenceCode}</div>}
          {ev.ownerName && <div>{ev.ownerName}</div>}
          {!ev.referenceCode && !ev.ownerName && '—'}
        </div>
      ),
    },
    { key: 'date', header: isAr ? 'التاريخ' : 'Date', hideBelow: 'md', sort: ev => toDate(ev.createdAt)?.getTime() ?? 0, cell: ev => <span className="num text-ink-2 whitespace-nowrap">{ev.createdAt ? fmtDate(ev.createdAt, lang) : '—'}</span> },
    {
      key: 'url', header: '',
      cell: ev => ev.url ? (
        <a href={ev.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12px] text-info hover:underline whitespace-nowrap">
          <ExternalLink className="size-3.5" />{isAr ? 'فتح الرابط' : 'Open link'}
        </a>
      ) : null,
    },
  ];

  return (
    <div dir={dir} className="space-y-4">
      <Rise>
        <Card>
          <CardHead
            title={isAr ? `أدلة المشروع (${fmtNum(items.length, lang)})` : `Project evidence (${items.length})`}
            subtitle={isAr ? 'الأدلة والمستندات والمراجع الداعمة لهذا المشروع' : 'Supporting evidence, documents and references for this project'}
            icon={<Archive className="size-4" />}
            action={canEdit ? <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => { setShowForm(true); setFormError(''); }}>{isAr ? 'دليل' : 'Evidence'}</Button> : undefined}
          />
          <DataTable lang={lang} rows={items} columns={columns} rowKey={ev => ev.id}
            empty={
              <EmptyState lang={lang} icon={<Archive className="size-6" />}
                title={isAr ? 'لا توجد أدلة مرتبطة بهذا المشروع' : 'No evidence linked to this project'}
                body={canEdit ? (isAr ? 'أضف محاضر الاجتماعات والاعتمادات والتقارير لتوثيق سير المشروع.' : 'Add minutes, approvals and reports to document how the project runs.') : undefined}
                action={canEdit ? <Button icon={<Plus className="size-4" />} onClick={() => { setShowForm(true); setFormError(''); }}>{isAr ? 'إضافة دليل' : 'Add evidence'}</Button> : undefined} />
            } />
        </Card>
      </Rise>

      {/* Create form */}
      <Modal open={showForm} onOpenChange={setShowForm} size="lg"
        title={isAr ? 'إضافة دليل جديد' : 'Add new evidence'}
        footer={<FormFooter draft={draft} isAr={isAr} saving={saving} onCancel={() => setShowForm(false)} onSave={handleCreate} />}>
        <DraftNotice draft={draft} />
        <FormGrid>
          <Field label={isAr ? 'عنوان الدليل' : 'Evidence title'} required className="sm:col-span-2" error={formError || undefined}>
            <Input value={form.title} invalid={!!formError} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              placeholder={isAr ? 'مثال: محضر اجتماع انطلاق المشروع' : 'e.g. Project kickoff meeting minutes'} />
          </Field>
          <Field label={isAr ? 'نوع الدليل' : 'Evidence type'}>
            <Select value={form.evidenceType ?? 'document'} onChange={e => setForm(f => ({ ...f, evidenceType: e.target.value as EvidenceItem['evidenceType'] }))}>
              {Object.entries(EVTYPE_CFG).map(([k, v]) => <option key={k} value={k}>{v[lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الحالة' : 'Status'}>
            <Select value={form.status ?? 'draft'} onChange={e => setForm(f => ({ ...f, status: e.target.value as EvidenceItem['status'] }))}>
              {Object.entries(EVSTATUS).map(([k, v]) => <option key={k} value={k}>{v[lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الرابط (URL)' : 'Link / URL'}>
            <Input dir="ltr" value={form.url ?? ''} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} placeholder="https://..." />
          </Field>
          <Field label={isAr ? 'الرمز المرجعي' : 'Reference code'}>
            <Input value={form.referenceCode ?? ''} onChange={e => setForm(f => ({ ...f, referenceCode: e.target.value }))} placeholder={isAr ? 'مثال: DOC-001' : 'e.g. DOC-001'} />
          </Field>
          <Field label={isAr ? 'المسؤول' : 'Owner'}>
            <Input value={form.ownerName ?? ''} onChange={e => setForm(f => ({ ...f, ownerName: e.target.value }))} placeholder={isAr ? 'اسم المسؤول' : 'Owner name'} />
          </Field>
          <Field label={isAr ? 'الوصف' : 'Description'} className="sm:col-span-2">
            <Input value={form.description ?? ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder={isAr ? 'وصف مختصر للدليل…' : 'Brief description of the evidence…'} />
          </Field>
        </FormGrid>
      </Modal>
    </div>
  );
}

// ---- Project RACI Tab (Sprint 2G) ----

const RACI_CFG_TAB: Record<RaciAssignment['raci'], { ar: string; en: string; tone: Tone; letter: string }> = {
  responsible: { ar: 'المنفِّذ',   en: 'Responsible', tone: 'brand',   letter: 'R' },
  accountable: { ar: 'المسؤول',    en: 'Accountable', tone: 'violet',  letter: 'A' },
  consulted:   { ar: 'المُستشار',  en: 'Consulted',   tone: 'info',    letter: 'C' },
  informed:    { ar: 'المُطَّلع',  en: 'Informed',    tone: 'neutral', letter: 'I' },
};
const RACI_LETTER: Record<Tone, string> = {
  brand: 'bg-brand text-white', violet: 'bg-violet text-white', info: 'bg-info text-white', neutral: 'bg-ink-3 text-white',
  ok: 'bg-ok text-white', warn: 'bg-warn text-white', bad: 'bg-bad text-white', accent: 'bg-accent text-accent-ink', dark: 'bg-night text-white',
};

const BLANK_PROJECT_RACI: CreateRaciInput = {
  targetType: 'project', targetId: '',
  raci: 'responsible', activity: '', roleName: '', userName: '', notes: '',
};

function ProjectRaciTab({ isAr, dir, orgId, userId, projectId, canEdit }: {
  isAr: boolean; dir: string; orgId: string; userId: string; projectId: string; canEdit: boolean;
}) {
  const lang: Lang = isAr ? 'ar' : 'en';
  const [items,    setItems]    = React.useState<RaciAssignment[]>([]);
  const [loading,  setLoading]  = React.useState(true);
  const [showForm, setShowForm] = React.useState(false);
  const [form,     setForm]     = React.useState<CreateRaciInput>({ ...BLANK_PROJECT_RACI, targetId: projectId });
  const draft = useFormDraft({
    formKey: `project:${projectId}:raci:new`, value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const [saving,   setSaving]   = React.useState(false);
  const [formErr,  setFormErr]  = React.useState('');

  React.useEffect(() => {
    setLoading(true);
    getRaciAssignments(orgId, 'project', projectId)
      .then(list => { setItems(list); setLoading(false); })
      .catch(() => setLoading(false));
  }, [orgId, projectId]);

  async function handleCreate() {
    setSaving(true); setFormErr('');
    try {
      const id = await createRaciAssignment(orgId, userId, { ...form, targetType: 'project', targetId: projectId });
      setItems(prev => [{
        id, orgId, targetType: 'project', targetId: projectId,
        raci: form.raci, activity: form.activity || undefined,
        roleName: form.roleName || undefined, userName: form.userName || undefined,
        notes: form.notes || undefined,
        createdAt: new Date(), updatedAt: new Date(), createdBy: userId, updatedBy: userId,
      }, ...prev]);
      void draft.clear();
      setShowForm(false);
      setForm({ ...BLANK_PROJECT_RACI, targetId: projectId });
    } catch { setFormErr(isAr ? 'تعذّر الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  if (loading) return <TabSkeleton />;

  // RACI summary by type
  const raciCount = (r: RaciAssignment['raci']) => items.filter(i => i.raci === r).length;

  const columns: Column<RaciAssignment>[] = [
    {
      key: 'raci', header: isAr ? 'الدور' : 'Role', width: '140px', sort: ra => ra.raci,
      cell: ra => {
        const cfg = RACI_CFG_TAB[ra.raci];
        return (
          <span className="inline-flex items-center gap-2">
            <span className={cn('grid place-items-center size-8 rounded-full text-[13px] font-bold', RACI_LETTER[cfg.tone])}>{cfg.letter}</span>
            <span className="text-[12.5px] text-ink-2">{cfg[lang]}</span>
          </span>
        );
      },
    },
    { key: 'activity', header: isAr ? 'النشاط' : 'Activity', sort: ra => ra.activity ?? '', cell: ra => <span className="font-medium text-ink">{ra.activity || '—'}</span> },
    { key: 'roleName', header: isAr ? 'اسم الدور' : 'Role name', hideBelow: 'md', sort: ra => ra.roleName ?? '', cell: ra => <span className="text-ink-2">{ra.roleName || '—'}</span> },
    {
      key: 'user', header: isAr ? 'الشخص' : 'Person', hideBelow: 'md', sort: ra => ra.userName ?? '',
      cell: ra => ra.userName ? <span className="inline-flex items-center gap-2"><Avatar name={ra.userName} size={24} /><span className="text-ink-2">{ra.userName}</span></span> : <span className="text-ink-3">—</span>,
    },
    { key: 'notes', header: isAr ? 'ملاحظات' : 'Notes', hideBelow: 'lg', cell: ra => <span className="text-[12px] text-ink-3">{ra.notes || '—'}</span> },
  ];

  return (
    <div dir={dir} className="space-y-4">
      <Rise>
        <Card>
          <CardHead
            title={isAr ? 'مصفوفة RACI للمشروع' : 'Project RACI matrix'}
            subtitle={isAr ? 'توزيع أدوار المنفِّذ والمسؤول والمُستشار والمُطَّلع' : 'Responsible, Accountable, Consulted, Informed assignments'}
            icon={<Users className="size-4" />}
            action={canEdit ? <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => { setShowForm(true); setFormErr(''); }}>{isAr ? 'تكليف' : 'Assignment'}</Button> : undefined}
          />
          {items.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
              {(Object.keys(RACI_CFG_TAB) as RaciAssignment['raci'][]).map(r => {
                const cfg = RACI_CFG_TAB[r];
                return <MiniStat key={r} label={`${cfg.letter} · ${cfg[lang]}`} value={fmtNum(raciCount(r), lang)} tone={cfg.tone} />;
              })}
            </div>
          )}
          <DataTable lang={lang} rows={items} columns={columns} rowKey={ra => ra.id}
            empty={
              <EmptyState lang={lang} icon={<Users className="size-6" />}
                title={isAr ? 'لا توجد تكليفات RACI لهذا المشروع' : 'No RACI assignments for this project'}
                body={canEdit ? (isAr ? 'وزّع المسؤوليات على أنشطة المشروع لتوضيح من ينفّذ ومن يعتمد.' : 'Assign responsibilities to project activities to make clear who does and who approves.') : undefined}
                action={canEdit ? <Button icon={<Plus className="size-4" />} onClick={() => { setShowForm(true); setFormErr(''); }}>{isAr ? 'إضافة تكليف' : 'Add assignment'}</Button> : undefined} />
            } />
        </Card>
      </Rise>

      {/* Create form */}
      <Modal open={showForm} onOpenChange={setShowForm} size="lg"
        title={isAr ? 'إضافة تكليف RACI جديد' : 'Add a new RACI assignment'}
        footer={<FormFooter draft={draft} isAr={isAr} saving={saving} onCancel={() => setShowForm(false)} onSave={handleCreate} />}>
        <DraftNotice draft={draft} />
        <FormGrid>
          <Field label={isAr ? 'نوع RACI' : 'RACI type'} className="sm:col-span-2">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(RACI_CFG_TAB) as RaciAssignment['raci'][]).map(r => {
                const cfg = RACI_CFG_TAB[r];
                const sel = form.raci === r;
                return (
                  <button key={r} type="button" onClick={() => setForm(f => ({ ...f, raci: r }))} aria-pressed={sel}
                    className={cn('inline-flex items-center gap-2 h-9 ps-1.5 pe-3.5 rounded-full border text-[12.5px] transition-colors',
                      sel ? 'border-night bg-night text-white' : 'border-line-strong bg-surface text-ink-2 hover:border-brand/50')}>
                    <span className={cn('grid place-items-center size-6 rounded-full text-[11px] font-bold', sel ? 'bg-accent text-accent-ink' : RACI_LETTER[cfg.tone])}>{cfg.letter}</span>
                    {cfg[lang]}
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label={isAr ? 'النشاط' : 'Activity'} className="sm:col-span-2">
            <Input value={form.activity ?? ''} onChange={e => setForm(f => ({ ...f, activity: e.target.value }))} placeholder={isAr ? 'مثال: مراجعة تقرير المشروع الشهري' : 'e.g. Review monthly project report'} />
          </Field>
          <Field label={isAr ? 'اسم الدور' : 'Role name'}>
            <Input value={form.roleName ?? ''} onChange={e => setForm(f => ({ ...f, roleName: e.target.value }))} placeholder={isAr ? 'مثال: مدير المشروع' : 'e.g. Project manager'} />
          </Field>
          <Field label={isAr ? 'اسم الشخص' : 'Person name'}>
            <Input value={form.userName ?? ''} onChange={e => setForm(f => ({ ...f, userName: e.target.value }))} placeholder={isAr ? 'اختياري' : 'Optional'} />
          </Field>
          <Field label={isAr ? 'ملاحظات' : 'Notes'} className="sm:col-span-2" error={formErr || undefined}>
            <Input value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder={isAr ? 'ملاحظات إضافية…' : 'Additional notes…'} />
          </Field>
        </FormGrid>
      </Modal>
    </div>
  );
}

// ---- Sprint 2L: Project Standards Alignment Tab ----------------------------

const AL_STATUS: Record<string, StatusMeta> = {
  not_assessed:      m('لم يُقيَّم', 'Not assessed', 'neutral'),
  aligned:           m('متوافق', 'Aligned', 'ok'),
  partially_aligned: m('متوافق جزئيًا', 'Partially aligned', 'warn'),
  not_aligned:       m('غير متوافق', 'Not aligned', 'bad'),
  not_applicable:    m('لا ينطبق', 'Not applicable', 'neutral'),
};

function ProjectStandardsTab({ isAr, dir, orgId, projectId }: {
  isAr:      boolean;
  dir:       string;
  orgId:     string;
  projectId: string;
}) {
  const lang: Lang = isAr ? 'ar' : 'en';
  const [alignments,  setAlignments]  = React.useState<StandardAlignment[]>([]);
  const [frameworks,  setFrameworks]  = React.useState<StandardFramework[]>([]);
  const [loading,     setLoading]     = React.useState(true);

  React.useEffect(() => {
    setLoading(true);
    Promise.all([
      getStandardAlignments(orgId, 'project', projectId),
      getStandardFrameworks(orgId),
    ]).then(([al, fw]) => {
      setAlignments(al);
      setFrameworks(fw);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [orgId, projectId]);

  if (loading) return <TabSkeleton />;

  const count = (s: string) => alignments.filter(a => (a.alignmentStatus ?? 'not_assessed') === s).length;

  return (
    <div dir={dir} className="space-y-4">
      <Rise>
        <Card>
          <CardHead
            title={isAr ? 'التوافق مع المعايير' : 'Standards alignment'}
            subtitle={isAr
              ? 'يسجّل مدى ارتباط هذا المشروع بالمعايير المرجعية، وهو تقييم ذاتي استرشادي وليس شهادة رسمية.'
              : 'Records how this project relates to reference standards — advisory self-assessment only, not a formal certification.'}
            icon={<Library className="size-4" />}
          />
          {alignments.length === 0 ? (
            <EmptyState lang={lang} icon={<Library className="size-6" />}
              title={isAr ? 'لا يوجد توافق مع معايير مسجّل لهذا المشروع' : 'No standards alignments recorded for this project'}
              body={frameworks.length === 0
                ? (isAr ? 'أضف إطارًا مرجعيًا من صفحة الحوكمة أولًا.' : 'Add a framework in the Governance page first.')
                : (isAr ? 'أضف التوافقات من صفحة الحوكمة.' : 'Add alignments from the Governance page.')}
              action={<Button variant="secondary" href="/governance">{isAr ? 'الانتقال إلى الحوكمة' : 'Go to Governance'}</Button>} />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                <MiniStat label={AL_STATUS.aligned[lang]} value={fmtNum(count('aligned'), lang)} tone="ok" />
                <MiniStat label={AL_STATUS.partially_aligned[lang]} value={fmtNum(count('partially_aligned'), lang)} tone="warn" />
                <MiniStat label={AL_STATUS.not_aligned[lang]} value={fmtNum(count('not_aligned'), lang)} tone="bad" />
                <MiniStat label={AL_STATUS.not_assessed[lang]} value={fmtNum(count('not_assessed'), lang)} tone="neutral" />
              </div>
              <ul className="space-y-2">
                {alignments.map((al, i) => {
                  const fw = frameworks.find(f => f.id === al.frameworkId);
                  return (
                    <motion.li key={al.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE, delay: Math.min(i, 10) * 0.03 }}
                      className="rounded-inner bg-surface-2 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {fw && <Chip tone="dark" size="xs">{fw.code}</Chip>}
                        {al.controlId && <Chip size="xs" className="num">{al.controlId}</Chip>}
                        <StatusChip map={AL_STATUS} value={al.alignmentStatus ?? 'not_assessed'} lang={lang} size="xs" />
                      </div>
                      {al.rationale && <div className="text-[12.5px] text-ink-2 mt-2 leading-relaxed">{al.rationale}</div>}
                      {al.assessedBy && <div className="text-[11.5px] text-ink-3 mt-1">{isAr ? 'قيّمه:' : 'Assessed by:'} {al.assessedBy}</div>}
                    </motion.li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>
      </Rise>
    </div>
  );
}

// ---- Sprint 2M: Project Closure Tab ----------------------------------------

const CLOSURE_STATUS: Record<string, StatusMeta> = {
  not_started:       m('لم يبدأ', 'Not started', 'neutral'),
  in_progress:       m('قيد التنفيذ', 'In progress', 'info'),
  ready_for_closure: m('جاهز للإغلاق', 'Ready for closure', 'warn'),
  closed:            m('مغلق', 'Closed', 'ok'),
  reopened:          m('أُعيد فتحه', 'Reopened', 'bad'),
};

const CLOSURE_READINESS: Record<'ready' | 'partially_ready' | 'not_ready', StatusMeta> = {
  ready:           m('جاهز للإغلاق', 'Ready for closure', 'ok'),
  partially_ready: m('جاهز جزئيًا', 'Partially ready', 'warn'),
  not_ready:       m('يحتاج إلى اهتمام', 'Needs attention', 'bad'),
};

const BLANK_CLOSURE: ClosureRecordInput = {
  closureStatus: 'in_progress',
  closureSummary: '',
  finalOutcome: '',
  lessonsLearned: '',
  benefitsSummary: '',
  pendingItems: '',
  approvedByName: '',
};

function ProjectClosureTab({
  isAr, dir, orgId, userId, project, canEdit, decisionsCount, risksCount,
}: {
  isAr:           boolean;
  dir:            string;
  orgId:          string;
  userId:         string;
  project:        Project;
  canEdit:        boolean;
  decisionsCount: number;
  risksCount:     number;
}) {
  const lang: Lang = isAr ? 'ar' : 'en';
  const [record,    setRecord]    = React.useState<ProjectClosureRecord | null>(null);
  const [readiness, setReadiness] = React.useState<ClosureReadinessResult | null>(null);
  const [loading,   setLoading]   = React.useState(true);
  const [showForm,  setShowForm]  = React.useState(false);
  const [form,      setForm]      = React.useState<ClosureRecordInput>(BLANK_CLOSURE);
  const draft = useFormDraft({
    formKey: `project:${project.id}:closure`, value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const [saving,    setSaving]    = React.useState(false);
  const [saveErr,   setSaveErr]   = React.useState('');

  React.useEffect(() => {
    setLoading(true);
    Promise.allSettled([
      getClosureRecordForProject(orgId, project.id),
    ]).then(([recResult]) => {
      const rec = recResult.status === 'fulfilled' ? recResult.value : null;
      setRecord(rec);
      if (rec) {
        setForm({
          closureStatus:   rec.closureStatus  ?? 'not_started',
          closureSummary:  rec.closureSummary  ?? '',
          finalOutcome:    rec.finalOutcome    ?? '',
          lessonsLearned:  rec.lessonsLearned  ?? '',
          benefitsSummary: rec.benefitsSummary ?? '',
          pendingItems:    rec.pendingItems    ?? '',
          approvedByName:  rec.approvedByName  ?? '',
        });
      }
      // Compute readiness from available context
      const ctx: ClosureReadinessContext = {
        decisionsCount,
        risksCount,
        closureRecord: rec,
        // Other counts default to 0 (closure tab does not load all sub-data)
      };
      setReadiness(assessClosureReadiness(project, ctx));
      setLoading(false);
    });
  }, [orgId, project, decisionsCount, risksCount]);

  async function handleSave() {
    setSaving(true); setSaveErr('');
    try {
      const id = await createOrUpdateClosureRecord(orgId, project.id, userId, form);
      const updated: ProjectClosureRecord = {
        id, orgId, projectId: project.id,
        closureStatus:   form.closureStatus  ?? 'not_started',
        closureSummary:  form.closureSummary  || undefined,
        finalOutcome:    form.finalOutcome    || undefined,
        lessonsLearned:  form.lessonsLearned  || undefined,
        benefitsSummary: form.benefitsSummary || undefined,
        pendingItems:    form.pendingItems    || undefined,
        approvedByName:  form.approvedByName  || undefined,
        updatedAt: new Date(), createdAt: record?.createdAt ?? new Date(),
        createdBy: record?.createdBy ?? userId, updatedBy: userId,
      };
      setRecord(updated);
      setReadiness(assessClosureReadiness(project, { decisionsCount, risksCount, closureRecord: updated }));
      void draft.clear();
      setShowForm(false);
    } catch { setSaveErr(isAr ? 'تعذّر الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  if (loading) return <TabSkeleton />;

  const Block = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div>
      <div className="text-[11.5px] font-medium text-ink-3 mb-1">{label}</div>
      <p className="text-[13px] text-ink-2 leading-relaxed whitespace-pre-wrap">{children}</p>
    </div>
  );

  return (
    <div dir={dir} className="space-y-4">
      {/* Readiness (refs 5, 7) */}
      {readiness && (
        <Rise>
          <ReadinessStack title={isAr ? 'جاهزية الإغلاق' : 'Closure readiness'} readiness={readiness} labels={CLOSURE_READINESS} isAr={isAr} />
        </Rise>
      )}

      {/* Current Record or Empty */}
      <Rise>
        <Card>
          <CardHead
            title={isAr ? 'سجل الإغلاق' : 'Closure record'}
            subtitle={isAr ? 'ملخص الإغلاق والدروس المستفادة، ولا يغيّر حالة المشروع.' : 'Closure summary and lessons learned — does not change project status.'}
            icon={<Archive className="size-4" />}
            action={canEdit ? (
              <Button size="sm" variant={record ? 'secondary' : 'primary'} icon={record ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />} onClick={() => setShowForm(true)}>
                {record ? (isAr ? 'تعديل' : 'Edit') : (isAr ? 'إضافة إغلاق' : 'Add closure')}
              </Button>
            ) : undefined}
          />

          {record ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip map={CLOSURE_STATUS} value={record.closureStatus ?? 'not_started'} lang={lang} />
                {record.approvedByName && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-ink-3">
                    <BadgeCheck className="size-3.5 text-ok" />{isAr ? 'اعتمده:' : 'Approved by:'} {record.approvedByName}
                  </span>
                )}
              </div>
              {record.closureSummary && <Block label={isAr ? 'ملخص الإغلاق' : 'Closure summary'}>{record.closureSummary}</Block>}
              {record.finalOutcome && <Block label={isAr ? 'النتيجة النهائية' : 'Final outcome'}>{record.finalOutcome}</Block>}
              {record.lessonsLearned && <Block label={isAr ? 'الدروس المستفادة' : 'Lessons learned'}>{record.lessonsLearned}</Block>}
              {record.benefitsSummary && (
                <Alert tone="ok"><strong>{isAr ? 'المنافع: ' : 'Benefits: '}</strong>{record.benefitsSummary}</Alert>
              )}
              {record.pendingItems && (
                <Alert tone="warn"><strong>{isAr ? 'البنود المعلّقة: ' : 'Pending: '}</strong>{record.pendingItems}</Alert>
              )}
            </div>
          ) : (
            <EmptyState lang={lang} icon={<Archive className="size-6" />}
              title={isAr ? 'لا يوجد سجل إغلاق لهذا المشروع بعد' : 'No closure record for this project yet'}
              body={canEdit ? (isAr ? 'ابدأ إجراءات الإغلاق بتوثيق الملخص والنتيجة والدروس المستفادة.' : 'Start the closure process by recording the summary, outcome and lessons learned.') : undefined}
              action={canEdit ? <Button icon={<Plus className="size-4" />} onClick={() => setShowForm(true)}>{isAr ? 'إضافة إغلاق' : 'Add closure'}</Button> : undefined} />
          )}
        </Card>
      </Rise>

      {/* Closure Form */}
      <Modal open={showForm} onOpenChange={setShowForm} size="lg"
        title={record ? (isAr ? 'تعديل سجل الإغلاق' : 'Edit closure record') : (isAr ? 'إضافة سجل إغلاق' : 'Add closure record')}
        footer={<FormFooter draft={draft} isAr={isAr} saving={saving} onCancel={() => setShowForm(false)} onSave={handleSave} />}>
        <DraftNotice draft={draft} />
        <FormGrid>
          <Field label={isAr ? 'حالة الإغلاق' : 'Closure status'} className="sm:col-span-2">
            <Select value={form.closureStatus ?? 'not_started'}
              onChange={e => setForm(f => ({ ...f, closureStatus: e.target.value as ProjectClosureRecord['closureStatus'] }))}>
              {Object.entries(CLOSURE_STATUS).map(([v, s]) => <option key={v} value={v}>{s[lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'ملخص الإغلاق' : 'Closure summary'} required className="sm:col-span-2">
            <Textarea rows={3} value={form.closureSummary ?? ''} onChange={e => setForm(f => ({ ...f, closureSummary: e.target.value }))}
              placeholder={isAr ? 'ماذا حقق هذا المشروع إجمالًا؟' : 'What did this project achieve overall?'} />
          </Field>
          <Field label={isAr ? 'النتيجة النهائية' : 'Final outcome'} className="sm:col-span-2">
            <Textarea rows={2} value={form.finalOutcome ?? ''} onChange={e => setForm(f => ({ ...f, finalOutcome: e.target.value }))}
              placeholder={isAr ? 'النتيجة الفعلية للمشروع' : 'Actual project outcome'} />
          </Field>
          <Field label={isAr ? 'الدروس المستفادة' : 'Lessons learned'} className="sm:col-span-2">
            <Textarea rows={2} value={form.lessonsLearned ?? ''} onChange={e => setForm(f => ({ ...f, lessonsLearned: e.target.value }))}
              placeholder={isAr ? 'ماذا تعلّمنا من هذا المشروع؟' : 'What did we learn from this project?'} />
          </Field>
          <Field label={isAr ? 'ملخص المنافع' : 'Benefits summary'}>
            <Textarea rows={2} value={form.benefitsSummary ?? ''} onChange={e => setForm(f => ({ ...f, benefitsSummary: e.target.value }))}
              placeholder={isAr ? 'ما المنافع التي تحققت؟' : 'Which benefits were realized?'} />
          </Field>
          <Field label={isAr ? 'البنود المعلّقة' : 'Pending items'}>
            <Textarea rows={2} value={form.pendingItems ?? ''} onChange={e => setForm(f => ({ ...f, pendingItems: e.target.value }))}
              placeholder={isAr ? 'هل توجد بنود لم تُحسم؟' : 'Any unresolved items?'} />
          </Field>
          <Field label={isAr ? 'اعتمده' : 'Approved by'} error={saveErr || undefined}>
            <Input value={form.approvedByName ?? ''} onChange={e => setForm(f => ({ ...f, approvedByName: e.target.value }))}
              placeholder={isAr ? 'اسم المعتمِد' : 'Approver name'} />
          </Field>
        </FormGrid>
      </Modal>
    </div>
  );
}
