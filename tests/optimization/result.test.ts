import { describe, expect, it } from 'vitest';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import solved from '../fixtures/optimization/portfolio-01.result.json';
import infeasible from '../fixtures/optimization/portfolio-02.infeasible.json';
import { sha256Of } from '@/lib/optimization/canonical';
import { judgeResult, resultHashOf, selectionFault, type RunIdentity } from '@/lib/optimization/result';
import type { PortfolioSnapshot } from '@/lib/optimization/types';

const SNAPSHOT = golden.snapshot as unknown as PortfolioSnapshot;
const RUN: RunIdentity = { id: solved.run_id, orgId: solved.org_id, snapshotHash: golden.snapshot_hash, snapshot: SNAPSHOT };
const RUN_2: RunIdentity = {
  id: infeasible.run_id, orgId: infeasible.org_id, snapshotHash: infeasible.snapshot_hash,
  snapshot: infeasible.snapshot as unknown as PortfolioSnapshot,
};
const RESULT = solved.result as unknown as Record<string, unknown>;
const NO_PLAN = infeasible.result as unknown as Record<string, unknown>;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
/** A result changed by `edit` and hashed again, as a dishonest or broken engine would send it. */
function forged(edit: (r: any) => void, base: Record<string, unknown> = RESULT): Record<string, unknown> {
  const r = clone(base) as any;
  edit(r);
  r.result_hash = resultHashOf(r);
  return r;
}

describe('the result hash', () => {
  it('is the one the engine computed, for a selection and for no plan', () => {
    expect(resultHashOf(RESULT)).toBe(RESULT.result_hash);
    expect(resultHashOf(NO_PLAN)).toBe(NO_PLAN.result_hash);
    expect(sha256Of(infeasible.snapshot)).toBe(infeasible.snapshot_hash);
  });

  it('covers the decision, not the timing or the prose', () => {
    const later = clone(RESULT) as any;
    later.solver.wall_time_ms += 900;
    later.explanation = 'Any text at all.';
    expect(resultHashOf(later)).toBe(RESULT.result_hash);
  });

  it.each([
    ['the selection', (r: any) => { r.selected = ['p_a1', 'p_c3']; }],
    ['the objective', (r: any) => { r.objective_value += 1; }],
    ['the status', (r: any) => { r.solver.status = 'FEASIBLE'; }],
    ['the solver version', (r: any) => { r.solver.version = '9.99'; }],
    ['a reason', (r: any) => { r.not_selected[0].reason = 'displaced'; }],
    ['the budget', (r: any) => { r.budget.slack_minor += 1; }],
    ['the snapshot it is about', (r: any) => { r.snapshot_hash = `sha256:${'0'.repeat(64)}`; }],
  ])('changes with %s', (_name, edit) => {
    const r = clone(RESULT);
    edit(r);
    expect(resultHashOf(r)).not.toBe(RESULT.result_hash);
  });
});

