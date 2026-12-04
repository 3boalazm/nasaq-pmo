/**
 * Decision Intelligence — the data model.
 *
 * Two places:
 *   - the snapshot: what leaves نسق PMO for the engine. Integers only, no names,
 *     no people, no free text (contract: portfolio selection v1.0).
 *   - Firestore: optimizationRuns and optimizationProfiles. Top-level collections
 *     with an orgId field, NOT under organizations/{orgId}: the catch-all rule
 *     there lets every active member read and every internal role write, and a
 *     more specific rule cannot take that away. Clients never write these;
 *     every write goes through an API route with the Admin SDK (firestore.rules).
 */

// ── Snapshot (portfolio selection v1.0) ──────────────────────────────────────

export const SNAPSHOT_SCHEMA_VERSION = '1.0';
export const SNAPSHOT_KIND = 'portfolio_selection';

/** The seven StrategicScore dimensions, as the contract names them. */
export const SCORE_DIMENSIONS = [
  'strategic_alignment', 'business_value', 'risk_reduction', 'regulatory_compliance',
  'innovation_impact', 'resource_efficiency', 'stakeholder_benefit',
] as const;
export type ScoreDimension = (typeof SCORE_DIMENSIONS)[number];
/** In overall_only mode the single score, and the single weight, is `overall`. */
export type ScoreKey = ScoreDimension | 'overall';

export type ObjectiveMode = 'weighted_dimensions' | 'overall_only';

export interface SnapshotCandidate {
  project_id: string;
  ref: string;
  cost_minor: number;
  scores: Partial<Record<ScoreKey, number>>;
  mandatory: boolean;
  depends_on: string[];
}

export interface SnapshotCommitment {
  project_id: string;
  ref: string;
  cost_minor: number;
}

export interface PortfolioSnapshot {
  schema_version: typeof SNAPSHOT_SCHEMA_VERSION;
  kind: typeof SNAPSHOT_KIND;
  currency: string;
  budget_cap_minor: number;
  objective: {
    mode: ObjectiveMode;
    score_scale: number;
    weights: Partial<Record<ScoreKey, number>>;
  };
  candidates: SnapshotCandidate[];
  commitments: SnapshotCommitment[];
  constraints: {
    max_selected: number | null;
    mutually_exclusive: string[][];
  };
  solver: { time_limit_s: number; random_seed: number; num_workers: number };
}

// ── Readiness ────────────────────────────────────────────────────────────────

/** In the order they are reported. */
export const BLOCKER_CODES = [
  'missing_budget', 'missing_score', 'score_out_of_range',
  'unknown_dependency', 'dependency_unavailable', 'dependency_outside_snapshot', 'dependency_cycle',
  'mixed_currency', 'no_candidates', 'commitments_exceed_cap', 'cost_overflow', 'exceeds_limits',
] as const;
export type BlockerCode = (typeof BLOCKER_CODES)[number];

/** Something in the organization's data that stops a run. Nothing is guessed around it. */
export interface Blocker {
  code: BlockerCode;
  projectId?: string;
  /** dependency_cycle: the projects in the cycle */
  projectIds?: string[];
  /** missing_score, score_out_of_range */
  dimension?: ScoreKey;
  /** the dependency blockers */
  dependsOn?: string;
  /** mixed_currency: the currency found on the project */
  currency?: string;
  /** commitments_exceed_cap */
  committedMinor?: number;
  capMinor?: number;
  /** exceeds_limits: which of the engine's limits (limits.ts), what was found, and the most it takes */
  limit?: 'candidates' | 'commitments' | 'reference_length' | 'snapshot_bytes';
  value?: number;
  max?: number;
}

/** In the order they are reported. */
export const INPUT_ERROR_CODES = [
  'invalid_request', 'unknown_field',
  'invalid_currency', 'invalid_budget_cap', 'invalid_objective',
  'invalid_mandatory', 'unknown_mandatory', 'invalid_left_out', 'unknown_left_out',
  'invalid_exclusion_group', 'unknown_exclusion_member',
  'invalid_max_selected', 'invalid_time_limit',
] as const;
export type InputErrorCode = (typeof INPUT_ERROR_CODES)[number];

/** Something in what the director set for this run that cannot be used as given. */
export interface InputError {
  code: InputErrorCode;
  /** the project ids, or for unknown_field the field names, it is about */
  ids?: string[];
}

// ── Firestore ────────────────────────────────────────────────────────────────

export const OPTIMIZATION_RUNS = 'optimizationRuns';
export const OPTIMIZATION_PROFILES = 'optimizationProfiles';
/** Subcollections of a run. No client reads or writes either. */
export const RUN_EVENTS = 'events';
export const RUN_AUDIT = 'audit';

