'use client';

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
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
import {
  collection, getDocs, query, where, orderBy,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import { CLIENT_ENGAGEMENT_CHECKLIST } from '@/lib/services/engagementService';
import OrganizationContextCard from '@/components/projects/OrganizationContextCard';
import ProjectClassificationBadge from '@/components/projects/ProjectClassificationBadge';
import type {
  Project, Client, ClientGoal, Stakeholder,
  RAGStatus, Risk, Decision, Deliverable, RiskStatus, RiskType,
} from '@/lib/types';

// â”€â”€â”€ Tab type â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

type Tab = 'overview' | 'charter' | 'deliverables' | 'tasks' | 'risks' | 'decisions' | 'reports';

// â”€â”€â”€ Constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const RAG_META: Record<RAGStatus, { bg: string; color: string; ar: string; en: string; dot: string }> = {
  green: { bg: '#dcfce7', color: '#15803d', ar: 'Ø¬ÙŠØ¯',             en: 'Good',     dot: 'ðŸŸ¢' },
  amber: { bg: '#fef3c7', color: '#92400e', ar: 'ÙŠØ­ØªØ§Ø¬ Ø§Ù†ØªØ¨Ø§Ù‡Ø§Ù‹', en: 'At Risk',  dot: 'ðŸŸ¡' },
  red:   { bg: '#fee2e2', color: '#dc2626', ar: 'Ø­Ø±Ø¬',             en: 'Critical', dot: 'ðŸ”´' },
};

const STATUS_META: Record<string, { ar: string; en: string; bg: string; color: string }> = {
  planned:   { ar: 'Ù…Ø®Ø·Ø·',        en: 'Planned',   bg: '#f1f5f9', color: '#475569' },
  active:    { ar: 'Ù†Ø´Ø·',          en: 'Active',    bg: '#dcfce7', color: '#15803d' },
  on_hold:   { ar: 'ÙÙŠ Ø§Ù„Ø§Ù†ØªØ¸Ø§Ø±', en: 'On Hold',   bg: '#fef3c7', color: '#92400e' },
  delayed:   { ar: 'Ù…ØªØ£Ø®Ø±',        en: 'Delayed',   bg: '#fee2e2', color: '#dc2626' },
  completed: { ar: 'Ù…ÙƒØªÙ…Ù„',        en: 'Completed', bg: '#dbeafe', color: '#1d4ed8' },
  cancelled: { ar: 'Ù…Ù„ØºÙ‰',         en: 'Cancelled', bg: '#f1f5f9', color: '#94a3b8' },
};

// â”€â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
  if (!d) return 'â€”';
  return d.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function daysRemaining(endDate: unknown): number | null {
  const d = toDate(endDate);
  if (!d) return null;
  const diff = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return diff;
}