describe('accepting a result', () => {
  it('accepts the engine\'s result for the run it was made for', () => {
    expect(judgeResult(RUN, RESULT)).toEqual({ accepted: true, outcome: 'solved', solverStatus: 'OPTIMAL', resultHash: RESULT.result_hash });
    expect(judgeResult(RUN, RESULT, { resultHash: RESULT.result_hash, solverStatus: 'OPTIMAL' }).accepted).toBe(true);
  });

  it('accepts "no plan" as an outcome, with its diagnostics', () => {
    expect(judgeResult(RUN_2, NO_PLAN)).toEqual({ accepted: true, outcome: 'infeasible', solverStatus: 'INFEASIBLE', resultHash: NO_PLAN.result_hash });
  });

  it('keeps FEASIBLE apart from OPTIMAL', () => {
    const feasible = forged((r) => { r.solver.status = 'FEASIBLE'; r.best_bound = r.objective_value + 500; });
    expect(judgeResult(RUN, feasible)).toMatchObject({ accepted: true, outcome: 'solved', solverStatus: 'FEASIBLE' });
    // a result calling itself optimal while its own bound says otherwise
    const gap = forged((r) => { r.best_bound = r.objective_value + 500; });
    expect(judgeResult(RUN, gap)).toEqual({ accepted: false, why: 'optimal_with_gap' });
  });

  it.each([
    ['UNKNOWN', 'solver_unknown'], ['MODEL_INVALID', 'model_invalid'],
  ])('%s is a failure with a reason, and nothing to show', (status, reason) => {
    const r = forged((x) => {
      x.solver.status = status; x.selected = []; x.not_selected = []; x.objective_value = null; x.best_bound = null; x.verification = null;
    });
    expect(judgeResult(RUN, r)).toEqual({ accepted: true, outcome: 'failed', solverStatus: status, reason });
  });

  // Each of these is well formed and correctly hashed. Only its content is wrong.
  it.each<[string, (r: any) => void, string, RunIdentity?]>([
    ['another run\'s result', (r) => { r.run_id = 'run-other'; }, 'run_id'],
    ['another organization\'s result', (r) => { r.org_id = 'org-other'; }, 'org_id'],
    ['a result for another snapshot', (r) => { r.snapshot_hash = `sha256:${'0'.repeat(64)}`; }, 'snapshot_hash'],
    ['a status that does not exist', (r) => { r.solver.status = 'GOOD_ENOUGH'; }, 'solver_status'],
    ['a selection the engine\'s own verifier refused', (r) => { r.verification.passed = false; }, 'verification'],
    ['a selection with no verification at all', (r) => { r.verification = null; }, 'verification'],
    ['a project that is not a candidate', (r) => { r.selected = ['p_a1', 'p_c3', 'p_run']; }, 'selection_candidates'],
    ['a project listed twice', (r) => { r.selected = ['p_a1', 'p_a1', 'p_c3']; }, 'selection_candidates'],
    ['the mandatory project dropped', (r) => { r.selected = ['p_a1', 'p_d4']; }, 'selection_mandatory'],
    ['a prerequisite dropped', (r) => { r.selected = ['p_b2', 'p_c3']; }, 'selection_dependencies'],
    ['both members of an exclusion group', (r) => { r.selected = ['p_a1', 'p_b2', 'p_c3', 'p_d4']; }, 'selection_exclusions'],
    ['an objective one unit too high', (r) => { r.objective_value += 1; r.best_bound += 1; }, 'selection_objective'],
    ['an objective that is not an integer', (r) => { r.objective_value = '2161500'; }, 'selection_objective'],
    ['a selection beside INFEASIBLE', (r) => { r.solver.status = 'INFEASIBLE'; r.diagnostics = [{ code: 'unclassified' }]; }, 'selection_without_solution'],
    ['INFEASIBLE without diagnostics', (r) => { r.solver.status = 'INFEASIBLE'; r.selected = []; r.diagnostics = null; }, 'diagnostics'],
  ])('rejects %s', (_name, edit, why, run = RUN) => {
    expect(judgeResult(run, forged(edit))).toEqual({ accepted: false, why });
  });

  it('rejects a selection over the budget, and one over the count', () => {
    const tight: RunIdentity = { ...RUN, snapshot: { ...SNAPSHOT, budget_cap_minor: 2185499999 } };   // one halala short
    expect(judgeResult({ ...tight, snapshotHash: RESULT.snapshot_hash as string }, RESULT)).toEqual({ accepted: false, why: 'selection_budget' });
    const few: RunIdentity = { ...RUN, snapshot: { ...SNAPSHOT, constraints: { ...SNAPSHOT.constraints, max_selected: 2 } } };
    expect(judgeResult(few, RESULT)).toEqual({ accepted: false, why: 'selection_max_selected' });
  });

  it('rejects a result that was changed after it was hashed', () => {
    const tampered = clone(RESULT) as any;
    tampered.selected = ['p_a1', 'p_c3'];
    expect(judgeResult(RUN, tampered)).toEqual({ accepted: false, why: 'result_hash' });
    const float = clone(RESULT) as any;
    float.objective_value = 2161500.5;
    expect(judgeResult(RUN, float)).toEqual({ accepted: false, why: 'not_canonical' });
  });

  it('rejects a result that is not the one announced', () => {
    expect(judgeResult(RUN, RESULT, { resultHash: `sha256:${'1'.repeat(64)}` })).toEqual({ accepted: false, why: 'result_hash_announced' });
    expect(judgeResult(RUN, RESULT, { solverStatus: 'FEASIBLE' })).toEqual({ accepted: false, why: 'solver_status_announced' });
  });

  it.each([null, undefined, 'OPTIMAL', [RESULT], 5])('rejects %j as a result', (value) => {
    expect(judgeResult(RUN, value)).toEqual({ accepted: false, why: 'not_a_result' });
  });

  it('rejects everything for a run that has no frozen snapshot', () => {
    expect(judgeResult({ ...RUN, snapshot: null }, RESULT)).toEqual({ accepted: false, why: 'run_has_no_snapshot' });
    expect(judgeResult({ ...RUN, snapshotHash: null }, RESULT)).toEqual({ accepted: false, why: 'run_has_no_snapshot' });
  });
});

describe('checking a selection against the snapshot', () => {
  it('holds for the engine\'s selection and for the mandatory project alone', () => {
    expect(selectionFault(SNAPSHOT, RESULT.selected, RESULT.objective_value)).toBeNull();
    expect(selectionFault(SNAPSHOT, ['p_c3'], 558000)).toBeNull();
  });

  it('treats a prerequisite that is a commitment as met', () => {
    // p_b2 needs p_a1 (a candidate) and p_run (a commitment); with room for all three
    const roomy = { ...SNAPSHOT, budget_cap_minor: 3000000000 };
    expect(selectionFault(roomy, ['p_a1', 'p_b2', 'p_c3'], 767000 + 687500 + 558000)).toBeNull();
    expect(selectionFault(roomy, ['p_b2', 'p_c3'], 687500 + 558000)).toBe('dependencies');
    expect(selectionFault(SNAPSHOT, ['p_a1', 'p_b2', 'p_c3'], 767000 + 687500 + 558000)).toBe('budget');
  });
});
