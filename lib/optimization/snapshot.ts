/**
 * Snapshot builder — server only.
 *
 * Turns an organization's projects, and what the director set for one run, into
 * the frozen document the engine optimizes — or into the list of what stops it.
 *
 * Pure: no Firestore, no clock, no randomness. The same projects and inputs give
 * the same bytes and the same hash whatever order they were read in; that is
 * what the stale check (rebuild, compare hashes) and the result binding rest on.
 *
 * Nothing missing is guessed, defaulted or rounded into existence: a project
 * without a budget, or without a score the objective weighs, is a blocker.
 *
 * Which project is what:
 *   candidate    status 'planned', not deleted, not a template, not left out
 *   commitment   'active', 'delayed', 'on_hold' — a constant in the model, at its
 *                full budget (not budget minus what was spent)
 *   ignored      'completed', 'cancelled', deleted, templates
 *
 * `projects` must be every project of the organization, deleted ones included:
 * a dependency can only be told apart as unknown, unavailable or satisfied when
 * the project it names is in the list.
 */
import type { Project } from '@/lib/types';
import { canonicalJson, sha256Of } from './canonical';
import { MAX_CANDIDATES, MAX_COMMITMENTS, MAX_SNAPSHOT_BYTES, MAX_TEXT_LENGTH, MAX_TIME_LIMIT_S, MAX_WEIGHT } from './limits';
import { CURRENCY_DECIMALS, SCORE_SCALE, budgetToMinor, scoreToScaled } from './money';
import {
  BLOCKER_CODES, SCORE_DIMENSIONS, SNAPSHOT_KIND, SNAPSHOT_SCHEMA_VERSION,
  type Blocker, type InputError, type PortfolioSnapshot, type ScoreDimension, type ScoreKey,
  type SnapshotCandidate, type SnapshotCommitment,
} from './types';

export type SnapshotProject = Pick<Project, 'id' | 'status'> &
  Partial<Pick<Project, 'ref' | 'budget' | 'budgetCurrency' | 'strategicScore' | 'dependencies' | 'isDeleted' | 'isTemplate'>>;

export interface SnapshotInputs {
  /** The one currency of this run, confirmed by the organization. */
  currency: string;
  /** The total cap in minor units, commitments included. */
  budgetCapMinor: number;
  objective:
    | { mode: 'weighted_dimensions'; weights: Partial<Record<ScoreDimension, number>> }
    | { mode: 'overall_only' };
  /** Chosen by the director for this run. Not derived from any project field. */
  mandatory?: string[];
  /** Planned projects the director keeps out of this run. */
  leftOut?: string[];
  /** Groups of candidates of which at most one may be selected. */
  mutuallyExclusive?: string[][];
  maxSelected?: number | null;
  timeLimitS: number;
}

export type BuildResult =
  | { ok: true; snapshot: PortfolioSnapshot; snapshotHash: string }
  | { ok: false; blockers: Blocker[]; inputErrors: InputError[] };

export { MAX_TIME_LIMIT_S };

const COMMITMENT_STATUSES = ['active', 'delayed', 'on_hold'];

/** snake_case dimension -> the StrategicScore field it is read from. */
const SCORE_FIELD: Record<ScoreKey, keyof NonNullable<Project['strategicScore']>> = {
  strategic_alignment: 'strategicAlignment',
  business_value: 'businessValue',
  risk_reduction: 'riskReduction',
  regulatory_compliance: 'regulatoryCompliance',
  innovation_impact: 'innovationImpact',
  resource_efficiency: 'resourceEfficiency',
  stakeholder_benefit: 'stakeholderBenefit',
  overall: 'overall',
};

// Ids and keys are ordered by code unit: the same on every machine and locale.
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sortedUnique = (ids: string[]) => Array.from(new Set(ids)).sort(byText);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function sortBlockers(blockers: Blocker[]): Blocker[] {
  const rank = (b: Blocker) => BLOCKER_CODES.indexOf(b.code);
  const key = (b: Blocker) => [b.projectId ?? (b.projectIds || []).join(','), b.dimension ?? '', b.dependsOn ?? '', b.limit ?? ''].join('\u0000');
  return blockers.slice().sort((a, b) => rank(a) - rank(b) || byText(key(a), key(b)));
}

