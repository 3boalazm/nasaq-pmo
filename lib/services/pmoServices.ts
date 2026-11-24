/**
 * PMO Platform — Domain Data Services (Layer 2)
 *
 * Architecture:
 * - Uses COLLECTIONS path helpers from types: COLLECTIONS.projects(orgId)
 * - All reads filter isDeleted == false
 * - fetchDashboardMetrics() aggregates across 4 collections and returns flat DashboardMetrics
 *
 * Field name canonical reference (matches lib/types/index.ts):
 *   Project:  completionPercentage, actualCost, strategicScore.overall
 *   Benefit:  target (not targetValue), achievementPercentage (not achievementPct)
 *   Risk:     score = probability × impact (stored), riskLevel (stored)
 */

import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  getDoc,
  doc,
  limit,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  Project,
  Initiative,
  StrategicObjective,
  Risk,
  Benefit,
  GovernanceGate,
  Decision,
  LessonLearned,
  Resource,
  DashboardMetrics,
  AuditLog,
  ProjectStatus,
  BCGCategory,
  // Extended dashboard
  Deliverable,
  Client,
  ProjectRequest,
  LocalizedText,
  ReportStatus,
  ExtendedDashboardData,
  RAGDistribution,
  DeliverablePipeline,
  ClientHealthDist,
  AtRiskProject,
  RecentReportSummary,
} from '@/lib/types';

// ─── Dashboard Aggregation ────────────────────────────────────────────────────

export async function fetchDashboardMetrics(orgId: string): Promise<DashboardMetrics> {
  const [projectsSnap, risksSnap, benefitsSnap, gatesSnap] = await Promise.all([
    getDocs(query(collection(db, COLLECTIONS.projects(orgId)), where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.risks(orgId)), where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.benefits(orgId)), where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.governanceGates(orgId)), where('isDeleted', '==', false))),
  ]);

  const projects = projectsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Project));
  const risks    = risksSnap.docs.map(d => ({ id: d.id, ...d.data() } as Risk));
  const benefits = benefitsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Benefit));
  const gates    = gatesSnap.docs.map(d => ({ id: d.id, ...d.data() } as GovernanceGate));

  // Portfolio aggregation
  const totalBudgetSAR     = projects.reduce((s, p) => s + (p.budget ?? 0), 0);
  const totalActualCostSAR = projects.reduce((s, p) => s + (p.actualCost ?? 0), 0);

  const avgStrategicScore = projects.length
    ? projects.reduce((s, p) => s + (p.strategicScore?.overall ?? 0), 0) / projects.length
    : 0;

  const avgCompletionPercentage = projects.length
    ? projects.reduce((s, p) => s + (p.completionPercentage ?? 0), 0) / projects.length
    : 0;

  const projectsByStatus = projects.reduce<Partial<Record<ProjectStatus, number>>>((acc, p) => {
    acc[p.status] = (acc[p.status] ?? 0) + 1;
    return acc;
  }, {});

  const bcgDistribution = projects.reduce<Partial<Record<BCGCategory, number>>>((acc, p) => {
    if (p.bcgCategory) {
      acc[p.bcgCategory] = (acc[p.bcgCategory] ?? 0) + 1;
    }
    return acc;
  }, {});

  // Risk aggregation
  const openRisks     = risks.filter(r => r.status === 'open').length;
  const criticalRisks = risks.filter(r => r.riskLevel === 'critical').length;
  const highRisks     = risks.filter(r => r.riskLevel === 'high').length;

  // Benefits aggregation — uses `achievementPercentage` (canonical)
  const avgBenefitAchievementPercentage = benefits.length
    ? benefits.reduce((s, b) => s + (b.achievementPercentage ?? 0), 0) / benefits.length
    : 0;

  // Governance aggregation
  const pendingGates  = gates.filter(g => g.decision === 'pending').length;
  const approvedGates = gates.filter(g => g.decision === 'approved').length;

  return {
    orgId,
    generatedAt: new Date(),
    // Portfolio
    totalProjects:            projects.length,
    activeProjects:           projectsByStatus['active'] ?? 0,
    completedProjects:        projectsByStatus['completed'] ?? 0,
    delayedProjects:          projectsByStatus['delayed'] ?? 0,
    onHoldProjects:           projectsByStatus['on_hold'] ?? 0,
    plannedProjects:          projectsByStatus['planned'] ?? 0,
    totalBudgetSAR,
    totalActualCostSAR,
    avgStrategicScore:        Math.round(avgStrategicScore * 10) / 10,
    avgCompletionPercentage:  Math.round(avgCompletionPercentage),
    portfolioHealthScore:     _calcPortfolioHealth(projects, risks, benefits),
    projectsByStatus,
    bcgDistribution,
    // Risks
    totalRisks: risks.length,
    openRisks,
    criticalRisks,
    highRisks,
    // Benefits
    totalBenefits: benefits.length,
    avgBenefitAchievementPercentage: Math.round(avgBenefitAchievementPercentage),
    // Governance
    totalGates:  gates.length,
    pendingGates,
    approvedGates,
  };
}