// â”€â”€â”€ Page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

  // â”€â”€ Load â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  const loadAll = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError('');
    try {
      const p = await getProject(profile.orgId, projectId);
      if (!p) { setError(isAr ? 'Ø§Ù„Ù…Ø´Ø±ÙˆØ¹ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯' : 'Project not found'); return; }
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

  // â”€â”€ RAG update â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  function openRAGModal() {
    setNewRAG(project?.ragStatus ?? 'green');
    setRagComment(project?.ragReason ?? '');
    setRagError('');
    setShowRAGModal(true);
  }

  async function handleRAGUpdate() {
    if (newRAG === 'red' && !ragComment.trim()) {
      setRagError(isAr ? 'Ø³Ø¨Ø¨ Ø§Ù„Ø­Ø§Ù„Ø© Ø§Ù„Ø­Ù…Ø±Ø§Ø¡ Ù…Ø·Ù„ÙˆØ¨' : 'Reason is required when status is red');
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

  // â”€â”€ Progress update â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

  // â”€â”€ Guards â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  if (isLoading || loading) return <Spinner isAr={isAr} />;

  if (error) return (
    <div dir={dir} style={{ padding: 40, textAlign: 'center', color: '#dc2626' }}>
      <p>{error}</p>
      <button onClick={() => router.push('/projects')} style={{ marginTop: 16, ...btnSec }}>
        {isAr ? 'â† Ø§Ù„Ù…Ø´Ø§Ø±ÙŠØ¹' : 'â† Projects'}
      </button>
    </div>
  );

  if (!project) return null;

  // â”€â”€ Derived values â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    { id: 'overview',     ar: 'Ù†Ø¸Ø±Ø© Ø¹Ø§Ù…Ø©',    en: 'Overview' },
    { id: 'charter',      ar: 'Ø§Ù„Ù…ÙŠØ«Ø§Ù‚',       en: 'Charter',      comingSoon: true },
    { id: 'deliverables', ar: 'Ø§Ù„ØªØ³Ù„ÙŠÙ…Ø§Øª',     en: 'Deliverables' },
    { id: 'tasks',        ar: 'Ø§Ù„Ù…Ù‡Ø§Ù…',         en: 'Tasks',        comingSoon: true },
    { id: 'risks',        ar: 'Ø§Ù„Ù…Ø®Ø§Ø·Ø±',       en: 'Risks',        badge: openRisks },
    { id: 'decisions',    ar: 'Ø§Ù„Ù‚Ø±Ø§Ø±Ø§Øª',       en: 'Decisions',    badge: pendingDecs },
    { id: 'reports',      ar: 'Ø§Ù„ØªÙ‚Ø§Ø±ÙŠØ±',       en: 'Reports',      comingSoon: true },
  ];

  return (
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: 1100, margin: '0 auto' }}>

      {/* Breadcrumb */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 16, fontSize: 13, color: '#64748b' }}>
        <button onClick={() => router.push('/projects')} style={linkBtn}>
          {isAr ? 'Ø§Ù„Ù…Ø´Ø§Ø±ÙŠØ¹' : 'Projects'}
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

      {/* â”€ Header card â”€ */}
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
              {/* Classification Badge — Sprint 1E */}
              <ProjectClassificationBadge project={project} lang={isAr ? 'ar' : 'en'} />
            </div>

            {/* Client + description */}
            {client && (
              <div style={{ fontSize: 13, color: '#64748b', marginBottom: 4 }}>
                ðŸ¢{' '}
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
                {isAr ? 'Ø§Ø¶ØºØ· Ù„Ù„ØªØ­Ø¯ÙŠØ«' : 'Click to update'}
              </p>
            </div>

            {/* Progress */}
            <div style={{ minWidth: 110 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 8 }}>
                <span style={{ fontSize: 11, color: '#64748b' }}>{isAr ? 'Ø§Ù„ØªÙ‚Ø¯Ù…' : 'Progress'}</span>
                {editProgress ? (
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <input type="number" min={0} max={100} value={progressVal}
                      onChange={e => setProgressVal(Number(e.target.value))}
                      style={{ width: 50, padding: '2px 6px', fontSize: 12, border: '1px solid var(--color-border)', borderRadius: 4 }}
                    />
                    <button onClick={handleProgressSave} disabled={progSaving}
                      style={{ ...btnMini }}>{progSaving ? '...' : 'âœ“'}</button>
                    <button onClick={() => setEditProgress(false)} style={{ ...btnMiniG }}>âœ•</button>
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
                    ? (isAr ? 'ÙŠÙˆÙ… ØªØ£Ø®Ø±' : 'days overdue')
                    : (isAr ? 'ÙŠÙˆÙ… Ù…ØªØ¨Ù‚ÙŠ' : 'days left')}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* â”€ Tab nav â”€ */}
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
                {isAr ? 'Ù‚Ø±ÙŠØ¨Ø§Ù‹' : 'Soon'}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* â”€ Tab: Overview â”€ */}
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

      {/* â”€ Risks tab â”€ */}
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

      {/* â”€ Decisions tab â”€ */}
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

      {/* Coming soon tabs (charter, tasks, reports) */}
      {tab !== 'overview' && tab !== 'deliverables' && tab !== 'risks' && tab !== 'decisions' && (
        <ComingSoonPlaceholder tab={tab} isAr={isAr} />
      )}

      {/* â”€ RAG Modal â”€ */}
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
              {isAr ? 'ØªØ­Ø¯ÙŠØ« Ø­Ø§Ù„Ø© Ø§Ù„Ù…Ø´Ø±ÙˆØ¹ (RAG)' : 'Update Project RAG Status'}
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

            {/* Comment â€” required for red */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                {isAr ? 'Ø§Ù„ØªØ¹Ù„ÙŠÙ‚ / Ø§Ù„Ø³Ø¨Ø¨' : 'Comment / Reason'}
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
                placeholder={isAr ? 'Ø§Ø´Ø±Ø­ Ø³Ø¨Ø¨ ØªØºÙŠÙŠØ± Ø§Ù„Ø­Ø§Ù„Ø©...' : 'Describe why the status is changing...'}
              />
              {ragError && <p style={{ color: '#dc2626', fontSize: 12, margin: '4px 0 0' }}>{ragError}</p>}
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={handleRAGUpdate} disabled={ragSaving}
                style={{ ...btnPri, opacity: ragSaving ? 0.6 : 1 }}>
                {ragSaving ? '...' : (isAr ? 'ØªØ£ÙƒÙŠØ¯' : 'Confirm')}
              </button>
              <button onClick={() => { setShowRAGModal(false); setRagError(''); }} style={btnSec}>
                {isAr ? 'Ø¥Ù„ØºØ§Ø¡' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// â”€â”€â”€ Overview Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>

      {/* â”€â”€ Engagement Context (spans full width, shown only for client_engagement) â”€â”€ */}
      {project.projectContext === 'client_engagement' && (
        <EngagementContextCard project={project} isAr={isAr} />
      )}

      {/* â”€â”€ Col 1 â”€â”€ */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Linked Goals â€” always visible */}
        <OverviewCard icon="ðŸŽ¯" title={isAr ? 'Ø§Ù„Ø£Ù‡Ø¯Ø§Ù Ø§Ù„Ø§Ø³ØªØ±Ø§ØªÙŠØ¬ÙŠØ© Ø§Ù„Ù…Ø±ØªØ¨Ø·Ø©' : 'Linked Strategic Goals'}>
          {linkedGoals.length === 0 ? (
            <p style={{ color: '#94a3b8', fontSize: 12, margin: 0 }}>
              {isAr ? 'Ù„Ø§ ØªÙˆØ¬Ø¯ Ø£Ù‡Ø¯Ø§Ù Ù…Ø±ØªØ¨Ø·Ø©' : 'No linked goals'}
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
                    ðŸ“Š {getName(g.kpiName, isAr)}: {g.currentValue ?? 0}/{g.targetValue ?? 0} {g.unit}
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
            title={isAr ? 'Ø­Ø§Ù„Ø© RAG' : 'RAG Status'}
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
                {isAr ? 'ØªØ­Ø¯ÙŠØ«' : 'Update'}
              </button>
            </div>
            {project.ragReason ? (
              <p style={{ margin: 0, fontSize: 12, color: '#374151' }}>{project.ragReason}</p>
            ) : (
              <p style={{ margin: 0, fontSize: 11, color: '#94a3b8' }}>
                {isAr ? 'Ù„Ø§ ÙŠÙˆØ¬Ø¯ ØªØ¹Ù„ÙŠÙ‚ Ù…Ø±ØªØ¨Ø·' : 'No comment added'}
              </p>
            )}
          </OverviewCard>
        )}
      </div>

      {/* â”€â”€ Col 2 â”€â”€ */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Timeline */}
        <OverviewCard icon="ðŸ“…" title={isAr ? 'Ø§Ù„Ø¬Ø¯ÙˆÙ„ Ø§Ù„Ø²Ù…Ù†ÙŠ' : 'Timeline'}>
          <DetailRow label={isAr ? 'ØªØ§Ø±ÙŠØ® Ø§Ù„Ø¨Ø¯Ø¡' : 'Start Date'} value={formatDate(project.startDate, isAr)} />
          <DetailRow label={isAr ? 'ØªØ§Ø±ÙŠØ® Ø§Ù„Ø§Ù†ØªÙ‡Ø§Ø¡' : 'End Date'}   value={formatDate(project.endDate, isAr)} />
          {project.endDate && (() => {
            const days = Math.ceil((toDate(project.endDate)!.getTime() - Date.now()) / 86400000);
            return (
              <div style={{ marginTop: 8, padding: '6px 10px', borderRadius: 6,
                background: days < 0 ? '#fee2e2' : days < 30 ? '#fef3c7' : '#f8fafc',
                fontSize: 12, fontWeight: 600,
                color: days < 0 ? '#dc2626' : days < 30 ? '#d97706' : '#374151',
              }}>
                {days < 0
                  ? (isAr ? `Ù…ØªØ£Ø®Ø± ${Math.abs(days)} ÙŠÙˆÙ…` : `${Math.abs(days)} days overdue`)
                  : (isAr ? `${days} ÙŠÙˆÙ… Ù…ØªØ¨Ù‚ÙŠ` : `${days} days remaining`)}
              </div>
            );
          })()}
        </OverviewCard>

        {/* Sponsor */}
        <OverviewCard icon="â­" title={isAr ? 'Ø§Ù„Ø±Ø§Ø¹ÙŠ' : 'Sponsor'}>
          {sponsor ? (
            <>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-navy)' }}>{sponsor.name}</div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                {sponsor.role && <span>{sponsor.role} Â· </span>}
                <span>{sponsor.email}</span>
              </div>
            </>
          ) : (
            <p style={{ color: '#94a3b8', fontSize: 12, margin: 0 }}>
              {isAr ? 'Ù„Ù… ÙŠÙØ¹ÙŠÙŽÙ‘Ù† Ø±Ø§Ø¹Ù Ø¨Ø¹Ø¯' : 'No sponsor assigned yet'}
            </p>
          )}
        </OverviewCard>

        {/* Project Manager */}
        <OverviewCard icon="ðŸ‘¤" title={isAr ? 'Ù…Ø¯ÙŠØ± Ø§Ù„Ù…Ø´Ø±ÙˆØ¹' : 'Project Manager'}>
          {pm ? (
            <div style={{ fontSize: 13, color: 'var(--color-navy)', fontWeight: 500 }}>{pm}</div>
          ) : (
            <p style={{ color: '#94a3b8', fontSize: 12, margin: 0 }}>
              {isAr ? 'Ù„Ù… ÙŠÙØ¹ÙŠÙŽÙ‘Ù† Ù…Ø¯ÙŠØ± Ù…Ø´Ø±ÙˆØ¹ Ø¨Ø¹Ø¯' : 'No project manager assigned'}
            </p>
          )}
        </OverviewCard>
      </div>

      {/* â”€â”€ Col 3 â”€â”€ */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Count cards row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <CountCard label={isAr ? 'ØªØ³Ù„ÙŠÙ…Ø§Øª' : 'Deliverables'} value={deliverableCount} icon="ðŸ“¦" />
          <CountCard label={isAr ? 'Ù…Ø®Ø§Ø·Ø±' : 'Risks'} value={openRisks} alert={highRisks > 0} icon="âš ï¸" />
          <CountCard label={isAr ? 'Ù‚Ø±Ø§Ø±Ø§Øª' : 'Decisions'} value={pendingDecs} alert={overdueDecs > 0} icon="âš¡" />
        </div>

        {/* High risks preview */}
        {highRisks > 0 && (
          <OverviewCard icon="ðŸš¨" title={isAr ? 'Ù…Ø®Ø§Ø·Ø± Ø­Ø±Ø¬Ø©/Ø¹Ø§Ù„ÙŠØ©' : 'High/Critical Risks'} accent="#dc2626">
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
          <OverviewCard icon="âš¡" title={isAr ? 'Ù‚Ø±Ø§Ø±Ø§Øª Ù…Ø¹Ù„Ù‚Ø©' : 'Pending Decisions'} accent="#d97706">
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
                        {isAr ? 'Ù…ØªØ£Ø®Ø±' : 'OVERDUE'}
                      </span>
                    )}
                  </div>
                );
              })}
          </OverviewCard>
        )}

        {/* Budget if available */}
        {project.budget && (
          <OverviewCard icon="ðŸ’°" title={isAr ? 'Ø§Ù„Ù…ÙŠØ²Ø§Ù†ÙŠØ©' : 'Budget'}>
            <DetailRow label={isAr ? 'Ø§Ù„Ù…Ø®Ø·Ø·' : 'Planned'} value={`${project.budget.toFixed(1)} M SAR`} />
            {project.actualCost && (
              <DetailRow label={isAr ? 'Ø§Ù„ÙØ¹Ù„ÙŠ' : 'Actual'} value={`${project.actualCost.toFixed(1)} M SAR`} />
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
      </div>
    </div>
  );
}

// --- Engagement Context Card ---

function EngagementContextCard({ project, isAr }: { project: Project; isAr: boolean }) {
  if (project.projectContext !== 'client_engagement') return null;

  const ENGAGEMENT_META: Record<string, { ar: string; en: string }> = {
    implementation: { ar: 'ØªÙ†ÙÙŠØ° ÙˆØªØ·Ø¨ÙŠÙ‚', en: 'Implementation' },
    advisory:       { ar: 'Ø§Ø³ØªØ´Ø§Ø±ÙŠ',       en: 'Advisory' },
    internal:       { ar: 'Ø¯Ø§Ø®Ù„ÙŠ',         en: 'Internal' },
    operational:    { ar: 'ØªØ´ØºÙŠÙ„ÙŠ',        en: 'Operational' },
    strategic:      { ar: 'Ø§Ø³ØªØ±Ø§ØªÙŠØ¬ÙŠ',     en: 'Strategic' },
  };
  const DATA_META: Record<string, { ar: string; en: string; color: string }> = {
    not_started:       { ar: 'Ù„Ù… ÙŠØ¨Ø¯Ø£',            en: 'Not Started',        color: '#6b7280' },
    partial:           { ar: 'Ø¬Ø²Ø¦ÙŠ',               en: 'Partial',            color: '#d97706' },
    ready_for_import:  { ar: 'Ø¬Ø§Ù‡Ø² Ù„Ù„Ø§Ø³ØªÙŠØ±Ø§Ø¯',     en: 'Ready for Import',   color: '#2563eb' },
    imported:          { ar: 'ØªÙ… Ø§Ù„Ø§Ø³ØªÙŠØ±Ø§Ø¯',        en: 'Imported',           color: '#059669' },
    validated:         { ar: 'ØªÙ… Ø§Ù„ØªØ­Ù‚Ù‚',           en: 'Validated',          color: '#7c3aed' },
  };
  const PROD_META: Record<string, { ar: string; en: string; color: string }> = {
    local_only:              { ar: 'Ù…Ø­Ù„ÙŠ ÙÙ‚Ø·',              en: 'Local Only',              color: '#6b7280' },
    deployed_pending_review: { ar: 'Ù…Ù†Ø´ÙˆØ± â€” Ù‚ÙŠØ¯ Ø§Ù„Ù…Ø±Ø§Ø¬Ø¹Ø©',  en: 'Deployed â€” Pending Review', color: '#d97706' },
    deployed_verified:       { ar: 'Ù…Ù†Ø´ÙˆØ± â€” Ù…ÙˆØ«Ù‚',          en: 'Deployed â€” Verified',     color: '#2563eb' },
    production_ready:        { ar: 'Ø¬Ø§Ù‡Ø² Ù„Ù„Ø¥Ù†ØªØ§Ø¬',          en: 'Production Ready',        color: '#059669' },
  };
  const SRC_META: Record<string, { ar: string; en: string }> = {
    not_available:    { ar: 'ØºÙŠØ± Ù…ØªØ§Ø­',       en: 'Not Available' },
    uploaded:         { ar: 'ØªÙ… Ø§Ù„Ø±ÙØ¹',       en: 'Uploaded' },
    manually_entered: { ar: 'Ø¥Ø¯Ø®Ø§Ù„ ÙŠØ¯ÙˆÙŠ',     en: 'Manually Entered' },
    imported:         { ar: 'ØªÙ… Ø§Ù„Ø§Ø³ØªÙŠØ±Ø§Ø¯',   en: 'Imported' },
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
        âš¡ {isAr
          ? 'Ù‡Ø°Ø§ Ø§Ù„Ù…Ø´Ø±ÙˆØ¹ ÙŠÙ…Ø«Ù„ ØªÙ†ÙÙŠØ° ÙˆØªØ®ØµÙŠØµ Ø§Ù„Ù…Ù†ØµØ© Ù„Ù„Ø¬Ù‡Ø©ØŒ ÙˆÙ„ÙŠØ³ Ù…Ø´Ø§Ø±ÙŠØ¹ Ø§Ù„Ø¬Ù‡Ø© Ø§Ù„ØªØ´ØºÙŠÙ„ÙŠØ© Ø§Ù„ØªÙŠ Ø³ÙŠØªÙ… Ø§Ø³ØªÙŠØ±Ø§Ø¯Ù‡Ø§ Ù„Ø§Ø­Ù‚Ù‹Ø§.'
          : "This project represents platform implementation/customization for the client entity, not the client's operational portfolio projects, which will be imported later."}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {/* Context metadata */}
        <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '16px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 12 }}>
            ðŸŽ¯ {isAr ? 'Ø³ÙŠØ§Ù‚ Ù…Ø´Ø±ÙˆØ¹ Ø§Ù„ØªÙ†ÙÙŠØ°' : 'Engagement Context'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { label: isAr ? 'Ù†ÙˆØ¹ Ø§Ù„ØªÙ†ÙÙŠØ°'        : 'Engagement Type',    val: engType  ? (isAr ? engType.ar  : engType.en)  : 'â€”' },
              { label: isAr ? 'Ø¬Ø§Ù‡Ø²ÙŠØ© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª'    : 'Data Readiness',    val: dataSt   ? (isAr ? dataSt.ar   : dataSt.en)   : 'â€”', color: dataSt?.color },
              { label: isAr ? 'Ø­Ø§Ù„Ø© Ø§Ù„Ù†Ø´Ø±'          : 'Production Status', val: prodSt   ? (isAr ? prodSt.ar   : prodSt.en)   : 'â€”', color: prodSt?.color },
              { label: isAr ? 'Ù…ØµØ¯Ø± Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª'       : 'Source Data',       val: srcSt    ? (isAr ? srcSt.ar    : srcSt.en)    : 'â€”' },
              { label: isAr ? 'Ø§Ù„Ù…Ø±Ø­Ù„Ø©'             : 'Phase',             val: project.implementationPhase   ?? 'â€”' },
              { label: isAr ? 'Ø§Ù„Ø³Ø¨Ø±ÙŠÙ†Øª'            : 'Sprint',            val: project.implementationSprint  ?? 'â€”' },
              { label: isAr ? 'Ø§Ù„ÙƒÙŠØ§Ù† Ø§Ù„Ù…Ø±ØªØ¨Ø·'      : 'Linked Entity',     val: project.organizationEntityId  ? `ID: ${project.organizationEntityId.slice(0,8)}â€¦` : (isAr ? 'ÙŠÙ…ÙƒÙ† Ø§Ù„Ø±Ø¨Ø· Ù„Ø§Ø­Ù‚Ø§Ù‹' : 'Can be linked later') },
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
              ðŸ“‹ {isAr ? 'Ù‚Ø§Ø¦Ù…Ø© Ø§Ù„ØªÙ†ÙÙŠØ°' : 'Implementation Checklist'}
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
                      {item.status === 'done' ? 'âœ…' : item.status === 'in_progress' ? 'ðŸ”„' : 'â¬œ'}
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
  defined:             { ar: 'Ù…Ø­Ø¯Ø¯',            en: 'Defined',             bg: '#f1f5f9', color: '#475569' },
  in_progress:         { ar: 'Ù‚ÙŠØ¯ Ø§Ù„ØªÙ†ÙÙŠØ°',     en: 'In Progress',         bg: '#dbeafe', color: '#1d4ed8' },
  ready_for_review:    { ar: 'Ø¬Ø§Ù‡Ø² Ù„Ù„Ù…Ø±Ø§Ø¬Ø¹Ø©',  en: 'Ready for Review',    bg: '#fef3c7', color: '#d97706' },
  under_client_review: { ar: 'Ù…Ø±Ø§Ø¬Ø¹Ø© Ø§Ù„Ø¹Ù…ÙŠÙ„',   en: 'Client Review',       bg: '#ede9fe', color: '#7c3aed' },
  accepted:            { ar: 'Ù…Ù‚Ø¨ÙˆÙ„ âœ“',         en: 'Accepted âœ“',          bg: '#dcfce7', color: '#15803d' },
  rejected:            { ar: 'Ù…Ø±ÙÙˆØ¶',           en: 'Rejected',            bg: '#fee2e2', color: '#dc2626' },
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
            {isAr ? `Ø§Ù„ØªØ³Ù„ÙŠÙ…Ø§Øª (${deliverables.length})` : `Deliverables (${deliverables.length})`}
          </h3>
          {deliverables.length > 0 && (
            <p style={{ margin: '2px 0 0', fontSize: 11, color: '#64748b' }}>
              {accepted} {isAr ? 'Ù…Ù‚Ø¨ÙˆÙ„' : 'accepted'} Â· {pending} {isAr ? 'Ø¬Ø§Ø±Ù' : 'in progress'}
            </p>
          )}
        </div>
        <button
          onClick={() => router.push(`/deliverables?projectId=${projectId}`)}
          style={btnSec}>
          {isAr ? 'Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„ØªØ³Ù„ÙŠÙ…Ø§Øª' : 'Manage Deliverables'}
        </button>
      </div>

      {deliverables.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 20px' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>ðŸ“¦</div>
          <p style={{ color: '#64748b', fontSize: 14, marginBottom: 16 }}>
            {isAr ? 'Ù„Ø§ ØªÙˆØ¬Ø¯ ØªØ³Ù„ÙŠÙ…Ø§Øª Ù„Ù‡Ø°Ø§ Ø§Ù„Ù…Ø´Ø±ÙˆØ¹' : 'No deliverables for this project'}
          </p>
          <button onClick={() => router.push(`/deliverables?projectId=${projectId}`)} style={btnPri}>
            {isAr ? '+ Ø¥Ø¶Ø§ÙØ© ØªØ³Ù„ÙŠÙ…' : '+ Add Deliverable'}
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
                      {isOverdue && <span style={{ fontSize: 9, color: '#dc2626', fontWeight: 700 }}>{isAr ? 'Ù…ØªØ£Ø®Ø±' : 'OVERDUE'}</span>}
                    </div>

                    {/* Due date + criteria progress */}
                    <div style={{ display: 'flex', gap: 12, fontSize: 11, color: '#94a3b8' }}>
                      {d.dueDate && <span>ðŸ“… {new Date(d.dueDate).toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short' })}</span>}
                      {total > 0 && <span>âœ“ {checked}/{total} {isAr ? 'Ù…Ø¹ÙŠØ§Ø±' : 'criteria'}</span>}
                    </div>
                  </div>

                  {/* Accepted sign-off info */}
                  {d.status === 'accepted' && d.signOff && (
                    <div style={{ fontSize: 10, color: '#15803d', textAlign: 'end', flexShrink: 0 }}>
                      âœ“ {d.signOff.acceptedBy}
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

// â”€â”€â”€ Coming Soon Placeholder â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function ComingSoonPlaceholder({ tab, isAr }: { tab: Tab; isAr: boolean }) {
  const LABELS: Record<Tab, { ar: string; en: string; icon: string }> = {
    overview:     { ar: 'Ù†Ø¸Ø±Ø© Ø¹Ø§Ù…Ø©',  en: 'Overview',      icon: 'ðŸ“Š' },
    charter:      { ar: 'Ø§Ù„Ù…ÙŠØ«Ø§Ù‚',    en: 'Charter',        icon: 'ðŸ“‹' },
    deliverables: { ar: 'Ø§Ù„ØªØ³Ù„ÙŠÙ…Ø§Øª',  en: 'Deliverables',   icon: 'ðŸ“¦' },
    tasks:        { ar: 'Ø§Ù„Ù…Ù‡Ø§Ù…',      en: 'Tasks',          icon: 'âœ…' },
    risks:        { ar: 'Ø§Ù„Ù…Ø®Ø§Ø·Ø±',    en: 'Risks',           icon: 'âš ï¸' },
    decisions:    { ar: 'Ø§Ù„Ù‚Ø±Ø§Ø±Ø§Øª',   en: 'Decisions',       icon: 'âš¡' },
    reports:      { ar: 'Ø§Ù„ØªÙ‚Ø§Ø±ÙŠØ±',   en: 'Reports',         icon: 'ðŸ“ˆ' },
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
        {isAr ? 'Ù‚Ø§Ø¯Ù… ÙÙŠ Ø§Ù„Ø¥ØµØ¯Ø§Ø± Ø§Ù„ØªØ§Ù„ÙŠ' : 'Coming in next release'}
      </span>
    </div>
  );
}

// â”€â”€â”€ Small components â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
      <span style={{ color: '#94a3b8', fontSize: 14 }}>{isAr ? 'Ø¬Ø§Ø± Ø§Ù„ØªØ­Ù…ÙŠÙ„...' : 'Loading...'}</span>
    </div>
  );
}

// â”€â”€â”€ Styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

// â”€â”€â”€ Project Risks Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const RISK_TYPE_META: Record<RiskType, { ar: string; en: string }> = {
  strategic:     { ar: 'Ø§Ø³ØªØ±Ø§ØªÙŠØ¬ÙŠ',  en: 'Strategic' },
  operational:   { ar: 'ØªØ´ØºÙŠÙ„ÙŠ',     en: 'Operational' },
  financial:     { ar: 'Ù…Ø§Ù„ÙŠ',        en: 'Financial' },
  technical:     { ar: 'ØªÙ‚Ù†ÙŠ',        en: 'Technical' },
  legal:         { ar: 'Ù‚Ø§Ù†ÙˆÙ†ÙŠ',      en: 'Legal' },
  reputational:  { ar: 'Ø³Ù…Ø¹Ø©',        en: 'Reputational' },
};

const RISK_STATUS_META: Record<RiskStatus, { ar: string; en: string; color: string; bg: string }> = {
  open:      { ar: 'Ù…ÙØªÙˆØ­',    en: 'Open',      color: '#dc2626', bg: '#fee2e2' },
  mitigated: { ar: 'Ù…Ø®ÙÙŽÙ‘Ù',   en: 'Mitigated', color: '#d97706', bg: '#fef3c7' },
  accepted:  { ar: 'Ù…Ù‚Ø¨ÙˆÙ„',    en: 'Accepted',  color: '#6b7280', bg: '#f3f4f6' },
  closed:    { ar: 'Ù…ØºÙ„Ù‚',     en: 'Closed',    color: '#059669', bg: '#d1fae5' },
};

const LEVEL_META: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  critical: { ar: 'Ø­Ø±Ø¬',    en: 'Critical', color: '#7f1d1d', bg: '#fee2e2' },
  high:     { ar: 'Ø¹Ø§Ù„Ù',   en: 'High',     color: '#dc2626', bg: '#fee2e2' },
  medium:   { ar: 'Ù…ØªÙˆØ³Ø·',  en: 'Medium',   color: '#d97706', bg: '#fef3c7' },
  low:      { ar: 'Ù…Ù†Ø®ÙØ¶',  en: 'Low',      color: '#059669', bg: '#d1fae5' },
};

// 5Ã—5 cell color based on prob & impact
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
    if (!confirm(isAr ? 'Ø­Ø°Ù Ø§Ù„Ù…Ø®Ø§Ø·Ø±Ø©ØŸ' : 'Delete this risk?')) return;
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
          { label: isAr ? 'Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ø§Ù„Ù…Ø®Ø§Ø·Ø±'  : 'Total Risks',   value: risks.length, color: '#0f1f3d' },
          { label: isAr ? 'Ù…ÙØªÙˆØ­Ø©'           : 'Open',          value: open,          color: '#dc2626' },
          { label: isAr ? 'Ø¹Ø§Ù„ÙŠØ© / Ø­Ø±Ø¬Ø©'    : 'High / Critical',value: critical,     color: '#d97706' },
          { label: isAr ? 'Ù…ØªÙˆØ³Ø· Ø§Ù„Ø¯Ø±Ø¬Ø©'    : 'Avg Score',     value: avgScore,      color: '#6b7280' },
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
              {v === 'list' ? (isAr ? 'ðŸ“‹ Ù‚Ø§Ø¦Ù…Ø©' : 'ðŸ“‹ List') : (isAr ? 'ðŸ”¥ Ø®Ø§Ø±Ø·Ø© Ø§Ù„Ø­Ø±Ø§Ø±Ø©' : 'ðŸ”¥ Heat Map')}
            </button>
          ))}
        </div>
        {canEdit && (
          <button onClick={() => setShowForm(s => !s)} style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, background: '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
            {isAr ? '+ Ù…Ø®Ø§Ø·Ø±Ø©' : '+ Risk'}
          </button>
        )}
      </div>

      {/* Create Form */}
      {showForm && (
        <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 14 }}>
            {isAr ? 'âš ï¸ ØªØ³Ø¬ÙŠÙ„ Ù…Ø®Ø§Ø·Ø±Ø© Ø¬Ø¯ÙŠØ¯Ø©' : 'âš ï¸ Register New Risk'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'ÙˆØµÙ Ø§Ù„Ù…Ø®Ø§Ø·Ø±Ø© *' : 'Risk Description (AR) *'}</label>
              <textarea dir="rtl" rows={2} value={form.descriptionAr} onChange={e => setForm(f => ({ ...f, descriptionAr: e.target.value }))} placeholder={isAr ? 'ØµÙ Ø§Ù„Ù…Ø®Ø§Ø·Ø±Ø© Ø¨ÙˆØ¶ÙˆØ­...' : 'Describe the risk...'} style={{ ...inp, resize: 'vertical' }} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'Ø§Ù„Ù†ÙˆØ¹' : 'Type'}</label>
              <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as RiskType }))} style={inp}>
                {Object.entries(RISK_TYPE_META).map(([k, v]) => <option key={k} value={k}>{isAr ? v.ar : v.en}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>{isAr ? 'Ø§Ù„Ù…Ø³Ø¤ÙˆÙ„ *' : 'Owner *'}</label>
              <input value={form.owner} onChange={e => setForm(f => ({ ...f, owner: e.target.value }))} placeholder={isAr ? 'Ø§Ù„Ø§Ø³Ù…...' : 'Name...'} style={inp} />
            </div>
            {/* Probability Ã— Impact sliders */}
            <div>
              <label style={lbl}>{isAr ? `Ø§Ù„Ø§Ø­ØªÙ…Ø§Ù„ÙŠØ©: ${form.probability}/5` : `Probability: ${form.probability}/5`}</label>
              <input type="range" min={1} max={5} value={form.probability} onChange={e => setForm(f => ({ ...f, probability: +e.target.value }))} style={{ width: '100%' }} />
            </div>
            <div>
              <label style={lbl}>{isAr ? `Ø§Ù„Ø£Ø«Ø±: ${form.impact}/5` : `Impact: ${form.impact}/5`}</label>
              <input type="range" min={1} max={5} value={form.impact} onChange={e => setForm(f => ({ ...f, impact: +e.target.value }))} style={{ width: '100%' }} />
            </div>
            {/* Live score preview */}
            <div style={{ gridColumn: '1/-1', display: 'flex', alignItems: 'center', gap: 8 }}>
              {(() => {
                const level = calcRiskLevel(form.probability, form.impact);
                const lm = LEVEL_META[level];
                return (
                  <>
                    <span style={{ fontSize: 12, color: '#94a3b8' }}>{isAr ? 'Ø§Ù„Ø¯Ø±Ø¬Ø©:' : 'Score:'}</span>
                    <span style={{ fontSize: 18, fontWeight: 800, color: lm.color }}>{form.probability * form.impact}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: lm.color, background: lm.bg, padding: '2px 10px', borderRadius: 99 }}>
                      {isAr ? lm.ar : lm.en}
                    </span>
                  </>
                );
              })()}
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'Ø®Ø·Ø© Ø§Ù„ØªØ®ÙÙŠÙ' : 'Mitigation Plan'}</label>
              <textarea dir="rtl" rows={2} value={form.mitigationAr ?? ''} onChange={e => setForm(f => ({ ...f, mitigationAr: e.target.value }))} placeholder={isAr ? 'ÙƒÙŠÙ Ø³ØªØªØ¹Ø§Ù…Ù„ Ù…Ø¹ Ù‡Ø°Ù‡ Ø§Ù„Ù…Ø®Ø§Ø·Ø±Ø©ØŸ' : 'How will you mitigate this risk?'} style={{ ...inp, resize: 'vertical' }} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
            <button onClick={() => setShowForm(false)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
              {isAr ? 'Ø¥Ù„ØºØ§Ø¡' : 'Cancel'}
            </button>
            <button onClick={handleCreate} disabled={saving} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: saving ? 'not-allowed' : 'pointer' }}>
              {saving ? 'â³' : (isAr ? 'âœ… Ø­ÙØ¸' : 'âœ… Save')}
            </button>
          </div>
        </div>
      )}

      {/* Heat Map View */}
      {view === 'heatmap' && (
        <div style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12, padding: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 16 }}>
            {isAr ? 'ðŸ”¥ Ù…ØµÙÙˆÙØ© Ø§Ù„Ù…Ø®Ø§Ø·Ø± (Ø§Ù„Ø§Ø­ØªÙ…Ø§Ù„ÙŠØ© Ã— Ø§Ù„Ø£Ø«Ø±)' : 'ðŸ”¥ Risk Matrix (Probability Ã— Impact)'}
          </div>
          {/* 5Ã—5 Grid */}
          <div style={{ display: 'inline-block', position: 'relative' }}>
            {/* Y Label */}
            <div style={{ position: 'absolute', insetInlineStart: -28, top: '50%', transform: 'translateY(-50%) rotate(-90deg)', fontSize: 10, color: '#94a3b8', whiteSpace: 'nowrap' }}>
              {isAr ? 'Ø§Ù„Ø§Ø­ØªÙ…Ø§Ù„ÙŠØ© â†‘' : 'â†‘ Probability'}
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
                      {cellRisks.length === 0 && <span style={{ opacity: 0.3, fontSize: 9 }}>{prob}Ã—{imp}</span>}
                    </div>
                  );
                })
              )}
            </div>
            {/* X Label */}
            <div style={{ textAlign: 'center', fontSize: 10, color: '#94a3b8', marginTop: 6 }}>
              {isAr ? 'Ø§Ù„Ø£Ø«Ø± â†' : 'Impact â†’'}
            </div>
          </div>
          {/* Legend */}
          <div style={{ display: 'flex', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
            {[['#4ade80', isAr ? 'Ù…Ù†Ø®ÙØ¶ (1-3)' : 'Low (1-3)'], ['#fbbf24', isAr ? 'Ù…ØªÙˆØ³Ø· (4-7)' : 'Medium (4-7)'], ['#f97316', isAr ? 'Ø¹Ø§Ù„Ù (8-14)' : 'High (8-14)'], ['#ef4444', isAr ? 'Ø­Ø±Ø¬ (15-25)' : 'Critical (15-25)']].map(([color, label]) => (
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
            <div style={{ fontSize: 36, marginBottom: 8 }}>âš ï¸</div>
            <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>{isAr ? 'Ù„Ø§ ØªÙˆØ¬Ø¯ Ù…Ø®Ø§Ø·Ø± Ù…Ø³Ø¬Ù„Ø©' : 'No risks registered'}</div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{canEdit ? (isAr ? 'Ø§Ø¶ØºØ· "+ Ù…Ø®Ø§Ø·Ø±Ø©" Ù„Ø¥Ø¶Ø§ÙØ© Ø£ÙˆÙ„ Ù…Ø®Ø§Ø·Ø±Ø©' : 'Click "+ Risk" to add the first risk') : ''}</div>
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
                      <span>ðŸ‘¤ {r.owner}</span>
                      <span>{isAr ? `Ø§Ø­ØªÙ…Ø§Ù„ÙŠØ©: ${r.probability}/5` : `P: ${r.probability}/5`}</span>
                      <span>{isAr ? `Ø£Ø«Ø±: ${r.impact}/5` : `I: ${r.impact}/5`}</span>
                    </div>
                    {r.mitigation && (typeof r.mitigation === 'object' ? r.mitigation.ar : r.mitigation) && (
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, fontStyle: 'italic' }}>
                        ðŸ’¡ {typeof r.mitigation === 'object' ? (isAr ? r.mitigation.ar : r.mitigation.en) : r.mitigation}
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
                        {isBusy ? 'â³' : (isAr ? 'Ø­Ø°Ù' : 'Delete')}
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

// â”€â”€â”€ Project Decisions Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const DEC_STATUS: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  pending:   { ar: 'Ø§Ù†ØªØ¸Ø§Ø±',  en: 'Pending',   color: '#d97706', bg: '#fef3c7' },
  decided:   { ar: 'ØªÙ…',      en: 'Decided',   color: '#059669', bg: '#d1fae5' },
  deferred:  { ar: 'Ù…Ø¤Ø¬Ù„',   en: 'Deferred',  color: '#6b7280', bg: '#f3f4f6' },
  cancelled: { ar: 'Ù…Ù„ØºÙ‰',   en: 'Cancelled', color: '#dc2626', bg: '#fee2e2' },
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
  const [saving,    setSaving]    = React.useState(false);
  const [showClose, setShowClose] = React.useState<string | null>(null);
  const [closeForm, setCloseForm] = React.useState({ decision: '', rationale: '', decidedBy: '' });

  const pending  = decisions.filter(d => d.status === 'pending').length;
  const overdue_ = decisions.filter(d => isOverdue(d)).length;
  const decided  = decisions.filter(d => d.status === 'decided').length;

  function fmtDate(d: Date | unknown): string {
    if (!d) return 'â€”';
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
    if (!confirm(isAr ? 'Ø¥Ù„ØºØ§Ø¡ Ø§Ù„Ù‚Ø±Ø§Ø±ØŸ' : 'Cancel this decision?')) return;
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
          { label: isAr ? 'Ø¥Ø¬Ù…Ø§Ù„ÙŠ' : 'Total',    value: decisions.length, color: '#0f1f3d' },
          { label: isAr ? 'Ø§Ù†ØªØ¸Ø§Ø±' : 'Pending',   value: pending,          color: '#d97706' },
          { label: isAr ? 'Ù…ØªØ£Ø®Ø±Ø©' : 'Overdue',  value: overdue_,         color: '#dc2626' },
          { label: isAr ? 'ØªÙ… Ø§Ù„Ù‚Ø±Ø§Ø±' : 'Decided',value: decided,          color: '#059669' },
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
            {isAr ? '+ Ù‚Ø±Ø§Ø±' : '+ Decision'}
          </button>
        )}
      </div>

      {/* Create Form */}
      {showForm && (
        <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 14 }}>
            {isAr ? 'âš¡ Ù‚Ø±Ø§Ø± Ø¬Ø¯ÙŠØ¯' : 'âš¡ New Decision'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={lbl}>{isAr ? 'Ø§Ù„Ø¹Ù†ÙˆØ§Ù† *' : 'Title (AR) *'}</label>
              <input dir="rtl" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder={isAr ? 'Ø¹Ù†ÙˆØ§Ù† ÙˆØ§Ø¶Ø­...' : 'Clear title...'} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'Ø§Ù„Ø¹Ù†ÙˆØ§Ù† (EN)' : 'Title (EN)'}</label>
              <input dir="ltr" value={form.titleEn ?? ''} onChange={e => setForm(f => ({ ...f, titleEn: e.target.value }))} placeholder="Decision title..." style={inp} />
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={lbl}>{isAr ? 'Ø§Ù„Ø³ÙŠØ§Ù‚ *' : 'Context *'}</label>
              <textarea rows={2} value={form.context} onChange={e => setForm(f => ({ ...f, context: e.target.value }))} placeholder={isAr ? 'Ù„Ù…Ø§Ø°Ø§ ÙŠØ­ØªØ§Ø¬ Ù‡Ø°Ø§ Ù‚Ø±Ø§Ø±Ø§Ù‹ØŸ' : 'Why is this decision needed?'} style={{ ...inp, resize: 'vertical' }} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'Ø§Ù„Ù…Ø¹ØªÙ…ÙØ¯' : 'Approver'}</label>
              <input value={form.approver} onChange={e => setForm(f => ({ ...f, approver: e.target.value }))} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'Ù…Ø·Ù„ÙˆØ¨ Ø¨ØªØ§Ø±ÙŠØ®' : 'Required By'}</label>
              <input type="date" value={form.requiredByDateStr} onChange={e => setForm(f => ({ ...f, requiredByDateStr: e.target.value }))} style={inp} />
            </div>
            <div>
              <label style={lbl}>{isAr ? 'Ø§Ù„Ø£Ø«Ø±' : 'Impact'}</label>
              <select value={form.impact} onChange={e => setForm(f => ({ ...f, impact: e.target.value }))} style={inp}>
                <option value="low">{isAr ? 'Ù…Ù†Ø®ÙØ¶' : 'Low'}</option>
                <option value="medium">{isAr ? 'Ù…ØªÙˆØ³Ø·' : 'Medium'}</option>
                <option value="high">{isAr ? 'Ø¹Ø§Ù„Ù' : 'High'}</option>
                <option value="critical">{isAr ? 'Ø­Ø±Ø¬' : 'Critical'}</option>
              </select>
            </div>
            <div>
              <label style={lbl}>{isAr ? 'Ø§Ù„ØªÙˆØµÙŠØ©' : 'Recommendation'}</label>
              <input value={form.recommendation ?? ''} onChange={e => setForm(f => ({ ...f, recommendation: e.target.value }))} style={inp} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
            <button onClick={() => setShowForm(false)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
              {isAr ? 'Ø¥Ù„ØºØ§Ø¡' : 'Cancel'}
            </button>
            <button onClick={handleCreate} disabled={saving || !form.title.trim()} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : '#0f1f3d', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
              {saving ? 'â³' : (isAr ? 'âœ… Ø­ÙØ¸' : 'âœ… Save')}
            </button>
          </div>
        </div>
      )}

      {/* Decision list */}
      {decisions.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 0', background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>âš¡</div>
          <div style={{ fontSize: 14, color: '#0f1f3d', fontWeight: 600 }}>{isAr ? 'Ù„Ø§ ØªÙˆØ¬Ø¯ Ù‚Ø±Ø§Ø±Ø§Øª Ù…Ø±ØªØ¨Ø·Ø© Ø¨Ù‡Ø°Ø§ Ø§Ù„Ù…Ø´Ø±ÙˆØ¹' : 'No decisions linked to this project'}</div>
          {canEdit && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{isAr ? 'Ø§Ø¶ØºØ· "+ Ù‚Ø±Ø§Ø±" Ù„Ø¥Ø¶Ø§ÙØ© Ù‚Ø±Ø§Ø±' : 'Click "+ Decision" to add one'}</div>}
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
                    {over && <span style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: 99 }}>â° {isAr ? 'Ù…ØªØ£Ø®Ø±' : 'Overdue'}</span>}
                    <span style={{ fontSize: 11, fontWeight: 600, color: sm.color, background: sm.bg, padding: '2px 8px', borderRadius: 99 }}>{isAr ? sm.ar : sm.en}</span>
                  </div>
                  {/* Title + meta */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d' }}>{d.title}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {d.approver && <span>ðŸ‘¤ {d.approver}</span>}
                      {d.requiredByDate && <span style={{ color: over ? '#dc2626' : '#94a3b8' }}>ðŸ“… {fmtDate(d.requiredByDate)}</span>}
                      {d.context && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>{d.context}</span>}
                    </div>
                    {d.status === 'decided' && d.decision && (
                      <div style={{ marginTop: 6, background: '#d1fae5', borderRadius: 6, padding: '4px 10px', fontSize: 12, color: '#065f46', fontWeight: 600 }}>
                        âœ… {d.decision}
                      </div>
                    )}
                  </div>
                  {/* Actions */}
                  {canEdit && d.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      <button onClick={() => { setShowClose(d.id); setCloseForm({ decision: '', rationale: '', decidedBy: '' }); }}
                        style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, background: '#d1fae5', color: '#059669', border: '1px solid #059669', borderRadius: 6, cursor: 'pointer' }}>
                        {isAr ? 'âœ… Ù‚Ø±Ø§Ø±' : 'âœ… Decide'}
                      </button>
                      <button onClick={() => handleDefer(d.id)}
                        style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, background: '#f3f4f6', color: '#6b7280', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer' }}>
                        {isAr ? 'â¸' : 'â¸'}
                      </button>
                      <button onClick={() => handleCancel(d.id)}
                        style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, cursor: 'pointer' }}>
                        {isAr ? 'âœ•' : 'âœ•'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Close form inline */}
                {showClose === d.id && (
                  <div style={{ padding: '12px 16px', background: '#f0fdf4', borderTop: '1px solid #86efac' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                      <div>
                        <label style={lbl}>{isAr ? 'Ø§Ù„Ù‚Ø±Ø§Ø± Ø§Ù„Ù…ØªØ®Ø° *' : 'Decision *'}</label>
                        <input value={closeForm.decision} onChange={e => setCloseForm(f => ({ ...f, decision: e.target.value }))} style={inp} />
                      </div>
                      <div>
                        <label style={lbl}>{isAr ? 'Ø§Ù„Ù…ÙÙ‚Ø±ÙÙ‘Ø±' : 'Decided By'}</label>
                        <input value={closeForm.decidedBy} onChange={e => setCloseForm(f => ({ ...f, decidedBy: e.target.value }))} style={inp} />
                      </div>
                      <div style={{ gridColumn: '1/-1' }}>
                        <label style={lbl}>{isAr ? 'Ø§Ù„Ù…Ø¨Ø±Ø±' : 'Rationale'}</label>
                        <input value={closeForm.rationale} onChange={e => setCloseForm(f => ({ ...f, rationale: e.target.value }))} style={inp} />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button onClick={() => setShowClose(null)} style={{ padding: '6px 14px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 6, cursor: 'pointer', color: '#4a5673' }}>
                        {isAr ? 'Ø¥Ù„ØºØ§Ø¡' : 'Cancel'}
                      </button>
                      <button onClick={() => handleClose(d.id)} disabled={saving || !closeForm.decision.trim()} style={{ padding: '6px 16px', fontSize: 12, fontWeight: 700, background: '#059669', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
                        {saving ? 'â³' : (isAr ? 'âœ… ØªØ£ÙƒÙŠØ¯' : 'âœ… Confirm')}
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





