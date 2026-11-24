'use client';

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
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

// --- Tab type -----------------------------------------------------------------

type Tab = 'overview' | 'charter' | 'deliverables' | 'tasks' | 'risks' | 'decisions' | 'reports' | 'benefits' | 'evidence' | 'raci' | 'standards' | 'closure';

// --- Constants ----------------------------------------------------------------

const RAG_META: Record<RAGStatus, { bg: string; color: string; ar: string; en: string; dot: string }> = {
  green: { bg: '#dcfce7', color: '#15803d', ar: 'جيد',             en: 'Good',     dot: '🟢' },
  amber: { bg: '#fef3c7', color: '#92400e', ar: 'معرّض للخطر', en: 'At Risk',  dot: '🟡' },
  red:   { bg: '#fee2e2', color: '#dc2626', ar: 'حرج',             en: 'Critical', dot: '🔴' },
};

const STATUS_META: Record<string, { ar: string; en: string; bg: string; color: string }> = {
  planned:   { ar: 'مخطط',        en: 'Planned',   bg: '#f1f5f9', color: '#475569' },
  active:    { ar: 'نشط',          en: 'Active',    bg: '#dcfce7', color: '#15803d' },
  on_hold:   { ar: 'متوقف مؤقتاً', en: 'On Hold',   bg: '#fef3c7', color: '#92400e' },
  delayed:   { ar: 'متأخر',        en: 'Delayed',   bg: '#fee2e2', color: '#dc2626' },
  completed: { ar: 'مكتمل',        en: 'Completed', bg: '#dbeafe', color: '#1d4ed8' },
  cancelled: { ar: 'ملغى',         en: 'Cancelled', bg: '#f1f5f9', color: '#94a3b8' },
};

// --- Helpers ------------------------------------------------------------------

function getName(v: string | { ar: string; en: string } | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

function toDate(v: unknown): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof (v as any).toDate === 'function') return (v as any).toDate();
  try { return new Date(v as any); } catch { return null; }
}