/** Groups of candidates that depend on each other in a circle (a project depending on itself is one). */
function cycles(ids: string[], edges: Map<string, string[]>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const found: string[][] = [];
  let next = 0;

  const visit = (v: string) => {
    index.set(v, next); low.set(v, next); next++;
    stack.push(v); onStack.add(v);
    (edges.get(v) || []).forEach((w) => {
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    });
    if (low.get(v) === index.get(v)) {
      const group: string[] = [];
      let w: string;
      do { w = stack.pop()!; onStack.delete(w); group.push(w); } while (w !== v);
      if (group.length > 1 || (edges.get(v) || []).includes(v)) found.push(group.sort(byText));
    }
  };
  ids.forEach((id) => { if (!index.has(id)) visit(id); });
  return found.sort((a, b) => byText(a[0], b[0]));
}

export interface Classified {
  /** every project that has an id, by id */
  byId: Map<string, SnapshotProject>;
  /** planned, real, not left out — in id order */
  candidates: SnapshotProject[];
  /** active, delayed or on hold — in id order */
  commitments: SnapshotProject[];
  /** planned and real, kept out of this run by the director — in id order */
  leftOut: SnapshotProject[];
  /** completed, cancelled, deleted, templates, and anything with a status this model does not know */
  ignored: number;
}

const real = (p: SnapshotProject) => !p.isDeleted && !p.isTemplate;

/** Which project is what (see the note at the top). */
export function classifyProjects(projects: SnapshotProject[], leftOutIds: readonly string[] = []): Classified {
  const byId = new Map<string, SnapshotProject>();
  (Array.isArray(projects) ? projects : []).forEach((p) => { if (isId(p?.id)) byId.set(p.id, p); });
  const out = new Set(leftOutIds.filter(isId));
  const all = Array.from(byId.values()).sort((a, b) => byText(a.id, b.id));
  const planned = all.filter(p => real(p) && p.status === 'planned');
  const candidates = planned.filter(p => !out.has(p.id));
  const leftOut = planned.filter(p => out.has(p.id));
  const commitments = all.filter(p => real(p) && COMMITMENT_STATUSES.includes(p.status));
  return { byId, candidates, commitments, leftOut, ignored: all.length - planned.length - commitments.length };
}