function _calcPortfolioHealth(
  projects: Project[],
  risks: Risk[],
  benefits: Benefit[]
): number {
  if (!projects.length) return 0;

  const completionScore = projects.reduce((s, p) => s + (p.completionPercentage ?? 0), 0)
    / projects.length;

  const riskRatio = risks.length
    ? risks.filter(r => r.riskLevel === 'critical' || r.riskLevel === 'high').length / risks.length
    : 0;
  const riskScore = Math.max(0, 100 - riskRatio * 100);

  const benefitScore = benefits.length
    ? benefits.reduce((s, b) => s + (b.achievementPercentage ?? 0), 0) / benefits.length
    : 70; // assume neutral if no benefits defined

  return Math.round(completionScore * 0.4 + riskScore * 0.35 + benefitScore * 0.25);
}

// ─── Strategic Objectives ─────────────────────────────────────────────────────

export async function fetchObjectives(orgId: string): Promise<StrategicObjective[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.objectives(orgId)),
      where('isDeleted', '==', false),
      orderBy('weight', 'desc')
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as StrategicObjective));
}

// ─── Initiatives ──────────────────────────────────────────────────────────────

export async function fetchInitiatives(orgId: string): Promise<Initiative[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.initiatives(orgId)),
      where('isDeleted', '==', false)
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Initiative));
}

// ─── Projects ─────────────────────────────────────────────────────────────────

export async function fetchProjects(orgId: string): Promise<Project[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.projects(orgId)),
      where('isDeleted', '==', false),
      orderBy('updatedAt', 'desc')
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Project));
}

export async function fetchProjectById(orgId: string, projectId: string): Promise<Project | null> {
  const snap = await getDoc(doc(db, COLLECTIONS.projects(orgId), projectId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Project) : null;
}

// ─── Risks ────────────────────────────────────────────────────────────────────

export async function fetchRisks(orgId: string): Promise<Risk[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.risks(orgId)),
      where('isDeleted', '==', false)
    )
  );
  const risks = snap.docs.map(d => ({ id: d.id, ...d.data() } as Risk));
  // Sort by score descending (highest risk first)
  return risks.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}

export async function fetchRisksByProject(orgId: string, projectId: string): Promise<Risk[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.risks(orgId)),
      where('projectId', '==', projectId),
      where('isDeleted', '==', false)
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Risk));
}

// ─── Benefits ─────────────────────────────────────────────────────────────────

export async function fetchBenefits(orgId: string): Promise<Benefit[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.benefits(orgId)),
      where('isDeleted', '==', false)
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Benefit));
}

// ─── Governance Gates ─────────────────────────────────────────────────────────

export async function fetchGates(orgId: string): Promise<GovernanceGate[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.governanceGates(orgId)),
      where('isDeleted', '==', false)
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as GovernanceGate));
}

export async function fetchGatesByProject(orgId: string, projectId: string): Promise<GovernanceGate[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.governanceGates(orgId)),
      where('projectId', '==', projectId),
      where('isDeleted', '==', false)
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as GovernanceGate));
}

// ─── Decisions ────────────────────────────────────────────────────────────────

