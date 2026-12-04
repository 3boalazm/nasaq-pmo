/**
 * Readiness — the one gate between a director's request and the engine.
 *
 * Takes the organization's projects and the request as it arrived, and answers
 * either "ready", with the frozen snapshot and its hash, or "blocked", with
 * everything that stops the run and where each thing is. There is no third
 * answer and no partial one: a blocked request has no snapshot, so there is
 * nothing that could be sent.
 *
 * Pure: no Firestore, no network, no clock. The same projects and request give
 * the same report.
 *
 * The checks, in the order they are reported:
 *   what the director set   the request's shape, currency and cap, the objective
 *                           and its weights, mandatory, left out, exclusion
 *                           groups, the maximum number, the time limit
 *   the organization's data candidates exist, budgets, scores, dependencies,
 *                           one currency, commitments within the cap, the
 *                           engine's limits
 * Whether a plan exists at all (mandatory projects above the cap, say) is not
 * decided here. That is the engine's answer, INFEASIBLE with its diagnostics.
 */
import { canonicalJson } from './canonical';
import { MAX_RUN_CANDIDATES, MAX_STORED_SNAPSHOT_BYTES } from './limits';
import { budgetToMinor, CURRENCY_DECIMALS } from './money';
import {
  buildSnapshot, classifyProjects, type Classified, type SnapshotInputs, type SnapshotProject,
} from './snapshot';
import {
  BLOCKER_CODES, INPUT_ERROR_CODES,
  type Blocker, type InputError, type InputErrorCode, type PortfolioSnapshot, type ScoreKey,
} from './types';

/** The fields a request may carry. Anything else is refused, `orgId` included. */
export const RUN_INPUT_FIELDS = [
  'currency', 'budgetCapMinor', 'objective', 'mandatory', 'leftOut', 'mutuallyExclusive', 'maxSelected', 'timeLimitS',
] as const;
type RunInputField = (typeof RUN_INPUT_FIELDS)[number];

/** A blocker, with where to fix it and the project's display reference. */
export type ReportedBlocker = Blocker & { path: string; ref?: string };
export type ReportedInputError = InputError & { path: string };

export interface PortfolioSummary {
  candidates: number;
  commitments: number;
  /** planned projects the director kept out of this run */
  leftOut: number;
  /** completed, cancelled, deleted, templates */
  ignored: number;
  /** null wherever the amount cannot be stated exactly — never an estimate */
  currency: string | null;
  capMinor: number | null;
  committedMinor: number | null;
  availableMinor: number | null;
  candidatesMinor: number | null;
}

/** What the browser is shown. No snapshot: the director needs the verdict, not the document. */
export interface ReadinessReport {
  status: 'ready' | 'blocked';
  inputErrors: ReportedInputError[];
  blockers: ReportedBlocker[];
  portfolio: PortfolioSummary;
  snapshotHash: string | null;
}

export type Readiness =
  | { status: 'ready'; report: ReadinessReport; inputs: SnapshotInputs; snapshot: PortfolioSnapshot; snapshotHash: string }
  | { status: 'blocked'; report: ReadinessReport };

const SCORE_FIELD: Record<ScoreKey, string> = {
  strategic_alignment: 'strategicAlignment', business_value: 'businessValue', risk_reduction: 'riskReduction',
  regulatory_compliance: 'regulatoryCompliance', innovation_impact: 'innovationImpact',
  resource_efficiency: 'resourceEfficiency', stakeholder_benefit: 'stakeholderBenefit', overall: 'overall',
};

const INPUT_PATH: Record<InputErrorCode, string> = {
  invalid_request: 'inputs',
  unknown_field: 'inputs',
  invalid_currency: 'inputs/currency',
  invalid_budget_cap: 'inputs/budgetCapMinor',
  invalid_objective: 'inputs/objective',
  invalid_mandatory: 'inputs/mandatory',
  unknown_mandatory: 'inputs/mandatory',
  invalid_left_out: 'inputs/leftOut',
  unknown_left_out: 'inputs/leftOut',
  invalid_exclusion_group: 'inputs/mutuallyExclusive',
  unknown_exclusion_member: 'inputs/mutuallyExclusive',
  invalid_max_selected: 'inputs/maxSelected',
  invalid_time_limit: 'inputs/timeLimitS',
};