export function buildSnapshot(projects: SnapshotProject[], inputs: SnapshotInputs): BuildResult {
  const blockers: Blocker[] = [];
  const inputErrors: InputError[] = [];

  // ── what the director set ──────────────────────────────────────────────────
  const currency = inputs.currency;
  const currencyOk = typeof currency === 'string' && Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, currency);
  if (!currencyOk) inputErrors.push({ code: 'invalid_currency' });

  const cap = inputs.budgetCapMinor;
  const capOk = Number.isSafeInteger(cap) && cap >= 0;
  if (!capOk) inputErrors.push({ code: 'invalid_budget_cap' });

  // The dimensions the objective weighs, in order; null when the objective cannot be used.
  let weights: Partial<Record<ScoreKey, number>> | null = null;
  const objective = inputs.objective as { mode?: unknown; weights?: unknown } | undefined;
  if (objective?.mode === 'overall_only') {
    weights = { overall: 1 };
  } else if (objective?.mode === 'weighted_dimensions' && objective.weights && typeof objective.weights === 'object') {
    const given = objective.weights as Record<string, unknown>;
    const keys = Object.keys(given).sort(byText);
    const usable = keys.length > 0 && keys.every(k =>
      (SCORE_DIMENSIONS as readonly string[]).includes(k) && Number.isSafeInteger(given[k]) && (given[k] as number) > 0 && (given[k] as number) <= MAX_WEIGHT);
    if (usable) {
      weights = {};
      keys.forEach((k) => { weights![k as ScoreDimension] = given[k] as number; });
    }
  }
  if (!weights) inputErrors.push({ code: 'invalid_objective' });
  const dimensions = weights ? (Object.keys(weights).sort(byText) as ScoreKey[]) : [];

  const maxSelected = inputs.maxSelected ?? null;
  if (maxSelected !== null && !(Number.isSafeInteger(maxSelected) && maxSelected >= 0 && maxSelected <= MAX_CANDIDATES)) inputErrors.push({ code: 'invalid_max_selected' });

  const timeLimit = inputs.timeLimitS;
  if (!(Number.isSafeInteger(timeLimit) && timeLimit >= 1 && timeLimit <= MAX_TIME_LIMIT_S)) inputErrors.push({ code: 'invalid_time_limit' });

  // ── which project is what ──────────────────────────────────────────────────
  const { byId, candidates, commitments } = classifyProjects(projects, inputs.leftOut || []);
  const candidateIds = new Set(candidates.map(p => p.id));
  const commitmentIds = new Set(commitments.map(p => p.id));

  const mandatory = sortedUnique((inputs.mandatory || []).filter(isId));
  const notCandidates = mandatory.filter(id => !candidateIds.has(id));
  if (notCandidates.length) inputErrors.push({ code: 'unknown_mandatory', ids: notCandidates });
  const mandatorySet = new Set(mandatory);

  const groups = new Map<string, string[]>();
  const strangers: string[] = [];
  let badGroup = false;
  (inputs.mutuallyExclusive || []).forEach((raw) => {
    const group = sortedUnique((Array.isArray(raw) ? raw : []).filter(isId));
    const unknown = group.filter(id => !candidateIds.has(id));
    if (unknown.length) { strangers.push(...unknown); return; }
    if (group.length < 2) { badGroup = true; return; }
    groups.set(group.join('\u0000'), group);
  });
  if (strangers.length) inputErrors.push({ code: 'unknown_exclusion_member', ids: sortedUnique(strangers) });
  if (badGroup) inputErrors.push({ code: 'invalid_exclusion_group' });
  const exclusive = Array.from(groups.keys()).sort(byText).map(k => groups.get(k)!);

  // ── money ──────────────────────────────────────────────────────────────────
  const cost = new Map<string, number>();
  candidates.concat(commitments).forEach((p) => {
    if (currencyOk && isId(p.budgetCurrency) && p.budgetCurrency !== currency) {
      blockers.push({ code: 'mixed_currency', projectId: p.id, currency: p.budgetCurrency });
    }
    const r = budgetToMinor(p.budget);
    if (r.ok) cost.set(p.id, r.minor);
    else blockers.push({ code: r.reason === 'overflow' ? 'cost_overflow' : 'missing_budget', projectId: p.id });
  });

  const total = (ps: SnapshotProject[]) => ps.reduce((sum, p) => sum + BigInt(cost.get(p.id) ?? 0), BigInt(0));
  const committed = total(commitments);
  if (committed + total(candidates) > BigInt(Number.MAX_SAFE_INTEGER)) {
    blockers.push({ code: 'cost_overflow' });
  } else if (capOk && committed > BigInt(cap)) {
    blockers.push({ code: 'commitments_exceed_cap', committedMinor: Number(committed), capMinor: cap });
  }

  if (!candidates.length) blockers.push({ code: 'no_candidates' });

  // ── what the engine refuses outright (limits.ts) ───────────────────────────
  const ref = (p: SnapshotProject) => (typeof p.ref === 'string' ? p.ref : '');
  if (candidates.length > MAX_CANDIDATES) {
    blockers.push({ code: 'exceeds_limits', limit: 'candidates', value: candidates.length, max: MAX_CANDIDATES });
  }
  if (commitments.length > MAX_COMMITMENTS) {
    blockers.push({ code: 'exceeds_limits', limit: 'commitments', value: commitments.length, max: MAX_COMMITMENTS });
  }
  candidates.concat(commitments).forEach((p) => {
    const longest = Math.max(p.id.length, ref(p).length);
    if (longest > MAX_TEXT_LENGTH) {
      blockers.push({ code: 'exceeds_limits', limit: 'reference_length', projectId: p.id, value: longest, max: MAX_TEXT_LENGTH });
    }
  });

  // ── scores ─────────────────────────────────────────────────────────────────
  const scores = new Map<string, Partial<Record<ScoreKey, number>>>();
  candidates.forEach((p) => {
    const row: Partial<Record<ScoreKey, number>> = {};
    dimensions.forEach((dimension) => {
      const r = scoreToScaled(p.strategicScore?.[SCORE_FIELD[dimension]]);
      if (r.ok) row[dimension] = r.scaled;
      else blockers.push({ code: r.reason === 'missing' ? 'missing_score' : 'score_out_of_range', projectId: p.id, dimension });
    });
    scores.set(p.id, row);
  });

  // ── dependencies ───────────────────────────────────────────────────────────
  const dependsOn = new Map<string, string[]>();
  candidates.forEach((p) => {
    const kept: string[] = [];
    sortedUnique((Array.isArray(p.dependencies) ? p.dependencies : []).map(d => (isId(d) ? d : String(d)))).forEach((dep) => {
      const target = byId.get(dep);
      if (!target) blockers.push({ code: 'unknown_dependency', projectId: p.id, dependsOn: dep });
      else if (!real(target) || target.status === 'cancelled') blockers.push({ code: 'dependency_unavailable', projectId: p.id, dependsOn: dep });
      else if (target.status === 'completed') return;                      // satisfied; nothing left to require
      else if (candidateIds.has(dep) || commitmentIds.has(dep)) kept.push(dep);
      else if (target.status === 'planned') blockers.push({ code: 'dependency_outside_snapshot', projectId: p.id, dependsOn: dep });
      else blockers.push({ code: 'dependency_unavailable', projectId: p.id, dependsOn: dep });   // a status this model does not know
    });
    dependsOn.set(p.id, kept);
  });

  const amongCandidates = new Map<string, string[]>();
  candidates.forEach(p => amongCandidates.set(p.id, (dependsOn.get(p.id) || []).filter(d => candidateIds.has(d))));
  cycles(candidates.map(p => p.id), amongCandidates).forEach(projectIds => blockers.push({ code: 'dependency_cycle', projectIds }));

  if (blockers.length || inputErrors.length) return { ok: false, blockers: sortBlockers(blockers), inputErrors };

  // ── the snapshot ───────────────────────────────────────────────────────────
  const snapshot: PortfolioSnapshot = {
    schema_version: SNAPSHOT_SCHEMA_VERSION,
    kind: SNAPSHOT_KIND,
    currency,
    budget_cap_minor: cap,
    objective: { mode: inputs.objective.mode, score_scale: SCORE_SCALE, weights: weights! },
    candidates: candidates.map((p): SnapshotCandidate => ({
      project_id: p.id,
      ref: ref(p),
      cost_minor: cost.get(p.id)!,
      scores: scores.get(p.id)!,
      mandatory: mandatorySet.has(p.id),
      depends_on: dependsOn.get(p.id)!,
    })),
    commitments: commitments.map((p): SnapshotCommitment => ({ project_id: p.id, ref: ref(p), cost_minor: cost.get(p.id)! })),
    constraints: { max_selected: maxSelected, mutually_exclusive: exclusive },
    solver: { time_limit_s: timeLimit, random_seed: 0, num_workers: 1 },
  };
  const bytes = Buffer.byteLength(canonicalJson(snapshot), 'utf8');
  if (bytes > MAX_SNAPSHOT_BYTES) {
    return { ok: false, blockers: [{ code: 'exceeds_limits', limit: 'snapshot_bytes', value: bytes, max: MAX_SNAPSHOT_BYTES }], inputErrors: [] };
  }
  return { ok: true, snapshot, snapshotHash: sha256Of(snapshot) };
}