export async function fetchDecisions(orgId: string): Promise<Decision[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.decisions(orgId)),
      where('isDeleted', '==', false),
      orderBy('date', 'desc')
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Decision));
}

// ─── Lessons Learned ──────────────────────────────────────────────────────────

export async function fetchLessons(orgId: string): Promise<LessonLearned[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.lessonsLearned(orgId)),
      where('isDeleted', '==', false)
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as LessonLearned));
}

// ─── Resources ────────────────────────────────────────────────────────────────

export async function fetchResources(orgId: string): Promise<Resource[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.resources(orgId)),
      where('isDeleted', '==', false)
    )
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Resource));
}

// ─── Audit Logs ───────────────────────────────────────────────────────────────

export async function fetchRecentAuditLogs(orgId: string, limitCount = 20): Promise<AuditLog[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.auditLogs(orgId)),
      orderBy('timestamp', 'desc')
    )
  );
  return snap.docs.slice(0, limitCount).map(d => ({ id: d.id, ...d.data() } as AuditLog));
}

// ─── Extended Dashboard Data ──────────────────────────────────────────────────
// Aggregates all collections needed for the executive dashboard in one call.
// Uses client-side sorting to avoid requiring composite Firestore indexes.
// ─────────────────────────────────────────────────────────────────────────────

function _toDateSafe(v: unknown): Date {
  if (v instanceof Date) return v;
  if (v && typeof v === 'object' && 'toDate' in v) {
    return (v as { toDate: () => Date }).toDate();
  }
  if (typeof v === 'string' || typeof v === 'number') return new Date(v);
  return new Date(0);
}

function _toLT(v: unknown): LocalizedText {
  if (v && typeof v === 'object' && 'ar' in v && 'en' in v) {
    return v as LocalizedText;
  }
  const s = typeof v === 'string' ? v : '';
  return { ar: s, en: s };
}