function formatDate(v: unknown, isAr: boolean): string {
  const d = toDate(v);
  if (!d) return '—';
  return d.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function daysRemaining(endDate: unknown): number | null {
  const d = toDate(endDate);
  if (!d) return null;
  const diff = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return diff;
}

// --- Page ---------------------------------------------------------------------

export default function ProjectWorkspacePage() {
  const params    = useParams();
  const router    = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const projectId = params.projectId as string;
  const isAr      = locale === 'ar';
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
      setRagError(isAr ? 'السبب مطلوب عندما تكون الحالة حمراء' : 'Reason is required when status is red');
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

  if (isLoading || loading) return <Spinner isAr={isAr} />;

  if (error) return (
    <div dir={dir} style={{ padding: 40, textAlign: 'center', color: '#dc2626' }}>
      <p>{error}</p>
      <button onClick={() => router.push('/projects')} style={{ marginTop: 16, ...btnSec }}>
        {isAr ? '→ المشاريع' : '← Projects'}
      </button>
    </div>
  );

  if (!project) return null;

  // -- Derived values --------------------------------------------------------

  const rag            = RAG_META[project.ragStatus ?? 'green'];
  const sm             = STATUS_META[project.status] ?? STATUS_META.planned;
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

  const canEdit = profile?.role === 'org_admin' || profile?.role === 'platform_admin' ||
    profile?.role === 'pmo_director' || profile?.role === 'consultant' ||
    profile?.role === 'project_manager';

  // Tab definitions
  const TABS: { id: Tab; ar: string; en: string; badge?: number; comingSoon?: boolean }[] = [
    { id: 'overview',     ar: 'نظرة عامة',    en: 'Overview' },
    { id: 'charter',      ar: 'الميثاق',       en: 'Charter',      comingSoon: true },
    { id: 'deliverables', ar: 'المخرجات',     en: 'Deliverables' },
    { id: 'tasks',        ar: 'المهام',         en: 'Tasks',        comingSoon: true },
    { id: 'risks',        ar: 'المخاطر',       en: 'Risks',        badge: openRisks },
    { id: 'decisions',    ar: 'القرارات',       en: 'Decisions',    badge: pendingDecs },
    { id: 'benefits',     ar: 'المنافع',        en: 'Benefits' },
    { id: 'evidence',     ar: 'الأدلة',         en: 'Evidence' },
    { id: 'raci',         ar: 'RACI',           en: 'RACI' },
    { id: 'standards',    ar: 'المعايير',       en: 'Standards' },
    { id: 'closure',      ar: 'الإغلاق',        en: 'Closure' },
    { id: 'reports',      ar: 'التقارير',       en: 'Reports',      comingSoon: true },
  ];

  return (
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: 1100, margin: '0 auto' }}>

      {/* Breadcrumb */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 16, fontSize: 13, color: '#64748b' }}>
        <button onClick={() => router.push('/projects')} style={linkBtn}>
          {isAr ? 'المشاريع' : 'Projects'}
        </button>
        <span>/</span>
        {client && (
          <>
            <button onClick={() => router.push(`/clients/${client.id}`)} style={linkBtn}>
              {getName(client.name, isAr)}
            </button>
            <span>/</span>
          </>
        )}
        <span style={{ color: 'var(--color-navy)', fontWeight: 600 }}>
          {getName(project.name, isAr)}
        </span>
      </div>

      {/* - Header card - */}
      <div style={{ ...card, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>

          {/* Left: identity */}
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
              <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>
                {project.ref}
              </span>
              <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: 'var(--color-navy)' }}>
                {getName(project.name, isAr)}
              </h1>
              {/* Status */}
              <span style={{
                fontSize: 11, padding: '2px 9px', borderRadius: 20, fontWeight: 600,
                background: sm.bg, color: sm.color,
              }}>
                {isAr ? sm.ar : sm.en}
              </span>
              {/* Classification Badge ? Sprint 1E */}
              <ProjectClassificationBadge project={project} lang={isAr ? 'ar' : 'en'} />
            </div>

            {/* Client + description */}
            {client && (
              <div style={{ fontSize: 13, color: '#64748b', marginBottom: 4 }}>
                🏢{' '}
                <button onClick={() => router.push(`/clients/${client.id}`)} style={linkBtn}>
                  {getName(client.name, isAr)}
                </button>
              </div>
            )}

            {getName(project.description, isAr) && (
              <p style={{ margin: 0, fontSize: 12, color: '#94a3b8', maxWidth: 500 }}>
                {getName(project.description, isAr)}
              </p>
            )}
          </div>

          {/* Right: RAG + progress + days */}
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexShrink: 0 }}>

            {/* RAG */}
            <div style={{ textAlign: 'center' }}>
              <button onClick={openRAGModal} style={{
                padding: '7px 14px', borderRadius: 8, cursor: 'pointer',
                background: rag.bg, border: `1.5px solid ${rag.color}40`,
                color: rag.color, fontWeight: 700, fontSize: 13,
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <span style={{ fontSize: 18 }}>{rag.dot}</span>
                {isAr ? rag.ar : rag.en}
              </button>
              <p style={{ margin: '4px 0 0', fontSize: 10, color: '#94a3b8', textAlign: 'center' }}>
                {isAr ? 'اضغط للتحديث' : 'Click to update'}
              </p>
            </div>

            {/* Progress */}
            <div style={{ minWidth: 110 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 8 }}>
                <span style={{ fontSize: 11, color: '#64748b' }}>{isAr ? 'التقدم' : 'Progress'}</span>
                {editProgress ? (
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <input type="number" min={0} max={100} value={progressVal}
                      onChange={e => setProgressVal(Number(e.target.value))}
                      style={{ width: 50, padding: '2px 6px', fontSize: 12, border: '1px solid var(--color-border)', borderRadius: 4 }}
                    />
                    <button onClick={handleProgressSave} disabled={progSaving}
                      style={{ ...btnMini }}>{progSaving ? '...' : '✓'}</button>
                    <button onClick={() => setEditProgress(false)} style={{ ...btnMiniG }}>✕</button>
                  </div>
                ) : (
                  <button onClick={() => setEditProgress(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    <strong style={{
                      fontSize: 16, color: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                    }}>
                      {pct}%
                    </strong>
                  </button>
                )}
              </div>
              <div style={{ height: 8, background: '#e2e8f4', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{
                  height: '100%', borderRadius: 4, transition: 'width 0.4s',
                  background: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                  width: `${pct}%`,
                }} />
              </div>
            </div>

            {/* Days remaining */}
            {daysLeft !== null && (
              <div style={{ textAlign: 'center' }}>
                <div style={{
                  fontSize: 22, fontWeight: 800, lineHeight: 1,
                  color: daysLeft < 0 ? '#dc2626' : daysLeft < 30 ? '#d97706' : 'var(--color-navy)',
                }}>
                  {daysLeft < 0 ? `+${Math.abs(daysLeft)}` : daysLeft}
                </div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>
                  {daysLeft < 0
                    ? (isAr ? 'يوم تأخير' : 'days overdue')
                    : (isAr ? 'يوم متبقٍ' : 'days left')}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* - Tab nav - */}
      <div style={{ display: 'flex', gap: 1, borderBottom: '2px solid var(--color-border)', marginBottom: 20, flexWrap: 'wrap' }}>
        {TABS.map(t => (
          <button key={t.id}
            onClick={() => !t.comingSoon && setTab(t.id)}
            style={{
              padding: '8px 16px', fontSize: 12,
              fontWeight: tab === t.id ? 700 : 400,
              border: 'none', background: 'transparent',
              cursor: t.comingSoon ? 'default' : 'pointer',
              color: tab === t.id ? 'var(--color-navy)' : t.comingSoon ? '#cbd5e1' : '#94a3b8',
              borderBottom: tab === t.id ? '2px solid var(--color-gold, #c9983a)' : '2px solid transparent',
              marginBottom: -2,
              display: 'flex', alignItems: 'center', gap: 5,
              opacity: t.comingSoon ? 0.5 : 1,
            }}>
            {isAr ? t.ar : t.en}
            {t.badge !== undefined && t.badge > 0 && !t.comingSoon && (
              <span style={{
                fontSize: 10, padding: '1px 5px', borderRadius: 10,
                background: '#fee2e2', color: '#dc2626', fontWeight: 700,
              }}>{t.badge}</span>
            )}
            {t.comingSoon && (
              <span style={{
                fontSize: 9, padding: '1px 4px', borderRadius: 4,
                background: 'rgba(0,0,0,0.06)', color: '#94a3b8',
              }}>
                {isAr ? 'قريباً' : 'Soon'}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* - Tab: Overview - */}
      {tab === 'overview' && (
        <OverviewTab
          project={project} client={client} linkedGoals={linkedGoals}
          sponsor={sponsor} stakeholders={stakeholders}
          risks={risks} decisions={decisions}
          openRisks={openRisks} highRisks={highRisks}
          pendingDecs={pendingDecs} overdueDecs={overdueDecs}
          isAr={isAr}
          onEditRAG={openRAGModal}
          deliverableCount={deliverables.length}
          orgId={profile!.orgId}
          userId={user!.uid}
          lang={locale}
          onUpdate={loadAll}
        />
      )}

      {/* Deliverables tab */}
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

      {/* - Risks tab - */}
      {tab === 'risks' && (
        <ProjectRisksTab
          risks={risks}
          isAr={isAr}
          dir={dir}
          orgId={profile!.orgId}
          userId={user!.uid}
          projectId={projectId}
          canEdit={canEdit}
          onRefresh={loadAll}
        />
      )}

      {/* - Decisions tab - */}
      {tab === 'decisions' && (
        <ProjectDecisionsTab
          decisions={decisions}
          isAr={isAr}
          dir={dir}
          orgId={profile!.orgId}
          userId={user!.uid}
          projectId={projectId}
          projectName={getName(project.name, isAr)}
          canEdit={canEdit}
          onRefresh={loadAll}
        />
      )}

      {/* Benefits tab */}
      {tab === 'benefits' && (
        <ProjectBenefitsTab
          isAr={isAr}
          dir={dir}
          orgId={profile!.orgId}
          userId={user!.uid}
          projectId={projectId}
          canEdit={canEdit}
        />
      )}

      {/* Evidence tab */}
      {tab === 'evidence' && (
        <ProjectEvidenceTab
          isAr={isAr}
          dir={dir}
          orgId={profile!.orgId}
          userId={user!.uid}
          projectId={projectId}
          canEdit={canEdit}
        />
      )}

      {/* Coming soon tabs (charter, tasks, reports) */}
      {tab === 'raci' && (
        <ProjectRaciTab
          isAr={isAr}
          dir={dir}
          orgId={profile!.orgId}
          userId={user!.uid}
          projectId={projectId}
          canEdit={canEdit}
        />
      )}

      {tab === 'standards' && (
        <ProjectStandardsTab
          isAr={isAr}
          dir={dir}
          orgId={profile!.orgId}
          projectId={projectId}
        />
      )}

      {tab === 'closure' && (
        <ProjectClosureTab
          isAr={isAr}
          dir={dir}
          orgId={profile!.orgId}
          userId={user!.uid}
          project={project}
          canEdit={canEdit}
          decisionsCount={decisions.length}
          risksCount={risks.length}
        />
      )}

      {tab !== 'overview' && tab !== 'deliverables' && tab !== 'risks' && tab !== 'decisions' && tab !== 'benefits' && tab !== 'evidence' && tab !== 'raci' && tab !== 'standards' && tab !== 'closure' && (
        <ComingSoonPlaceholder tab={tab} isAr={isAr} />
      )}

      {/* - RAG Modal - */}
      {showRAGModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
        }}>
          <div style={{
            background: '#fff', borderRadius: 14, padding: 28,
            maxWidth: 440, width: '90%', boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
          }}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16, color: 'var(--color-navy)' }}>
              {isAr ? 'تحديث حالة المشروع (RAG)' : 'Update Project RAG Status'}
            </h3>

            {/* RAG selector */}
            <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
              {(['green', 'amber', 'red'] as RAGStatus[]).map(r => {
                const m = RAG_META[r];
                return (
                  <button key={r} type="button" onClick={() => { setNewRAG(r); setRagError(''); }}
                    style={{
                      flex: 1, padding: '10px 6px', borderRadius: 8, cursor: 'pointer',
                      border: `2px solid ${newRAG === r ? m.color : 'var(--color-border)'}`,
                      background: newRAG === r ? m.bg : '#fff',
                      color: newRAG === r ? m.color : '#94a3b8',
                      fontWeight: newRAG === r ? 700 : 400, fontSize: 12,
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                    }}>
                    <span style={{ fontSize: 20 }}>{m.dot}</span>
                    {isAr ? m.ar : m.en}
                  </button>
                );
              })}
            </div>

            {/* Comment — required for red */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                {isAr ? 'التعليق / السبب' : 'Comment / Reason'}
                {newRAG === 'red' && <span style={{ color: '#dc2626' }}> *</span>}
              </label>
              <textarea
                value={ragComment}
                onChange={e => { setRagComment(e.target.value); setRagError(''); }}
                rows={3}
                style={{
                  width: '100%', padding: '8px 11px', fontSize: 13,
                  border: `1px solid ${ragError ? '#dc2626' : 'var(--color-border)'}`,
                  borderRadius: 8, outline: 'none', resize: 'vertical', boxSizing: 'border-box',
                }}
                placeholder={isAr ? 'اشرح سبب تغيير الحالة...' : 'Describe why the status is changing...'}
              />
              {ragError && <p style={{ color: '#dc2626', fontSize: 12, margin: '4px 0 0' }}>{ragError}</p>}
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={handleRAGUpdate} disabled={ragSaving}
                style={{ ...btnPri, opacity: ragSaving ? 0.6 : 1 }}>
                {ragSaving ? '...' : (isAr ? 'تأكيد' : 'Confirm')}
              </button>
              <button onClick={() => { setShowRAGModal(false); setRagError(''); }} style={btnSec}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Overview Tab -------------------------------------------------------------

function OverviewTab({ project, client, linkedGoals, sponsor, stakeholders,
  risks, decisions, openRisks, highRisks, pendingDecs, overdueDecs,
  isAr, onEditRAG, deliverableCount, orgId, userId, lang, onUpdate,
}: {
  project:      Project;
  client:       Client | null;
  linkedGoals:  ClientGoal[];
  sponsor:      Stakeholder | undefined;
  stakeholders: Stakeholder[];
  risks:        Risk[];
  decisions:    Decision[];
  openRisks:    number;
  highRisks:    number;
  pendingDecs:  number;
  overdueDecs:  number;
  isAr:         boolean;
  onEditRAG:    () => void;
  deliverableCount: number;
  orgId: string;
  userId: string;
  lang: string;
  onUpdate: () => Promise<void>;
}) {
  const pct  = project.progressPercentage ?? 0;
  const rag  = RAG_META[project.ragStatus ?? 'green'];
  const pm   = project.projectManagerId ?? null;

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

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>

      {/* -- Engagement Context (spans full width, shown only for client_engagement) -- */}
      {project.projectContext === 'client_engagement' && (
        <EngagementContextCard project={project} isAr={isAr} />
      )}

      {/* -- Col 1 -- */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Linked Goals — always visible */}
        <OverviewCard icon="🎯" title={isAr ? 'الأهداف الاستراتيجية المرتبطة' : 'Linked Strategic Goals'}>
          {linkedGoals.length === 0 ? (
            <p style={{ color: '#94a3b8', fontSize: 12, margin: 0 }}>
              {isAr ? 'لا توجد أهداف مرتبطة' : 'No linked goals'}
            </p>
          ) : (
            linkedGoals.map(g => (
              <div key={g.id} style={{
                padding: '7px 10px', background: '#f8fafc', borderRadius: 6,
                marginBottom: 6, borderInlineStart: '3px solid var(--color-gold, #c9983a)',
              }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-navy)' }}>
                  {getName(g.name, isAr)}
                </div>
                {g.kpiName && (
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    📊 {getName(g.kpiName, isAr)}: {g.currentValue ?? 0}/{g.targetValue ?? 0} {g.unit}
                  </div>
                )}
                {/* Goal progress mini bar */}
                <div style={{ height: 3, background: '#e2e8f4', borderRadius: 2, overflow: 'hidden', marginTop: 5 }}>
                  <div style={{
                    height: '100%', borderRadius: 2,
                    background: '#c9983a',
                    width: `${g.progressPercentage ?? 0}%`,
                  }} />
                </div>
              </div>
            ))
          )}
        </OverviewCard>

        {/* RAG reason (if exists) */}
        {(project.ragReason || project.ragStatus !== 'green') && (
          <OverviewCard
            icon={RAG_META[project.ragStatus ?? 'green'].dot}
            title={isAr ? 'حالة المشروع' : 'RAG Status'}
            accent={RAG_META[project.ragStatus ?? 'green'].color}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{
                fontSize: 12, padding: '2px 8px', borderRadius: 20, fontWeight: 700,
                background: RAG_META[project.ragStatus ?? 'green'].bg,
                color: RAG_META[project.ragStatus ?? 'green'].color,
              }}>
                {isAr ? RAG_META[project.ragStatus ?? 'green'].ar : RAG_META[project.ragStatus ?? 'green'].en}
              </span>
              <button onClick={onEditRAG} style={{ ...linkBtn, fontSize: 11 }}>
                {isAr ? 'تحديث' : 'Update'}
              </button>
            </div>
            {project.ragReason ? (
              <p style={{ margin: 0, fontSize: 12, color: '#374151' }}>{project.ragReason}</p>
            ) : (
              <p style={{ margin: 0, fontSize: 11, color: '#94a3b8' }}>
                {isAr ? 'لا يوجد تعليق' : 'No comment added'}
              </p>
            )}
          </OverviewCard>
        )}
      </div>

      {/* -- Col 2 -- */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Timeline */}
        <OverviewCard icon="📅" title={isAr ? 'الجدول الزمني' : 'Timeline'}>
          <DetailRow label={isAr ? 'تاريخ البدء' : 'Start Date'} value={formatDate(project.startDate, isAr)} />
          <DetailRow label={isAr ? 'تاريخ الانتهاء' : 'End Date'}   value={formatDate(project.endDate, isAr)} />
          {project.endDate && (() => {
            const days = Math.ceil((toDate(project.endDate)!.getTime() - Date.now()) / 86400000);
            return (
              <div style={{ marginTop: 8, padding: '6px 10px', borderRadius: 6,
                background: days < 0 ? '#fee2e2' : days < 30 ? '#fef3c7' : '#f8fafc',
                fontSize: 12, fontWeight: 600,
                color: days < 0 ? '#dc2626' : days < 30 ? '#d97706' : '#374151',
              }}>
                {days < 0
                  ? (isAr ? `متأخر ${Math.abs(days)} يوم` : `${Math.abs(days)} days overdue`)
                  : (isAr ? `${days} يوم متبقٍ` : `${days} days remaining`)}
              </div>
            );
          })()}
        </OverviewCard>

        {/* Sponsor */}
        <OverviewCard icon="⭐" title={isAr ? 'الراعي' : 'Sponsor'}>
          {sponsor ? (
            <>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-navy)' }}>{sponsor.name}</div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                {sponsor.role && <span>{sponsor.role} · </span>}
                <span>{sponsor.email}</span>
              </div>
            </>
          ) : (
            <p style={{ color: '#94a3b8', fontSize: 12, margin: 0 }}>
              {isAr ? 'لم يُحدَّد راعٍ بعد' : 'No sponsor assigned yet'}
            </p>
          )}
        </OverviewCard>

        {/* Project Manager */}
        <OverviewCard icon="👤" title={isAr ? 'مدير المشروع' : 'Project Manager'}>
          {pm ? (
            <div style={{ fontSize: 13, color: 'var(--color-navy)', fontWeight: 500 }}>{pm}</div>
          ) : (
            <p style={{ color: '#94a3b8', fontSize: 12, margin: 0 }}>
              {isAr ? 'لم يُعيَّن مدير للمشروع' : 'No project manager assigned'}
            </p>
          )}
        </OverviewCard>
      </div>

      {/* -- Col 3 -- */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Count cards row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <CountCard label={isAr ? 'المخرجات' : 'Deliverables'} value={deliverableCount} icon="📦" />
          <CountCard label={isAr ? 'المخاطر' : 'Risks'} value={openRisks} alert={highRisks > 0} icon="⚠️" />
          <CountCard label={isAr ? 'القرارات' : 'Decisions'} value={pendingDecs} alert={overdueDecs > 0} icon="⚖" />
        </div>

        {/* High risks preview */}
        {highRisks > 0 && (
          <OverviewCard icon="🔥" title={isAr ? 'المخاطر العالية/الحرجة' : 'High/Critical Risks'} accent="#dc2626">
            {risks
              .filter(r => r.status === 'open' && (r.riskLevel === 'critical' || r.riskLevel === 'high'))
              .slice(0, 3)
              .map(r => (
                <div key={r.id} style={{
                  display: 'flex', gap: 8, alignItems: 'flex-start',
                  padding: '5px 0', borderBottom: '1px solid var(--color-border)',
                  fontSize: 12,
                }}>
                  <span style={{
                    padding: '1px 5px', borderRadius: 3, fontSize: 9, fontWeight: 700, flexShrink: 0, marginTop: 1,
                    background: r.riskLevel === 'critical' ? '#dc2626' : '#ea580c',
                    color: '#fff',
                  }}>
                    {(r.riskLevel ?? '').toUpperCase()}
                  </span>
                  <span style={{ color: '#374151', lineHeight: 1.4 }}>{riskDesc(r)}</span>
                </div>
              ))}
          </OverviewCard>
        )}

        {/* Pending decisions preview */}
        {pendingDecs > 0 && (
          <OverviewCard icon="⏳" title={isAr ? 'قرارات معلّقة' : 'Pending Decisions'} accent="#d97706">
            {decisions
              .filter(d => d.status === 'pending')
              .slice(0, 3)
              .map(d => {
                const overdue = d.requiredByDate && new Date(d.requiredByDate as any) < new Date();
                return (
                  <div key={d.id} style={{
                    padding: '5px 0', borderBottom: '1px solid var(--color-border)',
                    fontSize: 12, display: 'flex', justifyContent: 'space-between',
                  }}>
                    <span style={{ color: '#374151' }}>{d.title}</span>
                    {overdue && (
                      <span style={{ fontSize: 9, color: '#dc2626', fontWeight: 700, flexShrink: 0 }}>
                        {isAr ? 'متأخر' : 'OVERDUE'}
                      </span>
                    )}
                  </div>
                );
              })}
          </OverviewCard>
        )}

        {/* Budget if available */}
        {project.budget && (
          <OverviewCard icon="💰" title={isAr ? 'الميزانية' : 'Budget'}>
            <DetailRow label={isAr ? 'مخطط' : 'Planned'} value={`${project.budget.toFixed(1)} M SAR`} />
            {project.actualCost && (
              <DetailRow label={isAr ? 'الفعلي' : 'Actual'} value={`${project.actualCost.toFixed(1)} M SAR`} />
            )}
          </OverviewCard>
        )}

        {/* Tags */}
        {project.tags && project.tags.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {project.tags.map(t => (
              <span key={t} style={{
                padding: '2px 8px', borderRadius: 20, fontSize: 11,
                background: '#f1f5f9', color: '#475569',
              }}>{t}</span>
            ))}
          </div>
        )}

        {/* Organization Context */}
        <OrganizationContextCard
          project={project}
          orgId={orgId}
          userId={userId}
          lang={lang === 'ar' ? 'ar' : 'en'}
          onUpdate={onUpdate}
        />

        {/* Execution in نسق (the AI engine) */}
        <NasaqExecutionCard
          projectId={project.id}
          projectName={getName(project.name, isAr)}
          projectGoal={getName(project.description, isAr)}
          isAr={isAr}
        />
      </div>

      {/* Sprint 2K: Governance Readiness — full-width row */}
      <div style={{ gridColumn: '1/-1' }}>
        <ProjectReadinessCard readiness={govReadiness} isAr={isAr} />
      </div>
    </div>
  );
}

// --- Engagement Context Card ---

function EngagementContextCard({ project, isAr }: { project: Project; isAr: boolean }) {
  if (project.projectContext !== 'client_engagement') return null;

  const ENGAGEMENT_META: Record<string, { ar: string; en: string }> = {
    implementation: { ar: 'تنفيذ', en: 'Implementation' },
    advisory:       { ar: 'استشاري',       en: 'Advisory' },
    internal:       { ar: 'داخلي',         en: 'Internal' },
    operational:    { ar: 'تشغيلي',        en: 'Operational' },
    strategic:      { ar: 'استراتيجي',     en: 'Strategic' },
  };
  const DATA_META: Record<string, { ar: string; en: string; color: string }> = {
    not_started:       { ar: 'لم يبدأ',            en: 'Not Started',        color: '#6b7280' },
    partial:           { ar: 'جزئي',               en: 'Partial',            color: '#d97706' },
    ready_for_import:  { ar: 'جاهز للاستيراد',     en: 'Ready for Import',   color: '#2563eb' },
    imported:          { ar: 'مستورد',        en: 'Imported',           color: '#059669' },
    validated:         { ar: 'تم التحقق',           en: 'Validated',          color: '#7c3aed' },
  };
  const PROD_META: Record<string, { ar: string; en: string; color: string }> = {
    local_only:              { ar: 'محلي فقط',              en: 'Local Only',              color: '#6b7280' },
    deployed_pending_review: { ar: 'تم النشر — بانتظار المراجعة',  en: 'Deployed — Pending Review', color: '#d97706' },
    deployed_verified:       { ar: 'تم النشر — تم التحقق',          en: 'Deployed — Verified',     color: '#2563eb' },
    production_ready:        { ar: 'جاهز للإنتاج',          en: 'Production Ready',        color: '#059669' },
  };
  const SRC_META: Record<string, { ar: string; en: string }> = {
    not_available:    { ar: 'غير متاح',       en: 'Not Available' },
    uploaded:         { ar: 'مرفوع',       en: 'Uploaded' },
    manually_entered: { ar: 'مُدخل يدوياً',     en: 'Manually Entered' },
    imported:         { ar: 'مستورد',   en: 'Imported' },
  };

  const engType  = ENGAGEMENT_META[project.engagementType  ?? ''];
  const dataSt   = DATA_META[project.dataReadinessStatus   ?? ''];
  const prodSt   = PROD_META[project.productionStatus      ?? ''];
  const srcSt    = SRC_META[project.sourceDataStatus       ?? ''];

  // Group checklist by phase
  const phases: Record<string, typeof CLIENT_ENGAGEMENT_CHECKLIST> = {};
  for (const item of CLIENT_ENGAGEMENT_CHECKLIST) {
    phases[item.phase] = phases[item.phase] ?? [];
    phases[item.phase].push(item);
  }
  const doneCount = CLIENT_ENGAGEMENT_CHECKLIST.filter(i => i.status === 'done').length;
  const totalCount = CLIENT_ENGAGEMENT_CHECKLIST.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, gridColumn: '1/-1' }}>
      {/* Warning banner */}
      <div style={{ background: '#fef3c7', border: '1px solid #fde68a', borderRadius: 10, padding: '12px 16px', fontSize: 13, color: '#92400e', lineHeight: 1.6 }}>
        ⚠ {isAr
          ? 'يمثّل هذا المشروع تنفيذ المنصة وتخصيصها للجهة العميلة، وليس مشاريع محفظتها التشغيلية التي سيتم استيرادها لاحقاً.'
          : "This project represents platform implementation/customization for the client entity, not the client's operational portfolio projects, which will be imported later."}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {/* Context metadata */}
        <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '16px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 12 }}>
            🤝 {isAr ? 'سياق الارتباط' : 'Engagement Context'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { label: isAr ? 'نوع الارتباط'        : 'Engagement Type',    val: engType  ? (isAr ? engType.ar  : engType.en)  : '—' },
              { label: isAr ? 'جاهزية البيانات'    : 'Data Readiness',    val: dataSt   ? (isAr ? dataSt.ar   : dataSt.en)   : '—', color: dataSt?.color },
              { label: isAr ? 'حالة الإنتاج'          : 'Production Status', val: prodSt   ? (isAr ? prodSt.ar   : prodSt.en)   : '—', color: prodSt?.color },
              { label: isAr ? 'بيانات المصدر'       : 'Source Data',       val: srcSt    ? (isAr ? srcSt.ar    : srcSt.en)    : '—' },
              { label: isAr ? 'المرحلة'             : 'Phase',             val: project.implementationPhase   ?? '—' },
              { label: isAr ? 'السبرنت'            : 'Sprint',            val: project.implementationSprint  ?? '—' },
              { label: isAr ? 'الجهة المرتبطة'      : 'Linked Entity',     val: project.organizationEntityId  ? `ID: ${project.organizationEntityId.slice(0,8)}—` : (isAr ? 'يمكن ربطها لاحقاً' : 'Can be linked later') },
            ].map((row, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 0', borderBottom: '1px solid var(--color-border)' }}>
                <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{row.label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: row.color ?? 'var(--navy-mid)' }}>{row.val}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Checklist progress */}
        <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '16px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>
              📋 {isAr ? 'قائمة مهام التنفيذ' : 'Implementation Checklist'}
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--navy-mid)' }}>{doneCount}/{totalCount}</div>
          </div>
          {/* Progress bar */}
          <div style={{ height: 5, background: 'var(--color-border)', borderRadius: 3, overflow: 'hidden', marginBottom: 12 }}>
            <div style={{ height: '100%', background: 'linear-gradient(90deg, var(--gold), var(--gold-light))', width: `${(doneCount/totalCount)*100}%`, borderRadius: 3, transition: 'width .5s' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 260, overflowY: 'auto' }}>
            {Object.entries(phases).map(([phase, items]) => (
              <div key={phase}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '.06em', marginTop: 6, marginBottom: 4 }}>{phase}</div>
                {items.map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '3px 0' }}>
                    <span style={{ fontSize: 14, flexShrink: 0 }}>
                      {item.status === 'done' ? '✅' : item.status === 'in_progress' ? '🔄' : '⬜'}
                    </span>
                    <span style={{ fontSize: 11, color: item.status === 'done' ? 'var(--color-text-muted)' : 'var(--navy-mid)', textDecoration: item.status === 'done' ? 'line-through' : 'none', opacity: item.status === 'done' ? 0.7 : 1 }}>
                      {isAr ? item.titleAr : item.titleEn}
                    </span>
                    {item.sprint && <span style={{ fontSize: 9, color: 'var(--color-text-muted)', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 4, padding: '1px 5px', flexShrink: 0 }}>{item.sprint}</span>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Project Deliverables Tab ---


const DEL_STATUS_META: Record<string, { ar: string; en: string; bg: string; color: string }> = {
  defined:             { ar: 'محدد',            en: 'Defined',             bg: '#f1f5f9', color: '#475569' },
  in_progress:         { ar: 'قيد التنفيذ',     en: 'In Progress',         bg: '#dbeafe', color: '#1d4ed8' },
  ready_for_review:    { ar: 'جاهز للمراجعة',  en: 'Ready for Review',    bg: '#fef3c7', color: '#d97706' },
  under_client_review: { ar: 'مراجعة العميل',   en: 'Client Review',       bg: '#ede9fe', color: '#7c3aed' },
  accepted:            { ar: 'مقبول ✓',         en: 'Accepted ✓',          bg: '#dcfce7', color: '#15803d' },
  rejected:            { ar: 'مرفوض',           en: 'Rejected',            bg: '#fee2e2', color: '#dc2626' },
};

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
  const accepted  = deliverables.filter(d => d.status === 'accepted').length;
  const pending   = deliverables.filter(d => d.status !== 'accepted' && d.status !== 'rejected').length;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, color: 'var(--color-navy)' }}>
            {isAr ? `المخرجات (${deliverables.length})` : `Deliverables (${deliverables.length})`}
          </h3>
          {deliverables.length > 0 && (
            <p style={{ margin: '2px 0 0', fontSize: 11, color: '#64748b' }}>
              {accepted} {isAr ? 'مقبول' : 'accepted'} · {pending} {isAr ? 'قيد التنفيذ' : 'in progress'}
            </p>
          )}
        </div>
        <button
          onClick={() => router.push(`/deliverables?projectId=${projectId}`)}
          style={btnSec}>
          {isAr ? 'إدارة المخرجات' : 'Manage Deliverables'}
        </button>
      </div>

      {deliverables.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 20px' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>📦</div>
          <p style={{ color: '#64748b', fontSize: 14, marginBottom: 16 }}>
            {isAr ? 'لا توجد مخرجات لهذا المشروع' : 'No deliverables for this project'}
          </p>
          <button onClick={() => router.push(`/deliverables?projectId=${projectId}`)} style={btnPri}>
            {isAr ? '+ إضافة مخرج' : '+ Add Deliverable'}
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {deliverables.map(d => {
            const sm = DEL_STATUS_META[d.status] ?? DEL_STATUS_META.defined;
            const checked = d.acceptanceCriteria.filter(c => c.checked).length;
            const total   = d.acceptanceCriteria.length;
            const isOverdue = d.dueDate && new Date(d.dueDate) < new Date() && d.status !== 'accepted';

            return (
              <div key={d.id} style={{
                ...card,
                padding: 14,
                background: d.status === 'accepted' ? '#f0fdf4' : '#fff',
                borderColor: d.status === 'rejected' ? '#fca5a5' : d.status === 'accepted' ? '#86efac' : 'var(--color-border)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 10, fontWeight: 700, background: '#f1f5f9', color: '#64748b' }}>
                        v{d.version}
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-navy)' }}>
                        {getName(d.name, isAr)}
                      </span>
                      <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, fontWeight: 600, background: sm.bg, color: sm.color }}>
                        {isAr ? sm.ar : sm.en}
                      </span>
                      {isOverdue && <span style={{ fontSize: 9, color: '#dc2626', fontWeight: 700 }}>{isAr ? 'متأخر' : 'OVERDUE'}</span>}
                    </div>

                    {/* Due date + criteria progress */}
                    <div style={{ display: 'flex', gap: 12, fontSize: 11, color: '#94a3b8' }}>
                      {d.dueDate && <span>?? {new Date(d.dueDate).toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short' })}</span>}
                      {total > 0 && <span>? {checked}/{total} {isAr ? 'معايير' : 'criteria'}</span>}
                    </div>
                  </div>

                  {/* Accepted sign-off info */}
                  {d.status === 'accepted' && d.signOff && (
                    <div style={{ fontSize: 10, color: '#15803d', textAlign: 'end', flexShrink: 0 }}>
                      ✓ {d.signOff.acceptedBy}
                    </div>
                  )}
                </div>

                {/* Rejection feedback */}
                {d.status === 'rejected' && d.rejectionFeedback && (
                  <div style={{ marginTop: 8, padding: '5px 8px', background: '#fee2e2', borderRadius: 5, fontSize: 11, color: '#dc2626' }}>
                    {d.rejectionFeedback}
                  </div>
                )}

                {/* Criteria mini-bar */}
                {total > 0 && (
                  <div style={{ marginTop: 8, height: 3, background: '#e2e8f4', borderRadius: 2, overflow: 'hidden' }}>
                    <div style={{ height: '100%', borderRadius: 2, background: '#15803d', width: `${(checked / total) * 100}%` }} />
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

// --- Coming Soon Placeholder --------------------------------------------------

function ComingSoonPlaceholder({ tab, isAr }: { tab: Tab; isAr: boolean }) {
  const LABELS: Record<Tab, { ar: string; en: string; icon: string }> = {
    overview:     { ar: 'نظرة عامة',  en: 'Overview',      icon: '📊' },
    charter:      { ar: 'الميثاق',    en: 'Charter',        icon: '📜' },
    deliverables: { ar: 'المخرجات',  en: 'Deliverables',   icon: '📦' },
    tasks:        { ar: 'المهام',      en: 'Tasks',          icon: '✅' },
    risks:        { ar: 'المخاطر',    en: 'Risks',           icon: '⚠️' },
    decisions:    { ar: 'القرارات',   en: 'Decisions',       icon: '⚖' },
    reports:      { ar: 'التقارير',   en: 'Reports',         icon: '📈' },
    benefits:     { ar: 'المنافع',     en: 'Benefits',        icon: '💎' },
    evidence:     { ar: 'الأدلة',      en: 'Evidence',        icon: '.' },
    raci:         { ar: 'RACI',          en: 'RACI',            icon: '.' },
    standards:    { ar: 'المعايير',     en: 'Standards',       icon: '.' },
    closure:      { ar: 'الإغلاق',      en: 'Closure',         icon: '.' },
  };
  const l = LABELS[tab];
  return (
    <div style={{ textAlign: 'center', padding: '64px 20px' }}>
      <div style={{ fontSize: 44, marginBottom: 16 }}>{l.icon}</div>
      <h3 style={{ margin: '0 0 8px', fontSize: 17, color: 'var(--color-navy)' }}>
        {isAr ? l.ar : l.en}
      </h3>
      <span style={{
        fontSize: 12, padding: '4px 12px', background: '#f1f5f9',
        borderRadius: 20, color: '#64748b',
      }}>
        {isAr ? 'قادم في الإصدار التالي' : 'Coming in next release'}
      </span>
    </div>
  );
}

// --- Small components ---------------------------------------------------------

function OverviewCard({ icon, title, accent, children }: {
  icon: string; title: string; accent?: string; children: React.ReactNode;
}) {
  return (
    <div style={{ ...card }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 16 }}>{icon}</span>
        <h3 style={{ margin: 0, fontSize: 12, fontWeight: 700, color: accent ?? 'var(--color-navy)' }}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

function CountCard({ label, value, alert, muted, icon }: {
  label: string; value: string | number; alert?: boolean; muted?: boolean; icon: string;
}) {
  return (
    <div style={{
      ...card, padding: '12px 10px', textAlign: 'center',
      borderColor: alert ? '#fca5a5' : undefined,
    }}>
      <div style={{ fontSize: 18, marginBottom: 3 }}>{icon}</div>
      <div style={{
        fontSize: 20, fontWeight: 800, lineHeight: 1,
        color: muted ? '#cbd5e1' : alert ? '#dc2626' : 'var(--color-navy)',
      }}>
        {value}
      </div>
      <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{label}</div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between',
      padding: '4px 0', borderBottom: '1px solid var(--color-border)',
      fontSize: 12,
    }}>
      <span style={{ color: '#94a3b8' }}>{label}</span>
      <span style={{ color: 'var(--color-navy)', fontWeight: 500 }}>{value}</span>
    </div>
  );
}

function Spinner({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <span style={{ color: '#94a3b8', fontSize: 14 }}>{isAr ? 'جارٍ التحميل...' : 'Loading...'}</span>
    </div>
  );
}

// --- Styles -------------------------------------------------------------------

const card: React.CSSProperties = {
  background: 'var(--color-bg-card, #fff)',
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 12, padding: 16,
  boxShadow: '0 1px 4px rgba(15,31,61,0.06)',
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

const btnMini: React.CSSProperties = {
  padding: '2px 7px', fontSize: 11, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 4, cursor: 'pointer',
};

const btnMiniG: React.CSSProperties = {
  padding: '2px 7px', fontSize: 11,
  background: 'transparent', color: '#94a3b8',
  border: '1px solid var(--color-border)', borderRadius: 4, cursor: 'pointer',
};

// --- Project Risks Tab --------------------------------------------------------

const RISK_TYPE_META: Record<RiskType, { ar: string; en: string }> = {
  strategic:     { ar: 'استراتيجي',  en: 'Strategic' },
  operational:   { ar: 'تشغيلي',     en: 'Operational' },
  financial:     { ar: 'مالي',        en: 'Financial' },
  technical:     { ar: 'تقني',        en: 'Technical' },
  legal:         { ar: 'قانوني',      en: 'Legal' },
  reputational:  { ar: 'سمعة',        en: 'Reputational' },
};

const RISK_STATUS_META: Record<RiskStatus, { ar: string; en: string; color: string; bg: string }> = {
  open:      { ar: 'مفتوح',    en: 'Open',      color: '#dc2626', bg: '#fee2e2' },
  mitigated: { ar: 'تمت المعالجة',   en: 'Mitigated', color: '#d97706', bg: '#fef3c7' },
  accepted:  { ar: 'مقبول',    en: 'Accepted',  color: '#6b7280', bg: '#f3f4f6' },
  closed:    { ar: 'مغلق',     en: 'Closed',    color: '#059669', bg: '#d1fae5' },
};

const LEVEL_META: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  critical: { ar: 'حرج',    en: 'Critical', color: '#7f1d1d', bg: '#fee2e2' },
  high:     { ar: 'عالٍ',   en: 'High',     color: '#dc2626', bg: '#fee2e2' },
  medium:   { ar: 'متوسط',  en: 'Medium',   color: '#d97706', bg: '#fef3c7' },
  low:      { ar: 'منخفض',  en: 'Low',      color: '#059669', bg: '#d1fae5' },
};

// 5×5 cell color based on prob & impact
function heatCell(prob: number, imp: number): string {
  const s = prob * imp;
  if (s >= 15) return '#ef4444';
  if (s >= 8)  return '#f97316';
  if (s >= 4)  return '#fbbf24';
  return '#4ade80';
}

const BLANK_RISK: CreateRiskInput = {
  descriptionAr: '', descriptionEn: '', type: 'operational',
  probability: 3, impact: 3, owner: '', mitigationAr: '', mitigationEn: '',
};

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
    if (!confirm(isAr ? 'حذف هذا الخطر؟' : 'Delete this risk?')) return;
    setBusy(riskId);
    try {
      await deleteRisk(orgId, riskId, userId);
      onRefresh();
    } catch (e) { alert(String(e)); }
    finally { setBusy(null); }
  }

  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };
  const inp: React.CSSProperties = { width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid #e2e8f4', borderRadius: 7, background: '#fff', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' };

  return (
    <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
        {[
          { label: isAr ? 'إجمالي المخاطر'  : 'Total Risks',   value: risks.length, color: '#0f1f3d' },
          { label: isAr ? 'مفتوح'           : 'Open',          value: open,          color: '#dc2626' },
          { label: isAr ? 'عالية / حرجة'    : 'High / Critical',value: critical,     color: '#d97706' },
          { label: isAr ? 'متوسط الدرجة'    : 'Avg Score',     value: avgScore,      color: '#6b7280' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['list', 'heatmap'] as const).map(v => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 7, cursor: 'pointer',
              border: `1px solid ${view === v ? '#0f1f3d' : '#e2e8f4'}`,
              background: view === v ? '#0f1f3d' : '#fff',
              color: view === v ? '#fff' : '#64748b',
            }}>
              {v === 'list' ? (isAr ? '📋 قائمة' : '📋 List') : (isAr ? '🔥 خريطة حرارية' : '🔥 Heat Map')}
            </button>
          ))}
        </div>
        {canEdit && (
          <button onClick={() => setShowForm(s => !s)} style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, background: '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
            {isAr ? '+ خطر' : '+ Risk'}
          </button>
        )}
      </div>

      {/* Create Form */}
      {showForm && (
        <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 18 }}>
          <DraftNotice draft={draft} />
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 14 }}>
            {isAr ? '⚠️ تسجيل خطر جديد' : '⚠️ Register New Risk'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'وصف الخطر (عربي) *' : 'Risk Description (AR) *'}</label>
              <textarea dir="rtl" rows={2} value={form.descriptionAr} onChange={e => setForm(f => ({ ...f, descriptionAr: e.target.value }))} placeholder={isAr ? 'صف الخطر...' : 'Describe the risk...'} style={{ ...inp, resize: 'vertical' }} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'النوع' : 'Type'}</label>
              <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as RiskType }))} style={inp}>
                {Object.entries(RISK_TYPE_META).map(([k, v]) => <option key={k} value={k}>{isAr ? v.ar : v.en}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>{isAr ? 'المسؤول *' : 'Owner *'}</label>
              <input value={form.owner} onChange={e => setForm(f => ({ ...f, owner: e.target.value }))} placeholder={isAr ? 'الاسم...' : 'Name...'} style={inp} />
            </div>
            {/* Probability × Impact sliders */}
            <div>
              <label style={lbl}>{isAr ? `الاحتمالية: ${form.probability}/5` : `Probability: ${form.probability}/5`}</label>
              <input type="range" min={1} max={5} value={form.probability} onChange={e => setForm(f => ({ ...f, probability: +e.target.value }))} style={{ width: '100%' }} />
            </div>
            <div>
              <label style={lbl}>{isAr ? `التأثير: ${form.impact}/5` : `Impact: ${form.impact}/5`}</label>
              <input type="range" min={1} max={5} value={form.impact} onChange={e => setForm(f => ({ ...f, impact: +e.target.value }))} style={{ width: '100%' }} />
            </div>
            {/* Live score preview */}
            <div style={{ gridColumn: '1/-1', display: 'flex', alignItems: 'center', gap: 8 }}>
              {(() => {
                const level = calcRiskLevel(form.probability, form.impact);
                const lm = LEVEL_META[level];
                return (
                  <>
                    <span style={{ fontSize: 12, color: '#94a3b8' }}>{isAr ? 'الدرجة:' : 'Score:'}</span>
                    <span style={{ fontSize: 18, fontWeight: 800, color: lm.color }}>{form.probability * form.impact}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: lm.color, background: lm.bg, padding: '2px 10px', borderRadius: 99 }}>
                      {isAr ? lm.ar : lm.en}
                    </span>
                  </>
                );
              })()}
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'خطة المعالجة' : 'Mitigation Plan'}</label>
              <textarea dir="rtl" rows={2} value={form.mitigationAr ?? ''} onChange={e => setForm(f => ({ ...f, mitigationAr: e.target.value }))} placeholder={isAr ? 'كيف ستعالج هذا الخطر؟' : 'How will you mitigate this risk?'} style={{ ...inp, resize: 'vertical' }} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
            <button onClick={() => setShowForm(false)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button onClick={handleCreate} disabled={saving} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: saving ? 'not-allowed' : 'pointer' }}>
              {saving ? '⏳' : (isAr ? '✓ حفظ' : '✓ Save')}
            </button>
          </div>
        </div>
      )}

      {/* Heat Map View */}
      {view === 'heatmap' && (
        <div style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12, padding: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 16 }}>
            {isAr ? '📊 مصفوفة المخاطر (الاحتمالية × التأثير)' : '📊 Risk Matrix (Probability × Impact)'}
          </div>
          {/* 5×5 Grid */}
          <div style={{ display: 'inline-block', position: 'relative' }}>
            {/* Y Label */}
            <div style={{ position: 'absolute', insetInlineStart: -28, top: '50%', transform: 'translateY(-50%) rotate(-90deg)', fontSize: 10, color: '#94a3b8', whiteSpace: 'nowrap' }}>
              {isAr ? '↑ الاحتمالية' : '↑ Probability'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,44px)', gap: 3 }}>
              {[5,4,3,2,1].map(prob =>
                [1,2,3,4,5].map(imp => {
                  const cellRisks = risks.filter(r => r.probability === prob && r.impact === imp);
                  const bg = heatCell(prob, imp);
                  return (
                    <div key={`${prob}-${imp}`} style={{
                      width: 44, height: 44, borderRadius: 6, background: bg,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 11, fontWeight: 700, color: '#fff',
                      position: 'relative', cursor: cellRisks.length ? 'pointer' : 'default',
                      opacity: 0.85,
                    }} title={cellRisks.map(r => r.ref).join(', ')}>
                      {cellRisks.length > 0 && (
                        <span style={{ background: 'rgba(0,0,0,0.35)', borderRadius: '50%', width: 20, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10 }}>
                          {cellRisks.length}
                        </span>
                      )}
                      {cellRisks.length === 0 && <span style={{ opacity: 0.3, fontSize: 9 }}>{prob}×{imp}</span>}
                    </div>
                  );
                })
              )}
            </div>
            {/* X Label */}
            <div style={{ textAlign: 'center', fontSize: 10, color: '#94a3b8', marginTop: 6 }}>
              {isAr ? 'التأثير ←' : 'Impact →'}
            </div>
          </div>
          {/* Legend */}
          <div style={{ display: 'flex', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
            {[['#4ade80', isAr ? 'منخفض (1-3)' : 'Low (1-3)'], ['#fbbf24', isAr ? 'متوسط (4-7)' : 'Medium (4-7)'], ['#f97316', isAr ? 'عالٍ (8-14)' : 'High (8-14)'], ['#ef4444', isAr ? 'حرج (15-25)' : 'Critical (15-25)']].map(([color, label]) => (
              <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                <div style={{ width: 12, height: 12, borderRadius: 3, background: color }} />
                <span style={{ color: '#64748b' }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* List View */}
      {view === 'list' && (
        risks.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12 }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>🛡</div>
            <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>{isAr ? 'لا توجد مخاطر مسجلة' : 'No risks registered'}</div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{canEdit ? (isAr ? 'اضغط «+ خطر» لإضافة أول خطر' : 'Click "+ Risk" to add the first risk') : ''}</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {risks.map(r => {
              const lm  = LEVEL_META[r.riskLevel ?? 'low'];
              const sm  = RISK_STATUS_META[r.status as RiskStatus] ?? RISK_STATUS_META.open;
              const tm  = RISK_TYPE_META[r.type as RiskType];
              const isBusy = busy === r.id;
              return (
                <div key={r.id} style={{ background: '#fff', border: `1px solid ${r.status === 'open' && (r.riskLevel === 'critical' || r.riskLevel === 'high') ? '#fecaca' : '#e2e8f4'}`, borderRadius: 10, padding: '12px 16px', display: 'flex', alignItems: 'flex-start', gap: 12, borderInlineStart: `4px solid ${lm.color}` }}>
                  {/* Score badge */}
                  <div style={{ width: 40, height: 40, borderRadius: 8, background: lm.bg, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <span style={{ fontSize: 16, fontWeight: 800, color: lm.color }}>{r.score}</span>
                    <span style={{ fontSize: 8, color: lm.color }}>{isAr ? lm.ar : lm.en}</span>
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10, fontFamily: 'monospace', fontWeight: 700, color: '#94a3b8' }}>{r.ref}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: sm.color, background: sm.bg, padding: '1px 8px', borderRadius: 99 }}>{isAr ? sm.ar : sm.en}</span>
                      <span style={{ fontSize: 11, color: '#6b7280', background: '#f3f4f6', padding: '1px 8px', borderRadius: 99 }}>{isAr ? tm?.ar : tm?.en}</span>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0f1f3d', marginTop: 4 }}>
                      {typeof r.description === 'object' ? (isAr ? r.description.ar : r.description.en) : (r.description ?? '')}
                    </div>
                    <div style={{ display: 'flex', gap: 12, marginTop: 4, fontSize: 11, color: '#94a3b8', flexWrap: 'wrap' }}>
                      <span>?? {r.owner}</span>
                      <span>{isAr ? `احتمال: ${r.probability}/5` : `P: ${r.probability}/5`}</span>
                      <span>{isAr ? `تأثير: ${r.impact}/5` : `I: ${r.impact}/5`}</span>
                    </div>
                    {r.mitigation && (typeof r.mitigation === 'object' ? r.mitigation.ar : r.mitigation) && (
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, fontStyle: 'italic' }}>
                        🛡 {typeof r.mitigation === 'object' ? (isAr ? r.mitigation.ar : r.mitigation.en) : r.mitigation}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  {canEdit && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
                      <select
                        value={r.status}
                        disabled={isBusy}
                        onChange={e => handleStatusChange(r.id, e.target.value as RiskStatus)}
                        style={{ fontSize: 11, padding: '3px 6px', borderRadius: 6, border: '1px solid #e2e8f4', background: '#f9fafb', cursor: 'pointer' }}>
                        {Object.entries(RISK_STATUS_META).map(([k, v]) => <option key={k} value={k}>{isAr ? v.ar : v.en}</option>)}
                      </select>
                      <button onClick={() => handleDelete(r.id)} disabled={isBusy} style={{ fontSize: 10, color: '#fca5a5', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'center' }}>
                        {isBusy ? '⏳' : (isAr ? 'حذف' : 'Delete')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}

// --- Project Decisions Tab ----------------------------------------------------

const DEC_STATUS: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  pending:   { ar: 'معلّق',  en: 'Pending',   color: '#d97706', bg: '#fef3c7' },
  decided:   { ar: 'تم اتخاذه',      en: 'Decided',   color: '#059669', bg: '#d1fae5' },
  deferred:  { ar: 'مؤجل',   en: 'Deferred',  color: '#6b7280', bg: '#f3f4f6' },
  cancelled: { ar: 'ملغى',   en: 'Cancelled', color: '#dc2626', bg: '#fee2e2' },
};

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

  function fmtDate(d: Date | unknown): string {
    if (!d) return '—';
    const dt = d instanceof Date ? d : (typeof (d as any).toDate === 'function' ? (d as any).toDate() : new Date(d as any));
    return dt.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  }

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
    if (!confirm(isAr ? 'إلغاء هذا القرار؟' : 'Cancel this decision?')) return;
    try { await cancelDecision(orgId, id, userId); onRefresh(); }
    catch (e) { alert(String(e)); }
  }

  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };
  const inp: React.CSSProperties = { width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid #e2e8f4', borderRadius: 7, background: '#fff', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' };

  return (
    <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
        {[
          { label: isAr ? 'الإجمالي' : 'Total',    value: decisions.length, color: '#0f1f3d' },
          { label: isAr ? 'معلّق' : 'Pending',   value: pending,          color: '#d97706' },
          { label: isAr ? 'متأخرة' : 'Overdue',  value: overdue_,         color: '#dc2626' },
          { label: isAr ? 'تم اتخاذه' : 'Decided',value: decided,          color: '#059669' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        {canEdit && (
          <button onClick={() => setShowForm(s => !s)} style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, background: '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
            {isAr ? '+ قرار' : '+ Decision'}
          </button>
        )}
      </div>

      {/* Create Form */}
      {showForm && (
        <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 18 }}>
          <DraftNotice draft={draft} />
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 14 }}>
            {isAr ? '➕ قرار جديد' : '➕ New Decision'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={lbl}>{isAr ? 'العنوان (عربي) *' : 'Title (AR) *'}</label>
              <input dir="rtl" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder={isAr ? 'عنوان واضح...' : 'Clear title...'} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'العنوان (إنجليزي)' : 'Title (EN)'}</label>
              <input dir="ltr" value={form.titleEn ?? ''} onChange={e => setForm(f => ({ ...f, titleEn: e.target.value }))} placeholder="Decision title..." style={inp} />
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'السياق *' : 'Context *'}</label>
              <textarea rows={2} value={form.context} onChange={e => setForm(f => ({ ...f, context: e.target.value }))} placeholder={isAr ? 'لماذا يلزم هذا القرار؟' : 'Why is this decision needed?'} style={{ ...inp, resize: 'vertical' }} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'المعتمِد' : 'Approver'}</label>
              <input value={form.approver} onChange={e => setForm(f => ({ ...f, approver: e.target.value }))} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'مطلوب بحلول' : 'Required By'}</label>
              <input type="date" value={form.requiredByDateStr} onChange={e => setForm(f => ({ ...f, requiredByDateStr: e.target.value }))} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'التأثير' : 'Impact'}</label>
              <select value={form.impact} onChange={e => setForm(f => ({ ...f, impact: e.target.value }))} style={inp}>
                <option value="low">{isAr ? 'منخفض' : 'Low'}</option>
                <option value="medium">{isAr ? 'متوسط' : 'Medium'}</option>
                <option value="high">{isAr ? 'عالٍ' : 'High'}</option>
                <option value="critical">{isAr ? 'حرج' : 'Critical'}</option>
              </select>
            </div>
            <div>
              <label style={lbl}>{isAr ? 'التوصية' : 'Recommendation'}</label>
              <input value={form.recommendation ?? ''} onChange={e => setForm(f => ({ ...f, recommendation: e.target.value }))} style={inp} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
            <button onClick={() => setShowForm(false)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button onClick={handleCreate} disabled={saving || !form.title.trim()} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
              {saving ? '⏳' : (isAr ? '✓ حفظ' : '✓ Save')}
            </button>
          </div>
        </div>
      )}

      {/* Decision list */}
      {decisions.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 0', background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>⚖</div>
          <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>{isAr ? 'لا توجد قرارات مرتبطة بهذا المشروع' : 'No decisions linked to this project'}</div>
          {canEdit && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{isAr ? 'اضغط «+ قرار» لإضافة قرار' : 'Click "+ Decision" to add one'}</div>}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {decisions.map(d => {
            const over = isOverdue(d);
            const sm   = DEC_STATUS[d.status ?? 'pending'] ?? DEC_STATUS.pending;
            return (
              <div key={d.id} style={{ background: '#fff', border: `1px solid ${over ? '#fecaca' : '#e2e8f4'}`, borderRadius: 10, overflow: 'hidden', borderInlineStart: `4px solid ${sm.color}` }}>
                <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  {/* Status + overdue */}
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0, alignItems: 'center' }}>
                    {over && <span style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: 99 }}>? {isAr ? 'متأخرة' : 'Overdue'}</span>}
                    <span style={{ fontSize: 11, fontWeight: 600, color: sm.color, background: sm.bg, padding: '2px 8px', borderRadius: 99 }}>{isAr ? sm.ar : sm.en}</span>
                  </div>
                  {/* Title + meta */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d' }}>{d.title}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {d.approver && <span>?? {d.approver}</span>}
                      {d.requiredByDate && <span style={{ color: over ? '#dc2626' : '#94a3b8' }}>?? {fmtDate(d.requiredByDate)}</span>}
                      {d.context && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>{d.context}</span>}
                    </div>
                    {d.status === 'decided' && d.decision && (
                      <div style={{ marginTop: 6, background: '#d1fae5', borderRadius: 6, padding: '4px 10px', fontSize: 12, color: '#065f46', fontWeight: 600 }}>
                        ✓ {d.decision}
                      </div>
                    )}
                  </div>
                  {/* Actions */}
                  {canEdit && d.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      <button onClick={() => { setShowClose(d.id); setCloseForm({ decision: '', rationale: '', decidedBy: '' }); }}
                        style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, background: '#d1fae5', color: '#059669', border: '1px solid #059669', borderRadius: 6, cursor: 'pointer' }}>
                        {isAr ? '⚖ اتخاذ القرار' : '⚖ Decide'}
                      </button>
                      <button onClick={() => handleDefer(d.id)}
                        style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, background: '#f3f4f6', color: '#6b7280', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer' }}>
                        {isAr ? '⏸' : '⏸'}
                      </button>
                      <button onClick={() => handleCancel(d.id)}
                        style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, cursor: 'pointer' }}>
                        {isAr ? '✕' : '✕'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Close form inline */}
                {showClose === d.id && (
                  <div style={{ padding: '12px 16px', background: '#f0fdf4', borderTop: '1px solid #86efac' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                      <div>
                        <label style={lbl}>{isAr ? 'القرار *' : 'Decision *'}</label>
                        <input value={closeForm.decision} onChange={e => setCloseForm(f => ({ ...f, decision: e.target.value }))} style={inp} />
                      </div>
                      <div>
                        <label style={lbl}>{isAr ? 'اتخذه' : 'Decided By'}</label>
                        <input value={closeForm.decidedBy} onChange={e => setCloseForm(f => ({ ...f, decidedBy: e.target.value }))} style={inp} />
                      </div>
                      <div style={{ gridColumn: '1/-1' }}>
                        <label style={lbl}>{isAr ? 'المبررات' : 'Rationale'}</label>
                        <input value={closeForm.rationale} onChange={e => setCloseForm(f => ({ ...f, rationale: e.target.value }))} style={inp} />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button onClick={() => setShowClose(null)} style={{ padding: '6px 14px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 6, cursor: 'pointer', color: '#4a5673' }}>
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button onClick={() => handleClose(d.id)} disabled={saving || !closeForm.decision.trim()} style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, background: '#059669', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
                        {saving ? '⏳' : (isAr ? '✓ تأكيد' : '✓ Confirm')}
                      </button>
                    </div>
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






// --- Project Benefits Tab (Sprint 2E) -----------------------------------------

const BENEFIT_STATUS_CFG: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  planned:             { ar: 'مخطط',          en: 'Planned',             color: '#6b7280', bg: '#f3f4f6' },
  in_progress:         { ar: 'قيد التنفيذ',           en: 'In Progress',         color: '#2563eb', bg: '#dbeafe' },
  realized:            { ar: 'متحققة ✓',         en: 'Realized ✓',          color: '#059669', bg: '#d1fae5' },
  partially_realized:  { ar: 'متحققة جزئياً',   en: 'Partially Realized',  color: '#d97706', bg: '#fef3c7' },
  not_realized:        { ar: 'غير متحققة',       en: 'Not Realized',        color: '#dc2626', bg: '#fee2e2' },
  cancelled:           { ar: 'ملغى',           en: 'Cancelled',           color: '#94a3b8', bg: '#f1f5f9' },
  // Legacy compat
  tracking:            { ar: 'قيد المتابعة',           en: 'Tracking',            color: '#d97706', bg: '#fef3c7' },
  achieved:            { ar: 'تحققت',           en: 'Achieved',            color: '#059669', bg: '#d1fae5' },
  not_achieved:        { ar: 'لم تتحقق',       en: 'Not Achieved',        color: '#dc2626', bg: '#fee2e2' },
};

const BENEFIT_CATEGORY_CFG: Record<string, { ar: string; en: string; color: string }> = {
  financial:      { ar: 'مالي',           en: 'Financial',      color: '#c9983a' },
  operational:    { ar: 'تشغيلي',         en: 'Operational',    color: '#2563eb' },
  customer:       { ar: 'العملاء',   en: 'Customer',       color: '#7c3aed' },
  compliance:     { ar: 'الامتثال',          en: 'Compliance',     color: '#059669' },
  risk_reduction: { ar: 'خفض المخاطر', en: 'Risk Reduction',  color: '#dc2626' },
  capability:     { ar: 'القدرات',           en: 'Capability',     color: '#0f766e' },
  other:          { ar: 'أخرى',            en: 'Other',          color: '#6b7280' },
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
    } catch { setFormError(isAr ? 'فشل الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };
  const inp: React.CSSProperties = { width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid #e2e8f4', borderRadius: 7, background: '#fff', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' };

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
      {isAr ? 'جارٍ التحميل...' : 'Loading...'}
    </div>
  );

  return (
    <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
        {[
          { label: isAr ? 'إجمالي المنافع' : 'Total Benefits', value: benefits.length, color: '#0f1f3d' },
          { label: isAr ? 'متحققة' : 'Realized',          value: realized,   color: '#059669' },
          { label: isAr ? 'قيد التنفيذ' : 'In Progress',       value: inProgress, color: '#2563eb' },
          { label: isAr ? 'متوسط التقدم' : 'Avg Progress', value: `${avgActual}%`, color: '#d97706' },
        ].map(s => (
          <div key={s.label} style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        {canEdit && (
          <button onClick={() => { setShowForm(s => !s); setFormError(''); }}
            style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, background: '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
            {isAr ? '+ منفعة' : '+ Benefit'}
          </button>
        )}
      </div>

      {/* Create form */}
      {showForm && (
        <div style={{ background: '#f8fff8', border: '1px solid #86efac', borderRadius: 12, padding: 18 }}>
          <DraftNotice draft={draft} />
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 14 }}>
            💎 {isAr ? 'تسجيل منفعة جديدة' : 'Register New Benefit'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'اسم المنفعة *' : 'Benefit Name *'}</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder={isAr ? 'مثال: خفض التكاليف التشغيلية بنسبة 20%' : 'e.g. Reduce operational costs by 20%'} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'الفئة' : 'Category'}</label>
              <select value={form.category ?? 'other'} onChange={e => setForm(f => ({ ...f, category: e.target.value as Benefit['category'] }))} style={inp}>
                {Object.entries(BENEFIT_CATEGORY_CFG).map(([k, v]) => (
                  <option key={k} value={k}>{isAr ? v.ar : v.en}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={lbl}>{isAr ? 'الحالة' : 'Status'}</label>
              <select value={form.status ?? 'planned'} onChange={e => setForm(f => ({ ...f, status: e.target.value as Benefit['status'] }))} style={inp}>
                {['planned','in_progress','realized','partially_realized','not_realized','cancelled'].map(s => {
                  const cfg = BENEFIT_STATUS_CFG[s];
                  return <option key={s} value={s}>{isAr ? cfg.ar : cfg.en}</option>;
                })}
              </select>
            </div>
            <div>
              <label style={lbl}>{isAr ? 'القيمة الأساسية' : 'Baseline Value'}</label>
              <input type="number" value={form.baselineValue ?? ''} onChange={e => setForm(f => ({ ...f, baselineValue: Number(e.target.value) }))} style={inp} placeholder="0" min="0" />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'القيمة المستهدفة' : 'Target Value'}</label>
              <input type="number" value={form.targetValue ?? ''} onChange={e => setForm(f => ({ ...f, targetValue: Number(e.target.value) }))} style={inp} placeholder="0" min="0" />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'القيمة الفعلية' : 'Actual Value'}</label>
              <input type="number" value={form.actualValue ?? ''} onChange={e => setForm(f => ({ ...f, actualValue: Number(e.target.value) }))} style={inp} placeholder="0" min="0" />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'الوحدة' : 'Unit'}</label>
              <input value={form.unit ?? ''} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                placeholder={isAr ? 'مثال: ريال، %، ساعات' : 'e.g. SAR, %, hours'} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'المسؤول' : 'Owner'}</label>
              <input value={form.ownerName ?? ''} onChange={e => setForm(f => ({ ...f, ownerName: e.target.value }))}
                placeholder={isAr ? 'اسم المسؤول' : 'Owner name'} style={inp} />
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'ملاحظات' : 'Notes'}</label>
              <input value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder={isAr ? 'ملاحظات إضافية...' : 'Additional notes...'} style={inp} />
            </div>
          </div>
          {formError && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 8 }}>?? {formError}</p>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
            <button onClick={() => setShowForm(false)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button onClick={handleCreate} disabled={saving} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : '#059669', color: '#fff', border: 'none', borderRadius: 7, cursor: saving ? 'not-allowed' : 'pointer' }}>
              {saving ? '⏳' : (isAr ? '✓ حفظ' : '✓ Save')}
            </button>
          </div>
        </div>
      )}

      {/* Benefits list */}
      {benefits.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 0', background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>💎</div>
          <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>{isAr ? 'لا توجد منافع مرتبطة بهذا المشروع' : 'No benefits linked to this project'}</div>
          {canEdit && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{isAr ? 'اضغط «+ منفعة» لتسجيل أول منفعة' : 'Click "+ Benefit" to register the first benefit'}</div>}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {benefits.map(b => {
            const nameDisplay  = b.name || b.description?.ar || b.description?.en || '—';
            const baselineDisp = b.baselineValue ?? b.baseline ?? 0;
            const targetDisp   = b.targetValue   ?? b.target   ?? 0;
            const actualDisp   = b.actualValue   ?? b.actual   ?? 0;
            const pct          = targetDisp > 0 ? Math.min(100, Math.round((actualDisp / targetDisp) * 100)) : (b.achievementPercentage ?? 0);
            const stCfg  = BENEFIT_STATUS_CFG[b.status ?? 'planned'] ?? BENEFIT_STATUS_CFG.planned;
            const catCfg = BENEFIT_CATEGORY_CFG[b.category ?? b.type ?? 'other'] ?? BENEFIT_CATEGORY_CFG.other;

            return (
              <div key={b.id} style={{
                background: '#fff', border: '1px solid #e2e8f4', borderRadius: 10,
                padding: '14px 16px', borderInlineStart: `4px solid ${catCfg.color}`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span style={{ fontSize: 9, fontFamily: 'monospace', fontWeight: 700, color: '#94a3b8' }}>{b.ref}</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d' }}>{nameDisplay}</span>
                      <span style={{ fontSize: 10, fontWeight: 600, color: catCfg.color, background: `${catCfg.color}14`, padding: '1px 8px', borderRadius: 99 }}>
                        {isAr ? catCfg.ar : (b.category ?? b.type ?? 'other')}
                      </span>
                    </div>
                    {(b.owner || b.ownerName) && (
                      <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>
                        👤 {b.ownerName || b.owner}
                      </div>
                    )}
                    {/* Values grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 8, padding: '8px 0', borderTop: '1px solid #f1f5f9', borderBottom: '1px solid #f1f5f9' }}>
                      {[
                        [isAr ? 'الأساس' : 'Baseline', baselineDisp],
                        [isAr ? 'المستهدف' : 'Target', targetDisp],
                        [isAr ? 'الفعلي' : 'Actual', actualDisp],
                      ].map(([label, val]) => (
                        <div key={label as string} style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: 9, color: '#94a3b8', marginBottom: 2 }}>{label}</div>
                          <div style={{ fontSize: 15, fontWeight: 800, color: '#0f1f3d' }}>
                            {val}{b.unit ? ` ${b.unit}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* Progress bar */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                      <span style={{ color: '#94a3b8' }}>{isAr ? 'التقدم نحو المستهدف' : 'Progress to target'}</span>
                      <span style={{ fontWeight: 700, color: catCfg.color }}>{pct}%</span>
                    </div>
                    <div style={{ height: 5, background: '#e2e8f4', borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 3, background: catCfg.color, width: `${pct}%` }} />
                    </div>
                    {b.notes && (
                      <div style={{ marginTop: 6, fontSize: 11, color: '#64748b', fontStyle: 'italic' }}>?? {b.notes}</div>
                    )}
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 600, color: stCfg.color, background: stCfg.bg, padding: '3px 10px', borderRadius: 99, flexShrink: 0 }}>
                    {isAr ? stCfg.ar : stCfg.en}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// --- Project Evidence Tab (Sprint 2F) -----------------------------------------

const EVTYPE_CFG: Record<string, { ar: string; en: string; icon: string; color: string }> = {
  document:        { ar: 'مستند',          en: 'Document',        icon: '📄', color: '#2563eb' },
  link:            { ar: 'رابط',            en: 'Link',            icon: '🔗', color: '#7c3aed' },
  note:            { ar: 'ملاحظة',          en: 'Note',            icon: '📝', color: '#6b7280' },
  approval:        { ar: 'اعتماد',          en: 'Approval',        icon: '✅', color: '#059669' },
  meeting_minutes: { ar: 'محضر اجتماع',     en: 'Meeting Minutes', icon: '🗓️', color: '#d97706' },
  report:          { ar: 'تقرير',           en: 'Report',          icon: '📊', color: '#0f766e' },
  screenshot:      { ar: 'لقطة شاشة',       en: 'Screenshot',      icon: '🖼️', color: '#dc2626' },
  other:           { ar: 'أخرى',            en: 'Other',           icon: '📎', color: '#94a3b8' },
};

const EVSTATUS_CFG: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  draft:     { ar: 'مسودة',    en: 'Draft',     color: '#6b7280', bg: '#f3f4f6' },
  submitted: { ar: 'مُقدَّم',   en: 'Submitted', color: '#2563eb', bg: '#dbeafe' },
  accepted:  { ar: 'مقبول',  en: 'Accepted',  color: '#059669', bg: '#d1fae5' },
  rejected:  { ar: 'مرفوض',   en: 'Rejected',  color: '#dc2626', bg: '#fee2e2' },
  archived:  { ar: 'مؤرشف',   en: 'Archived',  color: '#94a3b8', bg: '#f1f5f9' },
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
    } catch { setFormError(isAr ? 'فشل الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };
  const inp: React.CSSProperties = { width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid #e2e8f4', borderRadius: 7, background: '#fff', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' };

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
      {isAr ? 'جارٍ التحميل...' : 'Loading...'}
    </div>
  );

  return (
    <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
            📁 {isAr ? `أدلة المشروع (${items.length})` : `Project Evidence (${items.length})`}
          </h3>
          <p style={{ margin: '3px 0 0', fontSize: 11, color: '#64748b' }}>
            {isAr
              ? 'الأدلة والمستندات والمراجع الداعمة لهذا المشروع'
              : 'Supporting evidence, documents, and references for this project'}
          </p>
        </div>
        {canEdit && (
          <button onClick={() => { setShowForm(s => !s); setFormError(''); }}
            style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, background: '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
            {isAr ? '+ دليل' : '+ Evidence'}
          </button>
        )}
      </div>

      {/* Create form */}
      {showForm && (
        <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 18 }}>
          <DraftNotice draft={draft} />
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 14 }}>
            📎 {isAr ? 'إضافة دليل جديد' : 'Add New Evidence'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'عنوان الدليل *' : 'Evidence Title *'}</label>
              <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder={isAr ? 'مثال: محضر اجتماع انطلاق المشروع' : 'e.g. Project kickoff meeting minutes'} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'نوع الدليل' : 'Evidence Type'}</label>
              <select value={form.evidenceType ?? 'document'} onChange={e => setForm(f => ({ ...f, evidenceType: e.target.value as EvidenceItem['evidenceType'] }))} style={inp}>
                {Object.entries(EVTYPE_CFG).map(([k, v]) => (
                  <option key={k} value={k}>{v.icon} {isAr ? v.ar : v.en}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={lbl}>{isAr ? 'الحالة' : 'Status'}</label>
              <select value={form.status ?? 'draft'} onChange={e => setForm(f => ({ ...f, status: e.target.value as EvidenceItem['status'] }))} style={inp}>
                {Object.entries(EVSTATUS_CFG).map(([k, v]) => (
                  <option key={k} value={k}>{isAr ? v.ar : v.en}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={lbl}>{isAr ? 'الرابط / URL' : 'Link / URL'}</label>
              <input value={form.url ?? ''} onChange={e => setForm(f => ({ ...f, url: e.target.value }))}
                placeholder="https://..." style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'الرمز المرجعي' : 'Reference Code'}</label>
              <input value={form.referenceCode ?? ''} onChange={e => setForm(f => ({ ...f, referenceCode: e.target.value }))}
                placeholder={isAr ? 'مثال: DOC-001' : 'e.g. DOC-001'} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'المسؤول' : 'Owner'}</label>
              <input value={form.ownerName ?? ''} onChange={e => setForm(f => ({ ...f, ownerName: e.target.value }))}
                placeholder={isAr ? 'اسم المسؤول' : 'Owner name'} style={inp} />
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'الوصف' : 'Description'}</label>
              <input value={form.description ?? ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder={isAr ? 'وصف مختصر للدليل...' : 'Brief description of the evidence...'} style={inp} />
            </div>
          </div>
          {formError && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 8 }}>?? {formError}</p>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
            <button onClick={() => setShowForm(false)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button onClick={handleCreate} disabled={saving}
              style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: saving ? 'not-allowed' : 'pointer' }}>
              {saving ? '⏳' : (isAr ? '✓ حفظ' : '✓ Save')}
            </button>
          </div>
        </div>
      )}

      {/* Empty */}
      {items.length === 0 && !showForm && (
        <div style={{ textAlign: 'center', padding: '48px 0', background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>📁</div>
          <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>
            {isAr ? 'لا توجد أدلة مرتبطة بهذا المشروع' : 'No evidence linked to this project'}
          </div>
          {canEdit && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
            {isAr ? 'اضغط «+ دليل» لإضافة أول عنصر' : 'Click "+ Evidence" to add the first item'}
          </div>}
        </div>
      )}

      {/* Evidence list */}
      {items.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map(ev => {
            const tc = EVTYPE_CFG[ev.evidenceType ?? 'other'] ?? EVTYPE_CFG.other;
            const sc = EVSTATUS_CFG[ev.status ?? 'draft'] ?? EVSTATUS_CFG.draft;
            return (
              <div key={ev.id} style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 10, padding: '12px 16px', display: 'flex', gap: 12, alignItems: 'flex-start', borderInlineStart: `4px solid ${tc.color}` }}>
                <span style={{ fontSize: 22, flexShrink: 0, marginTop: 1 }}>{tc.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 3 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d' }}>{ev.title}</span>
                    <span style={{ fontSize: 10, fontWeight: 600, color: tc.color, background: `${tc.color}14`, padding: '1px 7px', borderRadius: 99 }}>
                      {isAr ? tc.ar : (ev.evidenceType ?? 'other')}
                    </span>
                    <span style={{ fontSize: 10, fontWeight: 600, color: sc.color, background: sc.bg, padding: '1px 7px', borderRadius: 99 }}>
                      {isAr ? sc.ar : sc.en}
                    </span>
                  </div>
                  {ev.description && <div style={{ fontSize: 12, color: '#64748b', marginBottom: 3 }}>{ev.description}</div>}
                  <div style={{ display: 'flex', gap: 12, fontSize: 11, color: '#94a3b8', flexWrap: 'wrap' }}>
                    {ev.referenceCode && <span>?? {ev.referenceCode}</span>}
                    {ev.ownerName     && <span>?? {ev.ownerName}</span>}
                    {ev.url && (
                      <a href={ev.url} target="_blank" rel="noopener noreferrer"
                        style={{ color: '#2563eb', textDecoration: 'none', fontSize: 11 }}>
                        🔗 {isAr ? 'فتح الرابط' : 'Open Link'}
                      </a>
                    )}
                    {ev.createdAt && <span>?? {ev.createdAt.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---- Project RACI Tab (Sprint 2G) ----

const RACI_CFG_TAB: Record<RaciAssignment['raci'], { ar: string; en: string; color: string; bg: string; letter: string }> = {
  responsible: { ar: 'المنفِّذ',  en: 'Responsible', color: '#0f766e', bg: '#ccfbf1', letter: 'R' },
  accountable: { ar: 'المسؤول',  en: 'Accountable', color: '#7c3aed', bg: '#ede9fe', letter: 'A' },
  consulted:   { ar: 'المُستشار',   en: 'Consulted',   color: '#2563eb', bg: '#dbeafe', letter: 'C' },
  informed:    { ar: 'المُطَّلع',     en: 'Informed',    color: '#6b7280', bg: '#f3f4f6', letter: 'I' },
};

const BLANK_PROJECT_RACI: CreateRaciInput = {
  targetType: 'project', targetId: '',
  raci: 'responsible', activity: '', roleName: '', userName: '', notes: '',
};

function ProjectRaciTab({ isAr, dir, orgId, userId, projectId, canEdit }: {
  isAr: boolean; dir: string; orgId: string; userId: string; projectId: string; canEdit: boolean;
}) {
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
    } catch { setFormErr(isAr ? 'فشل الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };
  const inp: React.CSSProperties = { width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid #e2e8f4', borderRadius: 7, background: '#fff', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' };

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
      {isAr ? 'جارٍ التحميل...' : 'Loading...'}
    </div>
  );

  // RACI summary by type
  const raciCount = (r: RaciAssignment['raci']) => items.filter(i => i.raci === r).length;

  return (
    <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Header + summary */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'مصفوفة RACI للمشروع' : 'Project RACI Matrix'}
          </h3>
          <p style={{ margin: '3px 0 0', fontSize: 11, color: '#64748b' }}>
            {isAr ? 'توزيع أدوار المنفِّذ والمسؤول والمُستشار والمُطَّلع' : 'Responsible, Accountable, Consulted, Informed assignments'}
          </p>
        </div>
        {canEdit && (
          <button onClick={() => { setShowForm(s => !s); setFormErr(''); }}
            style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, background: '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
            {isAr ? '+ تكليف' : '+ Assignment'}
          </button>
        )}
      </div>

      {/* RACI counts */}
      {items.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {(Object.keys(RACI_CFG_TAB) as RaciAssignment['raci'][]).map(r => {
            const cfg = RACI_CFG_TAB[r];
            const count = raciCount(r);
            if (count === 0) return null;
            return (
              <div key={r} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 20, background: cfg.bg, border: `1px solid ${cfg.color}30` }}>
                <span style={{ width: 20, height: 20, borderRadius: '50%', background: cfg.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{cfg.letter}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: cfg.color }}>{isAr ? cfg.ar : r}</span>
                <span style={{ fontSize: 12, color: cfg.color }}>{count}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Create form */}
      {showForm && (
        <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 18 }}>
          <DraftNotice draft={draft} />
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 14 }}>
            {isAr ? 'إضافة تكليف RACI جديد' : 'Add New RACI Assignment'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'نوع RACI' : 'RACI Type'}</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(Object.keys(RACI_CFG_TAB) as RaciAssignment['raci'][]).map(r => {
                  const cfg = RACI_CFG_TAB[r];
                  const sel = form.raci === r;
                  return (
                    <button key={r} type="button" onClick={() => setForm(f => ({ ...f, raci: r }))}
                      style={{ padding: '5px 14px', fontSize: 12, borderRadius: 20, cursor: 'pointer', border: `1.5px solid ${sel ? cfg.color : '#e2e8f4'}`, background: sel ? cfg.bg : '#fff', color: sel ? cfg.color : '#64748b', fontWeight: sel ? 700 : 400, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 18, height: 18, borderRadius: '50%', background: sel ? cfg.color : '#e2e8f4', color: sel ? '#fff' : '#64748b', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800 }}>{cfg.letter}</span>
                      {isAr ? cfg.ar : r}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'النشاط' : 'Activity'}</label>
              <input value={form.activity ?? ''} onChange={e => setForm(f => ({ ...f, activity: e.target.value }))}
                placeholder={isAr ? 'مثال: مراجعة تقرير المشروع الشهري' : 'e.g. Review monthly project report'} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'اسم الدور' : 'Role Name'}</label>
              <input value={form.roleName ?? ''} onChange={e => setForm(f => ({ ...f, roleName: e.target.value }))}
                placeholder={isAr ? 'مثال: مدير المشروع' : 'e.g. Project Manager'} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'اسم الشخص' : 'Person Name'}</label>
              <input value={form.userName ?? ''} onChange={e => setForm(f => ({ ...f, userName: e.target.value }))}
                placeholder={isAr ? 'اختياري' : 'Optional'} style={inp} />
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'ملاحظات' : 'Notes'}</label>
              <input value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder={isAr ? 'ملاحظات إضافية...' : 'Additional notes...'} style={inp} />
            </div>
          </div>
          {formErr && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 8 }}>{formErr}</p>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
            <button onClick={() => setShowForm(false)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button onClick={handleCreate} disabled={saving}
              style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
              {saving ? '...' : (isAr ? 'حفظ' : 'Save')}
            </button>
          </div>
        </div>
      )}

      {/* Empty */}
      {items.length === 0 && !showForm && (
        <div style={{ textAlign: 'center', padding: '48px 0', background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12 }}>
          <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>
            {isAr ? 'لا توجد تكليفات RACI لهذا المشروع' : 'No RACI assignments for this project'}
          </div>
          {canEdit && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{isAr ? 'اضغط «+ تكليف» لإضافة أول تكليف' : 'Click "+ Assignment" to add the first entry'}</div>}
        </div>
      )}

      {/* Items list */}
      {items.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map(ra => {
            const cfg = RACI_CFG_TAB[ra.raci];
            return (
              <div key={ra.id} style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'flex-start', borderInlineStart: `4px solid ${cfg.color}` }}>
                <div style={{ width: 32, height: 32, borderRadius: '50%', background: cfg.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 14, color: cfg.color, flexShrink: 0 }}>
                  {cfg.letter}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    {ra.activity && <span style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d' }}>{ra.activity}</span>}
                    <span style={{ fontSize: 10, fontWeight: 600, color: cfg.color, background: cfg.bg, padding: '1px 8px', borderRadius: 99 }}>
                      {isAr ? cfg.ar : ra.raci}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 12, fontSize: 11, color: '#64748b', marginTop: 3, flexWrap: 'wrap' }}>
                    {ra.roleName && <span>{isAr ? 'الدور:' : 'Role:'} {ra.roleName}</span>}
                    {ra.userName && <span>{isAr ? 'الشخص:' : 'Person:'} {ra.userName}</span>}
                  </div>
                  {ra.notes && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{ra.notes}</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---- Sprint 2K: Project Readiness Card ------------------------------------

const PROJ_READINESS_CFG = {
  ready:           { color: '#059669', bg: '#d1fae5', label_ar: 'جاهز للحوكمة',    label_en: 'Governance Ready' },
  partially_ready: { color: '#d97706', bg: '#fef3c7', label_ar: 'جاهز جزئياً',     label_en: 'Partially Ready' },
  not_ready:       { color: '#dc2626', bg: '#fee2e2', label_ar: 'يحتاج اهتماماً',      label_en: 'Needs Attention' },
} as const;

function ProjectReadinessCard({ readiness, isAr }: {
  readiness: GovernanceReadinessResult;
  isAr: boolean;
}) {
  const cfg   = PROJ_READINESS_CFG[readiness.status];
  const fails = readiness.checks.filter(c => c.status === 'fail');
  const warns = readiness.checks.filter(c => c.status === 'warning');
  const pass  = readiness.checks.filter(c => c.status === 'pass');

  return (
    <div style={{
      background: 'var(--color-bg-card)',
      border: `1px solid ${cfg.color}40`,
      borderRadius: 12,
      padding: '14px 18px',
      borderTop: `3px solid ${cfg.color}`,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'جاهزية الحوكمة' : 'Governance Readiness'}
          </span>
          <span style={{
            fontSize: 11, fontWeight: 700, padding: '2px 10px', borderRadius: 20,
            background: cfg.bg, color: cfg.color,
          }}>
            {isAr ? cfg.label_ar : cfg.label_en}
          </span>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: cfg.color, lineHeight: 1 }}>
            {readiness.score}
          </div>
          <div style={{ fontSize: 9, color: '#94a3b8' }}>/100</div>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ height: 4, background: '#f0f4f8', borderRadius: 2, overflow: 'hidden', marginBottom: 10 }}>
        <div style={{
          height: '100%', borderRadius: 2, background: cfg.color,
          width: `${readiness.score}%`, transition: 'width 0.4s',
        }} />
      </div>

      {/* Check summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {readiness.checks.map(c => (
          <div key={c.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, fontSize: 11 }}>
            <span style={{
              flexShrink: 0, marginTop: 1,
              color: c.status === 'pass' ? '#059669' : c.status === 'warning' ? '#d97706' : '#dc2626',
            }}>
              {c.status === 'pass' ? 'V' : c.status === 'warning' ? '!' : 'X'}
            </span>
            <span style={{ color: c.status === 'pass' ? '#6b7280' : '#374151', lineHeight: 1.4 }}>
              {c.label}
            </span>
          </div>
        ))}
      </div>

      {/* Show first failing message */}
      {fails.length > 0 && (
        <div style={{
          marginTop: 8, padding: '5px 10px',
          background: '#fee2e2', borderRadius: 6,
          fontSize: 11, color: '#dc2626',
        }}>
          {fails[0].message}
          {fails.length > 1 && ` (+${fails.length - 1} ${isAr ? '????' : 'more'})`}
        </div>
      )}
      {fails.length === 0 && warns.length > 0 && (
        <div style={{
          marginTop: 8, fontSize: 11, color: '#d97706',
        }}>
          {pass.length}/{readiness.checks.length} {isAr ? 'فحوصات ناجحة' : 'checks passed'}
          {' · '}{warns.length} {isAr ? 'اقتراحات للتحسين' : `suggestion${warns.length !== 1 ? 's' : ''} to improve`}
        </div>
      )}
    </div>
  );
}

// ---- Sprint 2L: Project Standards Alignment Tab ----------------------------

const AL_STATUS_CFG: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  not_assessed:      { ar: 'لم يُقيَّم',      en: 'Not Assessed',      color: '#6b7280', bg: '#f3f4f6' },
  aligned:           { ar: 'متوافق',        en: 'Aligned',           color: '#059669', bg: '#d1fae5' },
  partially_aligned: { ar: 'متوافق جزئياً', en: 'Partially Aligned', color: '#d97706', bg: '#fef3c7' },
  not_aligned:       { ar: 'غير متوافق',   en: 'Not Aligned',       color: '#dc2626', bg: '#fee2e2' },
  not_applicable:    { ar: 'لا ينطبق',      en: 'Not Applicable',    color: '#94a3b8', bg: '#f1f5f9' },
};

function ProjectStandardsTab({ isAr, dir, orgId, projectId }: {
  isAr:      boolean;
  dir:       string;
  orgId:     string;
  projectId: string;
}) {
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

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
      {isAr ? 'جارٍ التحميل...' : 'Loading...'}
    </div>
  );

  return (
    <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <h3 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
          {isAr ? 'التوافق مع المعايير' : 'Standards Alignment'}
        </h3>
        <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
          {isAr
            ? 'يسجّل مدى ارتباط هذا المشروع بالمعايير المرجعية — تقييم ذاتي استرشادي فقط، وليس شهادة رسمية'
            : 'Records how this project relates to reference standards — advisory self-assessment only, not a formal certification'}
        </p>
      </div>

      {alignments.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 0', background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12 }}>
          <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>
            {isAr ? 'لا يوجد توافق مع معايير مسجّل لهذا المشروع' : 'No standards alignments recorded for this project'}
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
            {frameworks.length === 0
              ? (isAr ? 'أضف إطاراً من صفحة الحوكمة أولاً' : 'Add a framework in the Governance page first')
              : (isAr ? 'أضف التوافقات من صفحة الحوكمة' : 'Add alignments from the Governance page')}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {alignments.map(al => {
            const fw = frameworks.find(f => f.id === al.frameworkId);
            const sc = AL_STATUS_CFG[al.alignmentStatus ?? 'not_assessed'] ?? AL_STATUS_CFG.not_assessed;
            return (
              <div key={al.id} style={{
                background: '#fff', border: `1px solid ${sc.color}30`,
                borderRadius: 10, padding: '12px 16px',
                display: 'flex', gap: 12, alignItems: 'flex-start',
                borderInlineStart: `4px solid ${sc.color}`,
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 2 }}>
                    {fw && (
                      <span style={{ fontSize: 11, fontWeight: 700, background: '#0f1f3d', color: '#fff', padding: '1px 8px', borderRadius: 99 }}>
                        {fw.code}
                      </span>
                    )}
                    {al.controlId && (
                      <span style={{ fontSize: 11, color: '#64748b', background: '#f1f5f9', padding: '1px 7px', borderRadius: 99 }}>
                        {al.controlId}
                      </span>
                    )}
                    <span style={{ fontSize: 10, fontWeight: 700, color: sc.color, background: sc.bg, padding: '2px 8px', borderRadius: 99 }}>
                      {isAr ? sc.ar : sc.en}
                    </span>
                  </div>
                  {al.rationale && (
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{al.rationale}</div>
                  )}
                  {al.assessedBy && (
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                      {isAr ? 'قيّمه:' : 'Assessed by:'} {al.assessedBy}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---- Sprint 2M: Project Closure Tab ----------------------------------------

const CLOSURE_STATUS_CFG: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  not_started:       { ar: 'لم يبدأ',         en: 'Not Started',        color: '#6b7280', bg: '#f3f4f6' },
  in_progress:       { ar: 'قيد التنفيذ',     en: 'In Progress',        color: '#2563eb', bg: '#dbeafe' },
  ready_for_closure: { ar: 'جاهز للإغلاق',    en: 'Ready for Closure',  color: '#d97706', bg: '#fef3c7' },
  closed:            { ar: 'مغلق',             en: 'Closed',             color: '#059669', bg: '#d1fae5' },
  reopened:          { ar: 'أُعيد فتحه',   en: 'Reopened',           color: '#dc2626', bg: '#fee2e2' },
};

const CLOSURE_READINESS_CFG = {
  ready:           { color: '#059669', bg: '#d1fae5', ar: 'جاهز للإغلاق',    en: 'Ready for Closure' },
  partially_ready: { color: '#d97706', bg: '#fef3c7', ar: 'جاهز جزئياً',    en: 'Partially Ready' },
  not_ready:       { color: '#dc2626', bg: '#fee2e2', ar: 'يحتاج اهتماماً',        en: 'Needs Attention' },
} as const;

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
    } catch { setSaveErr(isAr ? 'فشل الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };
  const inp: React.CSSProperties = { width: '100%', padding: '7px 10px', fontSize: 13, border: '1px solid #e2e8f4', borderRadius: 7, background: '#fff', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' };

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
      {isAr ? 'جارٍ التحميل...' : 'Loading...'}
    </div>
  );

  return (
    <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Readiness Card */}
      {readiness && (() => {
        const cfg   = CLOSURE_READINESS_CFG[readiness.status];
        const fails = readiness.checks.filter(c => c.status === 'fail');
        const warns = readiness.checks.filter(c => c.status === 'warning');
        return (
          <div style={{ background: 'var(--color-bg-card)', border: `1px solid ${cfg.color}40`, borderRadius: 12, padding: '14px 18px', borderTop: `3px solid ${cfg.color}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-navy)' }}>
                  {isAr ? 'جاهزية الإغلاق' : 'Closure Readiness'}
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 10px', borderRadius: 20, background: cfg.bg, color: cfg.color }}>
                  {isAr ? cfg.ar : cfg.en}
                </span>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: cfg.color, lineHeight: 1 }}>{readiness.score}</div>
                <div style={{ fontSize: 9, color: '#94a3b8' }}>/100</div>
              </div>
            </div>
            <div style={{ height: 4, background: '#f0f4f8', borderRadius: 2, overflow: 'hidden', marginBottom: 10 }}>
              <div style={{ height: '100%', borderRadius: 2, background: cfg.color, width: `${readiness.score}%` }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
              {readiness.checks.map(c => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, fontSize: 11 }}>
                  <span style={{ color: c.status === 'pass' ? '#059669' : c.status === 'warning' ? '#d97706' : '#dc2626', flexShrink: 0 }}>
                    {c.status === 'pass' ? 'V' : c.status === 'warning' ? '!' : 'X'}
                  </span>
                  <span style={{ color: c.status === 'pass' ? '#6b7280' : '#374151', lineHeight: 1.4 }}>{c.label}</span>
                </div>
              ))}
            </div>
            {fails.length > 0 && (
              <div style={{ marginTop: 8, padding: '5px 10px', background: '#fee2e2', borderRadius: 6, fontSize: 11, color: '#dc2626' }}>
                {fails[0].message}{fails.length > 1 ? ` (+${fails.length - 1} ${isAr ? '????' : 'more'})` : ''}
              </div>
            )}
            {fails.length === 0 && warns.length > 0 && (
              <div style={{ marginTop: 6, fontSize: 11, color: '#d97706' }}>
                {readiness.checks.filter(c => c.status === 'pass').length}/{readiness.checks.length} {isAr ? 'فحوصات ناجحة' : 'checks passed'}
              </div>
            )}
          </div>
        );
      })()}

      {/* Current Record or Empty */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'سجل الإغلاق' : 'Closure Record'}
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: 11, color: '#64748b' }}>
            {isAr ? 'ملخص الإغلاق والدروس المستفادة — لا يغيّر حالة المشروع' : 'Closure summary and lessons learned — does not change project status'}
          </p>
        </div>
        {canEdit && (
          <button onClick={() => setShowForm(v => !v)}
            style={{ padding: '6px 14px', fontSize: 12, fontWeight: 700, background: '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
            {showForm ? (isAr ? 'إلغاء' : 'Cancel') : record ? (isAr ? 'تعديل' : 'Edit') : (isAr ? '+ إضافة إغلاق' : '+ Add Closure')}
          </button>
        )}
      </div>

      {/* Closure Form */}
      {showForm && (
        <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 18 }}>
          <DraftNotice draft={draft} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'حالة الإغلاق' : 'Closure Status'}</label>
              <select style={inp} value={form.closureStatus ?? 'not_started'}
                onChange={e => setForm(f => ({ ...f, closureStatus: e.target.value as ProjectClosureRecord['closureStatus'] }))}>
                {Object.entries(CLOSURE_STATUS_CFG).map(([v, s]) => (
                  <option key={v} value={v}>{isAr ? s.ar : s.en}</option>
                ))}
              </select>
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'ملخص الإغلاق *' : 'Closure Summary *'}</label>
              <textarea style={{ ...inp, height: 72, resize: 'vertical' }}
                value={form.closureSummary ?? ''}
                onChange={e => setForm(f => ({ ...f, closureSummary: e.target.value }))}
                placeholder={isAr ? 'ماذا حقق هذا المشروع إجمالاً؟' : 'What did this project achieve overall?'} />
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'النتيجة النهائية' : 'Final Outcome'}</label>
              <textarea style={{ ...inp, height: 60, resize: 'vertical' }}
                value={form.finalOutcome ?? ''}
                onChange={e => setForm(f => ({ ...f, finalOutcome: e.target.value }))}
                placeholder={isAr ? 'النتيجة الفعلية للمشروع' : 'Actual project outcome'} />
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'الدروس المستفادة' : 'Lessons Learned'}</label>
              <textarea style={{ ...inp, height: 60, resize: 'vertical' }}
                value={form.lessonsLearned ?? ''}
                onChange={e => setForm(f => ({ ...f, lessonsLearned: e.target.value }))}
                placeholder={isAr ? 'ماذا تعلّمنا من هذا المشروع؟' : 'What did we learn from this project?'} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'ملخص المنافع' : 'Benefits Summary'}</label>
              <textarea style={{ ...inp, height: 52, resize: 'vertical' }}
                value={form.benefitsSummary ?? ''}
                onChange={e => setForm(f => ({ ...f, benefitsSummary: e.target.value }))}
                placeholder={isAr ? 'ما المنافع التي تحققت؟' : 'Which benefits were realized?'} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'البنود المعلّقة' : 'Pending Items'}</label>
              <textarea style={{ ...inp, height: 52, resize: 'vertical' }}
                value={form.pendingItems ?? ''}
                onChange={e => setForm(f => ({ ...f, pendingItems: e.target.value }))}
                placeholder={isAr ? 'هل توجد بنود لم تُحل؟' : 'Any unresolved items?'} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'اعتمده' : 'Approved By'}</label>
              <input style={inp} value={form.approvedByName ?? ''}
                onChange={e => setForm(f => ({ ...f, approvedByName: e.target.value }))}
                placeholder={isAr ? 'اسم المعتمِد' : 'Approver name'} />
            </div>
          </div>
          {saveErr && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 8 }}>X {saveErr}</p>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
            <button onClick={() => setShowForm(false)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button onClick={handleSave} disabled={saving}
              style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
              {saving ? '...' : (isAr ? 'حفظ' : 'Save')}
            </button>
          </div>
        </div>
      )}

      {/* Existing Record Display */}
      {!showForm && record && (() => {
        const sc = CLOSURE_STATUS_CFG[record.closureStatus ?? 'not_started'] ?? CLOSURE_STATUS_CFG.not_started;
        return (
          <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 18 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, background: sc.bg, color: sc.color }}>
                {isAr ? sc.ar : sc.en}
              </span>
              {record.approvedByName && (
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  V {isAr ? 'اعتمده:' : 'Approved by:'} {record.approvedByName}
                </span>
              )}
            </div>
            {record.closureSummary && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#374151', marginBottom: 3 }}>{isAr ? 'ملخص الإغلاق' : 'Closure Summary'}</div>
                <p style={{ margin: 0, fontSize: 13, color: '#374151', lineHeight: 1.5 }}>{record.closureSummary}</p>
              </div>
            )}
            {record.finalOutcome && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#374151', marginBottom: 3 }}>{isAr ? 'النتيجة النهائية' : 'Final Outcome'}</div>
                <p style={{ margin: 0, fontSize: 12, color: '#374151', lineHeight: 1.5 }}>{record.finalOutcome}</p>
              </div>
            )}
            {record.lessonsLearned && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#374151', marginBottom: 3 }}>{isAr ? 'الدروس المستفادة' : 'Lessons Learned'}</div>
                <p style={{ margin: 0, fontSize: 12, color: '#374151', lineHeight: 1.5 }}>{record.lessonsLearned}</p>
              </div>
            )}
            {record.benefitsSummary && (
              <div style={{ padding: '8px 12px', background: '#f0fdf4', borderRadius: 7, fontSize: 12, color: '#374151' }}>
                <strong>{isAr ? 'المنافع: ' : 'Benefits: '}</strong>{record.benefitsSummary}
              </div>
            )}
            {record.pendingItems && (
              <div style={{ marginTop: 8, padding: '8px 12px', background: '#fef3c7', borderRadius: 7, fontSize: 12, color: '#92400e' }}>
                <strong>{isAr ? 'المعلّق: ' : 'Pending: '}</strong>{record.pendingItems}
              </div>
            )}
          </div>
        );
      })()}

      {!showForm && !record && (
        <div style={{ textAlign: 'center', padding: '40px 0', background: '#fff', border: '1px dashed #e2e8f4', borderRadius: 12 }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>X</div>
          <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>
            {isAr ? 'لا يوجد سجل إغلاق لهذا المشروع بعد' : 'No closure record for this project yet'}
          </div>
          {canEdit && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
            {isAr ? 'اضغط «+ إضافة إغلاق» لبدء إجراءات الإغلاق' : 'Click "+ Add Closure" to start the closure process'}
          </div>}
        </div>
      )}
    </div>
  );
}
