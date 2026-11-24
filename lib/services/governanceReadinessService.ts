/**
 * Governance Readiness Service — Sprint 2K
 *
 * Pure functions — no Firestore reads or writes.
 * Computes governance readiness from data already loaded in the calling component.
 *
 * Scoring:
 *   Each check has a weight. Score = sum of passed weights (normalized to 0-100).
 *   0-49  → not_ready
 *   50-79 → partially_ready
 *   80+   → ready
 *
 * Checks are advisory only — they do NOT block workflow transitions.
 */

import type {
  ProjectRequest,
  Project,
  GovernanceReadinessCheck,
  GovernanceReadinessResult,
} from '@/lib/types';

// ---- Context types ----

export interface RequestReadinessContext {
  evidenceCount?: number;
}

export interface ProjectReadinessContext {
  evidenceCount?:    number;
  raciCount?:        number;
  benefitsCount?:    number;
  deliverableCount?: number;
  risksCount?:       number;
  decisionsCount?:   number;
  linkedGoalsCount?: number;
}

// ---- Internal helpers ----

function nameStr(v: string | { ar: string; en: string } | undefined): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return v.en || v.ar || '';
}

function makeCheck(
  id:          string,
  label:       string,
  pass:        boolean,
  weight:      number,
  failStatus:  'warning' | 'fail' = 'warning',
  message?:    string,
): GovernanceReadinessCheck {
  return {
    id,
    label,
    status:  pass ? 'pass' : failStatus,
    message: pass ? undefined : message,
    weight,
  };
}

function buildResult(
  targetType: 'request' | 'project',
  targetId:   string,
  checks:     GovernanceReadinessCheck[],
): GovernanceReadinessResult {
  const totalWeight  = checks.reduce((s, c) => s + (c.weight ?? 0), 0);
  const passedWeight = checks
    .filter(c => c.status === 'pass')
    .reduce((s, c) => s + (c.weight ?? 0), 0);

  const score = totalWeight > 0
    ? Math.round((passedWeight / totalWeight) * 100)
    : 0;

  const status: GovernanceReadinessResult['status'] =
    score >= 80 ? 'ready' :
    score >= 50 ? 'partially_ready' :
                  'not_ready';

  return { targetType, targetId, score, status, checks };
}

// ---- Public API ----

/**
 * Assess governance readiness for a Project Request.
 *
 * Checks (total weight = 100):
 *  - title defined              (15, fail)
 *  - business need defined      (15, fail)
 *  - expected outcome defined   (10, warning)
 *  - client linked              (10, fail)
 *  - strategic alignment        (15, warning)
 *  - organization entity linked (10, warning)
 *  - owner / sponsor identified (10, warning)
 *  - request progressed         (10, warning)
 *  - evidence documented        ( 5, warning)
 */
export function assessRequestGovernanceReadiness(
  request: ProjectRequest,
  context: RequestReadinessContext = {},
): GovernanceReadinessResult {
  const checks: GovernanceReadinessCheck[] = [
    makeCheck(
      'title_defined',
      'Request title',
      !!request.title?.trim(),
      15, 'fail',
      'Title is required for governance tracking',
    ),
    makeCheck(
      'business_need',
      'Business need defined',
      !!(request.businessNeed?.trim() || request.businessJustification?.trim()),
      15, 'fail',
      'Business need or justification is required',
    ),
    makeCheck(
      'expected_outcome',
      'Expected outcome defined',
      !!request.expectedOutcome?.trim(),
      10, 'warning',
      'Expected outcome helps with benefits tracking',
    ),
    makeCheck(
      'client_linked',
      'Client linked',
      !!request.clientId,
      10, 'fail',
      'Request must be linked to a client',
    ),
    makeCheck(
      'strategy_linked',
      'Strategic alignment',
      !!(
        (request.linkedGoalIds && request.linkedGoalIds.length > 0) ||
        request.strategicObjectiveId?.trim()
      ),
      15, 'warning',
      'Link a strategic goal or objective to improve alignment',
    ),
    makeCheck(
      'entity_linked',
      'Organization entity linked',
      !!(request.requestingEntityId?.trim() || request.organizationEntityId?.trim()),
      10, 'warning',
      'Specify the requesting or responsible entity',
    ),
    makeCheck(
      'owner_identified',
      'Owner / Sponsor identified',
      !!(request.requestOwnerId?.trim() || request.sponsorName?.trim()),
      10, 'warning',
      'Identify a request owner or sponsor',
    ),
    makeCheck(
      'progressed',
      'Request submitted',
      request.status !== 'draft',
      10, 'warning',
      'Request is still a draft — submit for review',
    ),
    makeCheck(
      'evidence_noted',
      'Evidence documented',
      (context.evidenceCount ?? 0) > 0,
      5, 'warning',
      'Attach supporting evidence items',
    ),
  ];

  return buildResult('request', request.id, checks);
}