export const RUN_STATUSES = [
  'draft', 'validating', 'blocked', 'queued', 'running', 'solved', 'awaiting_approval', 'approved',
  'applied', 'infeasible', 'failed', 'cancelled', 'rejected', 'expired',
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const TERMINAL_RUN_STATUSES: readonly RunStatus[] =
  ['infeasible', 'failed', 'cancelled', 'rejected', 'applied', 'expired'];

/** CP-SAT's own status. Kept apart from RunStatus: FEASIBLE is not OPTIMAL. */
export type SolverStatus = 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE' | 'UNKNOWN' | 'MODEL_INVALID';

export type RunFailureReason =
  | 'solver_unavailable' | 'verification_failed' | 'model_invalid' | 'solver_unknown'
  | 'snapshot_rejected' | 'result_rejected' | 'internal';

/** Firestore timestamps on the server, ISO strings once serialized for the client. */
export type Stamp = unknown;

export interface RunDecision {
  outcome: 'approved' | 'rejected';
  by: string;
  byName: string;
  at: Stamp;
  rationale: string;
  /** Required to approve a FEASIBLE result. */
  acknowledgedNotOptimal: boolean;
}

/**
 * A decision a person made that the engine has not accepted yet. The run stays
 * 'awaiting_approval' while this is set: nothing claims an approval the engine
 * does not hold. It is confirmed, or dropped, by what the engine says next.
 */
export interface PendingDecision extends RunDecision {
  resultHash: string;
}

export interface RunApplied {
  by: string;
  byName: string;
  at: Stamp;
  hashAtApply: string;
  changes: { projectId: string; outcome: 'selected' | 'not_selected' }[];
}

/** optimizationRuns/{runId} */
export interface OptimizationRun {
  /** Generated here; also the engine's external id for the run. */
  id: string;
  /** From the caller's profile. Never from a request body. */
  orgId: string;
  kind: typeof SNAPSHOT_KIND;
  status: RunStatus;
  solverStatus: SolverStatus | null;
  /** Set with status 'failed'. */
  reason?: RunFailureReason;
  /** With status 'failed': what the engine reported. For the record, not for display as a result. */
  failure?: { reason: string; errors: { code: string; path: string }[] };
  /** The engine stage last reported while the run was in flight. Display only. */
  engineStage?: string;
  snapshotHash: string | null;
  /** Stored whole. Does not change once it has been sent. Kept as text in the document (stored.ts). */
  snapshot: PortfolioSnapshot | null;
  resultHash: string | null;
  result: Record<string, unknown> | null;
  /** What the director set, as it arrived (readiness.ts). A draft is this and little else. */
  inputs: Record<string, unknown> | null;
  profileId?: string;
  parentRunId?: string;
  scenarioLabel?: string;
  blockers: Blocker[];
  /** How many there were; `blockers` keeps the first MAX_STORED_BLOCKERS of them. */
  blockersTotal?: number;
  /** What stopped the run in what the director set, beside the blockers in the data. */
  inputErrors: InputError[];
  /** Whether the organization had asked for an explanation when the run was sent. */
  explain: boolean;
  requestedBy: string;
  requestedByName: string;
  requestedAt: Stamp;
  pendingDecision?: PendingDecision | null;
  decision?: RunDecision;
  cancelled?: { by: string; byName: string; at: Stamp } | null;
  /** With status 'expired': why. */
  expiredReason?: 'approval_window' | 'portfolio_changed';
  applied?: RunApplied;
  aidosRunId?: string;
  /** Highest event sequence applied. */
  lastEventSeq: number;
  /** When the approval window closes. null when no window is configured. */
  expiresAt?: Stamp | null;
  createdAt: Stamp;
  updatedAt: Stamp;
}

/** optimizationSettings/{orgId} — read and written only through the API. */
export const OPTIMIZATION_SETTINGS = 'optimizationSettings';

/** optimizationProfiles/{profileId} — reusable settings. A run copies them; editing never changes a past run. */
export interface OptimizationProfile {
  id: string;
  orgId: string;
  name: string;
  currency: string;
  objective:
    | { mode: 'weighted_dimensions'; weights: Partial<Record<ScoreDimension, number>> }
    | { mode: 'overall_only' };
  maxSelected: number | null;
  timeLimitS: number;
  createdBy: string;
  createdAt: Stamp;
  updatedAt: Stamp;
}

/** optimizationRuns/{runId}/audit/{autoId} — one entry per transition, append-only. */
export interface RunAuditEntry {
  at: Stamp;
  /** A user id, 'aidos' for the engine, or 'nasaq' for this app on its own (an approval window closing). */
  actor: string;
  action: string;
  from: RunStatus | null;
  to: RunStatus;
  snapshotHash: string | null;
  resultHash: string | null;
  detail?: Record<string, unknown>;
}