/** Where the thing a blocker names is kept: the field a person would open to fix it. */
export function blockerPath(b: Blocker): string {
  const project = `projects/${b.projectId ?? ''}`;
  switch (b.code) {
    case 'missing_budget': return `${project}/budget`;
    case 'missing_score':
    case 'score_out_of_range': return `${project}/strategicScore/${SCORE_FIELD[b.dimension as ScoreKey] ?? ''}`;
    case 'unknown_dependency':
    case 'dependency_unavailable':
    case 'dependency_outside_snapshot': return `${project}/dependencies/${b.dependsOn ?? ''}`;
    case 'dependency_cycle': return `projects/${(b.projectIds || [])[0] ?? ''}/dependencies`;
    case 'mixed_currency': return `${project}/budgetCurrency`;
    case 'no_candidates': return 'projects';
    case 'commitments_exceed_cap': return 'inputs/budgetCapMinor';
    case 'cost_overflow': return b.projectId ? `${project}/budget` : 'projects';
    case 'exceeds_limits': return b.limit === 'reference_length' ? `${project}/ref` : 'projects';
  }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isIdList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isId);
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The request, read strictly. Nothing is coerced: "30" is not 30, and a field
 * this model does not know is an error rather than something to ignore.
 *
 * `inputs` is what the builder is given. A field that cannot be used at all is
 * replaced by an empty one so the rest of the request can still be checked and
 * everything wrong reported in one pass; it is always reported here too, so a
 * request with a replaced field can never come out ready.
 */
export function parseRunInputs(body: unknown): { inputs: SnapshotInputs | null; inputErrors: InputError[] } {
  if (!isPlainObject(body)) return { inputs: null, inputErrors: [{ code: 'invalid_request' }] };
  const errors: InputError[] = [];

  const unknown = Object.keys(body).filter(k => !(RUN_INPUT_FIELDS as readonly string[]).includes(k)).sort(byText);
  if (unknown.length) errors.push({ code: 'unknown_field', ids: unknown });

  const field = (name: RunInputField) => body[name];

  // The objective names its mode and, when dimensions are weighed, their weights. Nothing else.
  const objective = field('objective');
  const objectiveKeys = isPlainObject(objective) ? Object.keys(objective).sort(byText).join(',') : null;
  const objectiveOk = isPlainObject(objective) && (
    (objective.mode === 'overall_only' && objectiveKeys === 'mode') ||
    (objective.mode === 'weighted_dimensions' && objectiveKeys === 'mode,weights' && isPlainObject(objective.weights)));
  if (!objectiveOk) errors.push({ code: 'invalid_objective' });

  let mandatory: string[] = [];
  if (field('mandatory') !== undefined) {
    if (isIdList(field('mandatory'))) mandatory = field('mandatory') as string[];
    else errors.push({ code: 'invalid_mandatory' });
  }

  let leftOut: string[] = [];
  if (field('leftOut') !== undefined) {
    if (isIdList(field('leftOut'))) leftOut = field('leftOut') as string[];
    else errors.push({ code: 'invalid_left_out' });
  }

  let mutuallyExclusive: string[][] = [];
  if (field('mutuallyExclusive') !== undefined) {
    const groups = field('mutuallyExclusive');
    if (Array.isArray(groups) && groups.every(isIdList)) mutuallyExclusive = groups as string[][];
    else errors.push({ code: 'invalid_exclusion_group' });
  }

  const maxSelected = field('maxSelected');
  const inputs = {
    currency: field('currency'),
    budgetCapMinor: field('budgetCapMinor'),
    objective: objectiveOk ? objective : undefined,
    mandatory, leftOut, mutuallyExclusive,
    maxSelected: maxSelected === undefined ? null : maxSelected,
    timeLimitS: field('timeLimitS'),
  } as unknown as SnapshotInputs;                     // the builder checks every one of these itself
  return { inputs, inputErrors: errors };
}

/** One entry per code, ids merged, in reporting order. */
function mergeInputErrors(errors: InputError[]): ReportedInputError[] {
  const ids = new Map<InputErrorCode, Set<string> | null>();
  errors.forEach((e) => {
    if (!ids.has(e.code)) ids.set(e.code, null);
    if (e.ids?.length) {
      const set = ids.get(e.code) ?? new Set<string>();
      e.ids.forEach(id => set.add(id));
      ids.set(e.code, set);
    }
  });
  return INPUT_ERROR_CODES.filter(code => ids.has(code)).map((code) => {
    const set = ids.get(code);
    return { code, ...(set ? { ids: Array.from(set).sort(byText) } : {}), path: INPUT_PATH[code] };
  });
}

/** A total in minor units, or null when any part of it is not an exact amount. */
function totalMinor(projects: SnapshotProject[]): number | null {
  let sum = BigInt(0);
  for (const p of projects) {
    const r = budgetToMinor(p.budget);
    if (!r.ok) return null;
    sum += BigInt(r.minor);
  }
  return sum > BigInt(Number.MAX_SAFE_INTEGER) ? null : Number(sum);
}