export async function fetchExtendedDashboardData(
  orgId: string
): Promise<ExtendedDashboardData> {
  // Parallel fetch — no composite indexes needed (filter client-side)
  const [
    projectsSnap,
    deliverablesSnap,
    clientsSnap,
    risksSnap,
    decisionsSnap,
    reportsSnap,
    requestsSnap,
    benefitsSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, COLLECTIONS.projects(orgId)),    where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.deliverables(orgId)),where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.clients(orgId)),     where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.risks(orgId)),       where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.decisions(orgId)),   where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.reports(orgId)),     where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.projectRequests(orgId)), where('isDeleted', '==', false))),
    getDocs(query(collection(db, COLLECTIONS.benefits(orgId)),    where('isDeleted', '==', false))),
  ]);

  const projects     = projectsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Project));
  const deliverables = deliverablesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Deliverable));
  const clients      = clientsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Client));
  const risks        = risksSnap.docs.map(d => ({ id: d.id, ...d.data() } as Risk));
  const decisions    = decisionsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Decision));
  const benefits     = benefitsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Benefit));
  const requests     = requestsSnap.docs.map(d => ({ id: d.id, ...d.data() } as ProjectRequest));

  // ── Projects ──────────────────────────────────────────────────────────────
  const totalProjects     = projects.length;
  const activeProjects    = projects.filter(p => p.status === 'active').length;
  const delayedProjects   = projects.filter(p => p.status === 'delayed').length;
  const completedProjects = projects.filter(p => p.status === 'completed').length;
  const onHoldProjects    = projects.filter(p => p.status === 'on_hold').length;

  const avgCompletionPercentage = projects.length
    ? Math.round(
        projects.reduce((s, p) => s + (p.completionPercentage ?? p.progressPercentage ?? 0), 0)
        / projects.length
      )
    : 0;

  const totalBudgetSAR     = projects.reduce((s, p) => s + (p.budget ?? 0), 0);
  const totalActualCostSAR = projects.reduce((s, p) => s + (p.actualCost ?? 0), 0);

  // ── RAG distribution ──────────────────────────────────────────────────────
  const ragDistribution: RAGDistribution = {
    green: projects.filter(p => p.ragStatus === 'green').length,
    amber: projects.filter(p => p.ragStatus === 'amber').length,
    red:   projects.filter(p => p.ragStatus === 'red').length,
    none:  projects.filter(p => !p.ragStatus).length,
  };

  // Top 5 at-risk projects (red first, then amber)
  const atRiskProjects: AtRiskProject[] = projects
    .filter(p => p.ragStatus === 'red' || p.ragStatus === 'amber')
    .sort((a, b) => {
      if (a.ragStatus === 'red' && b.ragStatus !== 'red') return -1;
      if (a.ragStatus !== 'red' && b.ragStatus === 'red') return 1;
      return 0;
    })
    .slice(0, 5)
    .map(p => ({
      id:                  p.id,
      name:                p.name,
      ragStatus:           p.ragStatus as 'red' | 'amber',
      ragReason:           p.ragReason,
      clientId:            p.clientId,
      progressPercentage:  p.progressPercentage ?? p.completionPercentage,
      status:              p.status,
    }));

  // ── Portfolio health ──────────────────────────────────────────────────────
  const portfolioHealthScore = _calcPortfolioHealth(projects, risks, benefits);

  // ── Deliverables pipeline ─────────────────────────────────────────────────
  const deliverablePipeline: DeliverablePipeline = {
    defined:             deliverables.filter(d => d.status === 'defined').length,
    in_progress:         deliverables.filter(d => d.status === 'in_progress').length,
    ready_for_review:    deliverables.filter(d => d.status === 'ready_for_review').length,
    under_client_review: deliverables.filter(d => d.status === 'under_client_review').length,
    accepted:            deliverables.filter(d => d.status === 'accepted').length,
    rejected:            deliverables.filter(d => d.status === 'rejected').length,
    total:               deliverables.length,
  };

  // ── Clients ───────────────────────────────────────────────────────────────
  const totalClients  = clients.length;
  const activeClients = clients.filter(c => c.status === 'active').length;
  const clientHealthDist: ClientHealthDist = {
    green: clients.filter(c => c.relationshipHealth === 'green').length,
    amber: clients.filter(c => c.relationshipHealth === 'amber').length,
    red:   clients.filter(c => c.relationshipHealth === 'red').length,
  };

  // ── Risks ─────────────────────────────────────────────────────────────────
  const openRisks     = risks.filter(r => r.status === 'open').length;
  const highRisks     = risks.filter(r => r.riskLevel === 'high'     && r.status === 'open').length;
  const criticalRisks = risks.filter(r => r.riskLevel === 'critical' && r.status === 'open').length;

  // ── Decisions ─────────────────────────────────────────────────────────────
  const pendingDecisions = decisions.filter(d => d.status === 'pending').length;
  const now = new Date();
  const overdueDecisions = decisions.filter(d => {
    if (d.status !== 'pending' || !d.requiredByDate) return false;
    return _toDateSafe(d.requiredByDate) < now;
  }).length;

  // ── Recent Reports (last 3, sorted client-side) ───────────────────────────
  const recentReports: RecentReportSummary[] = reportsSnap.docs
    .map(d => {
      const raw = d.data();
      return {
        id:          d.id,
        clientName:  _toLT(raw.clientName),
        title:       _toLT(raw.title),
        status:      (raw.status ?? 'draft') as ReportStatus,
        generatedAt: _toDateSafe(raw.generatedAt),
      } satisfies RecentReportSummary;
    })
    .sort((a, b) => b.generatedAt.getTime() - a.generatedAt.getTime())
    .slice(0, 3);

  // ── Requests ──────────────────────────────────────────────────────────────
  const pendingRequests = requests.filter(
    r => r.status === 'submitted' || r.status === 'under_review'
  ).length;

  return {
    totalProjects,
    activeProjects,
    delayedProjects,
    completedProjects,
    onHoldProjects,
    avgCompletionPercentage,
    portfolioHealthScore,
    totalBudgetSAR,
    totalActualCostSAR,
    ragDistribution,
    atRiskProjects,
    deliverablePipeline,
    totalClients,
    activeClients,
    clientHealthDist,
    openRisks,
    highRisks,
    criticalRisks,
    pendingDecisions,
    overdueDecisions,
    recentReports,
    pendingRequests,
  };
}
