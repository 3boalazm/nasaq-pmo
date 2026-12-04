/**
 * Whether a result from the engine may be accepted for a run — server only.
 *
 * نسق PMO is the system of record and the one that applies a decision, so it
 * does not take the engine's word for it. A result is accepted only if
 *   - it is about this run, this organization and this snapshot;
 *   - its hash is the hash of what it says (and the one that was announced);
 *   - for a selection: the engine's own verification passed, and the selection
 *     holds against the stored snapshot when every constraint and the objective
 *     are recomputed here, in integers.
 * Anything else is rejected whole. A rejected result is never stored or shown.
 *
 * Pure: no Firestore, no network.
 */
import { sha256Of } from './canonical';
import { MAX_STORED_RESULT_BYTES } from './limits';
import type { PortfolioSnapshot, RunFailureReason, SolverStatus } from './types';

const SOLVER_STATUSES: readonly SolverStatus[] = ['OPTIMAL', 'FEASIBLE', 'INFEASIBLE', 'UNKNOWN', 'MODEL_INVALID'];

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/**
 * The hash of a result: over everything except the hash itself, the
 * explanation and how long the solve took. Throws on anything that is not
 * integer-only JSON.
 */
export function resultHashOf(result: Record<string, unknown>): string {
  const { result_hash: _hash, explanation: _text, ...body } = result;
  const solver = isPlainObject(body.solver) ? body.solver : {};
  const { wall_time_ms: _time, ...decided } = solver;
  return sha256Of({ ...body, solver: decided });
}

/** The first constraint a selection breaks against the snapshot, or null when it holds. */
export function selectionFault(snapshot: PortfolioSnapshot, selected: unknown, objectiveValue: unknown): string | null {
  if (!Array.isArray(selected) || !selected.every(id => typeof id === 'string')) return 'candidates';
  const ids = selected as string[];
  const byId = new Map(snapshot.candidates.map(c => [c.project_id, c]));
  const chosen = new Set(ids);
  if (chosen.size !== ids.length || ids.some(id => !byId.has(id))) return 'candidates';
  if (snapshot.candidates.some(c => c.mandatory && !chosen.has(c.project_id))) return 'mandatory';
  // A prerequisite that is a commitment is already under way; one that is a candidate must be selected too.
  for (const id of ids) {
    if (byId.get(id)!.depends_on.some(dep => byId.has(dep) && !chosen.has(dep))) return 'dependencies';
  }
  if (snapshot.constraints.mutually_exclusive.some(group => group.filter(id => chosen.has(id)).length > 1)) return 'exclusions';
  const max = snapshot.constraints.max_selected;
  if (max !== null && ids.length > max) return 'max_selected';

  let cost = BigInt(0);
  snapshot.commitments.forEach((c) => { cost += BigInt(c.cost_minor); });
  ids.forEach((id) => { cost += BigInt(byId.get(id)!.cost_minor); });
  if (cost > BigInt(snapshot.budget_cap_minor)) return 'budget';

  let value = BigInt(0);
  const weights = snapshot.objective.weights as Record<string, number>;
  for (const id of ids) {
    const scores = byId.get(id)!.scores as Record<string, number>;
    for (const dimension of Object.keys(weights)) {
      if (!Number.isSafeInteger(scores[dimension])) return 'objective';
      value += BigInt(weights[dimension]) * BigInt(scores[dimension]);
    }
  }
  if (typeof objectiveValue !== 'number' || !Number.isSafeInteger(objectiveValue) || BigInt(objectiveValue) !== value) return 'objective';
  return null;
}

export type ResultVerdict =
  /** a selection the director may review */
  | { accepted: true; outcome: 'solved'; solverStatus: 'OPTIMAL' | 'FEASIBLE'; resultHash: string }
  /** no plan satisfies the constraints: a valid outcome, with diagnostics */
  | { accepted: true; outcome: 'infeasible'; solverStatus: 'INFEASIBLE'; resultHash: string }
  /** the engine could not decide; nothing to show */
  | { accepted: true; outcome: 'failed'; solverStatus: 'UNKNOWN' | 'MODEL_INVALID'; reason: RunFailureReason }
  /** not what it claims to be: the run fails with result_rejected and the result is discarded */
  | { accepted: false; why: string };

export interface RunIdentity {
  id: string;
  orgId: string;
  snapshotHash: string | null;
  snapshot: PortfolioSnapshot | null;
}

/**
 * `announced` is what the engine said about the result beside it — in the
 * event, or in the envelope of the fetched run. Whatever it states must agree
 * with the result itself.
 */
export function judgeResult(run: RunIdentity, result: unknown,
                            announced: { resultHash?: unknown; solverStatus?: unknown } = {}): ResultVerdict {
  const reject = (why: string): ResultVerdict => ({ accepted: false, why });
  if (!run.snapshot || !run.snapshotHash) return reject('run_has_no_snapshot');
  if (!isPlainObject(result)) return reject('not_a_result');
  if (result.run_id !== run.id) return reject('run_id');
  if (result.org_id !== run.orgId) return reject('org_id');
  if (result.snapshot_hash !== run.snapshotHash) return reject('snapshot_hash');

  const solver = result.solver;
  const status = isPlainObject(solver) ? solver.status : undefined;
  if (typeof status !== 'string' || !(SOLVER_STATUSES as readonly string[]).includes(status)) return reject('solver_status');
  if (announced.solverStatus !== undefined && announced.solverStatus !== status) return reject('solver_status_announced');

  let computed: string;
  try { computed = resultHashOf(result); } catch { return reject('not_canonical'); }
  if (Buffer.byteLength(JSON.stringify(result), 'utf8') > MAX_STORED_RESULT_BYTES) return reject('result_too_large');
  if (result.result_hash !== computed) return reject('result_hash');
  if (announced.resultHash !== undefined && announced.resultHash !== computed) return reject('result_hash_announced');

  const selected = result.selected;
  const none = Array.isArray(selected) && selected.length === 0;

  if (status === 'UNKNOWN' || status === 'MODEL_INVALID') {
    if (!none) return reject('selection_without_solution');
    return { accepted: true, outcome: 'failed', solverStatus: status, reason: status === 'UNKNOWN' ? 'solver_unknown' : 'model_invalid' };
  }
  if (status === 'INFEASIBLE') {
    if (!none) return reject('selection_without_solution');
    if (!Array.isArray(result.diagnostics) || result.diagnostics.length === 0) return reject('diagnostics');
    return { accepted: true, outcome: 'infeasible', solverStatus: 'INFEASIBLE', resultHash: computed };
  }

  const verification = result.verification;
  if (!isPlainObject(verification) || verification.passed !== true) return reject('verification');
  const fault = selectionFault(run.snapshot, selected, result.objective_value);
  if (fault) return reject(`selection_${fault}`);
  if (status === 'OPTIMAL' && result.best_bound !== result.objective_value) return reject('optimal_with_gap');
  return { accepted: true, outcome: 'solved', solverStatus: status as 'OPTIMAL' | 'FEASIBLE', resultHash: computed };
}