function summarize(c: Classified, inputs: SnapshotInputs | null): PortfolioSummary {
  const currency = inputs && typeof inputs.currency === 'string'
    && Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, inputs.currency) ? inputs.currency : null;
  const cap = inputs && Number.isSafeInteger(inputs.budgetCapMinor) && inputs.budgetCapMinor >= 0 ? inputs.budgetCapMinor : null;
  const committedMinor = totalMinor(c.commitments);
  return {
    candidates: c.candidates.length,
    commitments: c.commitments.length,
    leftOut: c.leftOut.length,
    ignored: c.ignored,
    currency,
    capMinor: cap,
    committedMinor,
    availableMinor: cap !== null && committedMinor !== null && committedMinor <= cap ? cap - committedMinor : null,
    candidatesMinor: totalMinor(c.candidates),
  };
}

/**
 * The verdict for one request. `projects` must be every project of the
 * organization, deleted ones included (see snapshot.ts).
 */
export function assessReadiness(projects: SnapshotProject[], body: unknown): Readiness {
  const parsed = parseRunInputs(body);
  const inputErrors = parsed.inputErrors.slice();
  let blockers: Blocker[] = [];
  let built: { snapshot: PortfolioSnapshot; snapshotHash: string } | null = null;

  const classified = classifyProjects(projects, parsed.inputs?.leftOut || []);

  if (parsed.inputs) {
    // A project named as left out has to be one that would otherwise be decided.
    const leftOutIds = new Set(classified.leftOut.map(p => p.id));
    const strangers = Array.from(new Set(parsed.inputs.leftOut || [])).filter(id => !leftOutIds.has(id));
    if (strangers.length) inputErrors.push({ code: 'unknown_left_out', ids: strangers });

    const r = buildSnapshot(projects, parsed.inputs);
    if (r.ok) built = { snapshot: r.snapshot, snapshotHash: r.snapshotHash };
    else { blockers = r.blockers; inputErrors.push(...r.inputErrors); }
  }

  const rank = (b: Blocker) => BLOCKER_CODES.indexOf(b.code);
  const reportedBlockers: ReportedBlocker[] = blockers
    .map((b, i) => ({ b, i })).sort((x, y) => rank(x.b) - rank(y.b) || x.i - y.i)       // the builder's order within a code
    .map(({ b }) => {
      const ref = b.projectId !== undefined ? classified.byId.get(b.projectId)?.ref : undefined;
      return { ...b, path: blockerPath(b), ...(typeof ref === 'string' && ref ? { ref } : {}) };
    });
  const reportedInputErrors = mergeInputErrors(inputErrors);
  const ready = built !== null && reportedInputErrors.length === 0 && reportedBlockers.length === 0;

  const report: ReadinessReport = {
    status: ready ? 'ready' : 'blocked',
    inputErrors: reportedInputErrors,
    blockers: reportedBlockers,
    portfolio: summarize(classified, parsed.inputs),
    snapshotHash: ready ? built!.snapshotHash : null,
  };
  if (!ready) return { status: 'blocked', report };
  return { status: 'ready', report, inputs: parsed.inputs!, snapshot: built!.snapshot, snapshotHash: built!.snapshotHash };
}

/**
 * The verdict for a run this app is going to keep and apply: readiness, and the
 * two limits that are storage's rather than the engine's (limits.ts). The
 * readiness check and the run routes both use it, so "ready" on the form means
 * the run can be started.
 */
export function assessRun(projects: SnapshotProject[], body: unknown): Readiness {
  const r = assessReadiness(projects, body);
  if (r.status !== 'ready') return r;
  const blockers: ReportedBlocker[] = [];
  const candidates = r.snapshot.candidates.length;
  if (candidates > MAX_RUN_CANDIDATES) {
    blockers.push({ code: 'exceeds_limits', limit: 'candidates', value: candidates, max: MAX_RUN_CANDIDATES, path: 'projects' });
  }
  const bytes = Buffer.byteLength(canonicalJson(r.snapshot), 'utf8');
  if (bytes > MAX_STORED_SNAPSHOT_BYTES) {
    blockers.push({ code: 'exceeds_limits', limit: 'snapshot_bytes', value: bytes, max: MAX_STORED_SNAPSHOT_BYTES, path: 'projects' });
  }
  if (!blockers.length) return r;
  return { status: 'blocked', report: { ...r.report, status: 'blocked', blockers, snapshotHash: null } };
}