/**
 * Assess governance readiness for a Project.
 *
 * Checks (total weight = 100):
 *  - project name defined       (15, fail)
 *  - client linked              (10, fail)
 *  - classification set         (10, warning)
 *  - strategic goals linked     (15, warning)
 *  - timeline defined           (10, warning)
 *  - deliverables defined       (10, warning)
 *  - risks assessed             ( 5, warning)
 *  - benefits defined           (10, warning)
 *  - RACI assignments           ( 5, warning)
 *  - evidence attached          ( 5, warning)
 *  - decisions captured         ( 5, warning)
 */
export function assessProjectGovernanceReadiness(
  project: Project,
  context: ProjectReadinessContext = {},
): GovernanceReadinessResult {
  // linkedGoalsCount from context or fall back to project field
  const linkedGoalsCount = context.linkedGoalsCount
    ?? (project.linkedGoalIds?.length ?? 0);

  const checks: GovernanceReadinessCheck[] = [
    makeCheck(
      'name_defined',
      'Project name',
      !!nameStr(project.name),
      15, 'fail',
      'Project name is missing',
    ),
    makeCheck(
      'client_defined',
      'Client / entity linked',
      !!project.clientId,
      10, 'fail',
      'Project must be linked to a client',
    ),
    makeCheck(
      'classification_set',
      'Project classification set',
      !!(project.projectContext || project.source),
      10, 'warning',
      'Set a project context / classification',
    ),
    makeCheck(
      'strategy_defined',
      'Strategic goals linked',
      linkedGoalsCount > 0,
      15, 'warning',
      'Link at least one strategic goal',
    ),
    makeCheck(
      'timeline_set',
      'Timeline defined',
      !!(project.startDate && project.endDate),
      10, 'warning',
      'Set project start and end dates',
    ),
    makeCheck(
      'deliverables_defined',
      'Deliverables defined',
      (context.deliverableCount ?? 0) > 0,
      10, 'warning',
      'Define at least one deliverable',
    ),
    makeCheck(
      'risks_assessed',
      'Risks assessed',
      (context.risksCount ?? 0) > 0,
      5, 'warning',
      'Log project risks in the Risks tab',
    ),
    makeCheck(
      'benefits_defined',
      'Benefits defined',
      (context.benefitsCount ?? 0) > 0,
      10, 'warning',
      'Link benefits in the Benefits tab',
    ),
    makeCheck(
      'raci_assigned',
      'RACI assignments',
      (context.raciCount ?? 0) > 0,
      5, 'warning',
      'Add RACI assignments in the RACI tab',
    ),
    makeCheck(
      'evidence_attached',
      'Evidence attached',
      (context.evidenceCount ?? 0) > 0,
      5, 'warning',
      'Attach evidence in the Evidence tab',
    ),
    makeCheck(
      'decisions_captured',
      'Decisions captured',
      (context.decisionsCount ?? 0) > 0,
      5, 'warning',
      'Log governance decisions in the Decisions tab',
    ),
  ];

  return buildResult('project', project.id, checks);
}
