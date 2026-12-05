import { describe, expect, it } from 'vitest';
import input from '../fixtures/optimization/portfolio-01.input.json';
import infeasible from '../fixtures/optimization/portfolio-02.infeasible.json';
import solved from '../fixtures/optimization/portfolio-01.result.json';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import { createProfile } from '@/lib/optimization/profiles';
import { assessReadiness } from '@/lib/optimization/readiness';
import type { SnapshotProject } from '@/lib/optimization/snapshot';
import {
  BLOCKER_CODES, INPUT_ERROR_CODES, RUN_STATUSES, SCORE_DIMENSIONS,
  type OptimizationRun, type PortfolioSnapshot, type RunStatus,
} from '@/lib/optimization/types';
import {
  actionsFor, amountText, blockerSentence, candidateValue, canAct, engineNotice, profileFromForm, unlistedBlockers, CHECK_LABEL, costOf, compareRuns, diagnosticSentence, emptyForm, errorSentence, familyOf,
  failureSentence, filterRuns, fixLink, formFromInputs, incompleteFor, INPUT_ERROR_SENTENCE, inputsFromForm, noResponse,
  NO_FILTER, readResult, reasonSentence, SILENCE_MARGIN_S, SOLVER_BANNER, STATE_MESSAGE, type L,
} from '@/lib/optimization/view';

const snapshot = golden.snapshot as unknown as PortfolioSnapshot;
const projects = input.projects as unknown as SnapshotProject[];
const num = (n: number) => String(n);
const money = (n: number) => `${n / 100} SAR`;
const nameOf = (id: string) => `<${id}>`;
const said = (s: L) => { expect(s.ar.trim()).not.toBe(''); expect(s.en.trim()).not.toBe(''); return s; };

const run = (over: Partial<Record<keyof OptimizationRun, unknown>> = {}) => ({
  id: 'run-golden-01', orgId: 'org-fixture', status: 'awaiting_approval', solverStatus: 'OPTIMAL',
  snapshot, result: solved.result, createdAt: '2026-12-01T00:00:00Z', requestedAt: '2026-12-01T00:00:00Z', requestedBy: 'director',
  ...over,
}) as unknown as OptimizationRun;

describe('what the result says', () => {
  it('calls only OPTIMAL optimal, and only for this model', () => {
    expect(SOLVER_BANNER.OPTIMAL.title.en).toBe('Proven optimal for this model');
    expect(SOLVER_BANNER.OPTIMAL.title.ar).toContain('لهذا النموذج');
    expect(SOLVER_BANNER.FEASIBLE.title.en).toContain('not proven optimal');
    expect(SOLVER_BANNER.FEASIBLE.title.ar).toContain('لم يثبت');
    expect(SOLVER_BANNER.FEASIBLE.tone).not.toBe('ok');
  });

  it('reads every number from the result', () => {
    const r = readResult(run());
    expect(r).toMatchObject({
      kind: 'solved', solverStatus: 'OPTIMAL', objectiveValue: 2161500, maxAttainable: 2849000,
      selected: ['p_a1', 'p_c3', 'p_d4'], notSelected: [{ projectId: 'p_b2', reason: 'mutually_exclusive', with: 'p_d4' }],
      budget: { cap: 2500000000, committed: 1020500000, selected: 1165000000, slack: 314500000 }, explanation: null,
    });
  });

  const withResult: RunStatus[] = ['awaiting_approval', 'approved', 'applied', 'rejected', 'expired'];
  it.each(RUN_STATUSES.map(s => [s]))('draws a selection for a %s run only if that state may show one', (status) => {
    expect(readResult(run({ status }))?.kind === 'solved').toBe(withResult.includes(status));
  });

  it('draws nothing when the result does not carry the status the run does', () => {
    expect(readResult(run({ solverStatus: 'FEASIBLE' }))).toBeNull();
    expect(readResult(run({ result: null }))).toBeNull();
    expect(readResult(run({ result: { ...solved.result, solver: undefined } }))).toBeNull();
  });

  it('shows an infeasible run its diagnostics and no selection', () => {
    const r = readResult(run({ status: 'infeasible', solverStatus: 'INFEASIBLE', result: infeasible.result }));
    expect(r?.kind).toBe('infeasible');
    if (r?.kind !== 'infeasible') return;
    expect(r.diagnostics.length).toBeGreaterThan(0);
    for (const d of r.diagnostics) said(diagnosticSentence(d, nameOf, money, num));
    expect(r).not.toHaveProperty('selected');
  });

  it('has a sentence for each diagnostic, and never invents a cause for an unknown one', () => {
    const over = diagnosticSentence({ code: 'mandatory_exceeds_budget', projects: ['a'], required_minor: 500, available_minor: 300, shortfall_minor: 200 }, nameOf, money, num);
    expect(over.en).toContain('<a>');
    expect(over.en).toContain('short by 2 SAR');
    said(diagnosticSentence({ code: 'mandatory_conflict', projects: ['a', 'b'] }, nameOf, money, num));
    expect(diagnosticSentence({ code: 'max_selected_too_low', required: 3, max_selected: 2 }, nameOf, money, num).en).toContain('3');
    expect(diagnosticSentence({ code: 'something_new' }, nameOf, money, num))
      .toEqual(diagnosticSentence({ code: 'unclassified' }, nameOf, money, num));
  });

  it('has one fixed sentence for each reason, and "not computed" for anything else', () => {
    const of = (n: Parameters<typeof reasonSentence>[0]) => said(reasonSentence(n, nameOf, num)).en;
    expect(of({ projectId: 'x', reason: 'blocked_by_dependency' })).toContain('Depends on');
    expect(of({ projectId: 'x', reason: 'mutually_exclusive', with: 'y' })).toContain('<y>');
    expect(of({ projectId: 'x', reason: 'does_not_fit' })).toContain('Does not fit');
    expect(of({ projectId: 'x', reason: 'displaced', objectiveIfForced: 42 })).toContain('42');
    expect(of({ projectId: 'x', reason: 'displaced', objectiveIfForced: null })).toBe('No feasible plan includes it.');
    expect(of({ projectId: 'x', reason: 'not_evaluated' })).toBe('Reason not computed.');
    expect(of({ projectId: 'x', reason: 'because_I_say_so' })).toBe('Reason not computed.');
  });

  it('never puts a currency or a percentage on an objective', () => {
    const s = reasonSentence({ projectId: 'x', reason: 'displaced', objectiveIfForced: 2000000 }, nameOf, num);
    expect(`${s.ar} ${s.en}`).not.toMatch(/SAR|ر\.س|%/);
  });

  it('has a label for every check the engine runs', () => {
    for (const c of solved.result.verification.checks) said(CHECK_LABEL[c.name]);
  });
});

describe('words for every code', () => {
  it('covers every state, blocker, input error and failure', () => {
    for (const s of RUN_STATUSES) said(STATE_MESSAGE[s]);
    for (const code of BLOCKER_CODES) {
      said(blockerSentence({ code, projectId: 'p', projectIds: ['p'], dependsOn: 'q', dimension: 'overall', currency: 'USD', limit: 'candidates', value: 2, max: 1, committedMinor: 2, capMinor: 1 }, nameOf, money, num));
    }
    for (const code of INPUT_ERROR_CODES) said(INPUT_ERROR_SENTENCE[code]);
    for (const reason of ['solver_unavailable', 'verification_failed', 'model_invalid', 'solver_unknown', 'snapshot_rejected', 'result_rejected', 'internal', undefined]) {
      said(failureSentence(reason));
    }
    said(errorSentence('anything_else'));
    said(errorSentence(null));
    expect(errorSentence('engine_unreachable').en).toContain('No change has been confirmed');
  });

  it('points a blocker at the page that fixes it', () => {
    expect(fixLink('projects/p_a1/budget')).toBe('/projects/p_a1');
    expect(fixLink('projects')).toBe('/projects');
    expect(fixLink('inputs/budgetCapMinor')).toBeNull();
  });
});

describe('what may be done', () => {
  it('lets directors act and everyone else only look', () => {
    expect(['org_admin', 'pmo_director'].every(canAct)).toBe(true);
    expect(['platform_admin', 'consultant', 'project_manager', 'client_executive', undefined].some(canAct)).toBe(false);
  });

  it('offers approval only at the gate, apply only after it, and nothing that changes an applied run', () => {
    for (const status of RUN_STATUSES) {
      const actions = actionsFor({ status });
      expect(actions.includes('approve')).toBe(status === 'awaiting_approval');
      expect(actions.includes('apply')).toBe(status === 'approved');
    }
    expect(actionsFor({ status: 'applied' })).toEqual([]);
    expect(actionsFor({ status: 'validating' })).toEqual(['resend', 'check', 'cancel']);
  });

  it('offers no second decision while one is on its way', () => {
    expect(actionsFor({ status: 'awaiting_approval', pendingDecision: {} as never })).toEqual(['check']);
  });

  it('reports silence only for a run in flight, past its time limit and the margin', () => {
    const at = Date.parse('2026-12-01T00:00:00Z');
    const limit = (snapshot.solver.time_limit_s + SILENCE_MARGIN_S) * 1000;
    expect(noResponse(run({ status: 'queued' }), new Date(at + limit))).toBe(false);
    expect(noResponse(run({ status: 'queued' }), new Date(at + limit + 1))).toBe(true);
    expect(noResponse(run({ status: 'awaiting_approval' }), new Date(at + 10 * limit))).toBe(false);
  });
});

describe('the form', () => {
  const filled = {
    ...emptyForm(), capMillions: '25', mode: 'weighted_dimensions' as const,
    weights: { strategic_alignment: 40, business_value: 25, risk_reduction: 20, innovation_impact: 15 },
    mandatory: ['p_c3'], groups: [['p_d4', 'p_b2']], timeLimitS: '30',
  };

  it('builds the golden snapshot from what is typed', () => {
    const r = assessReadiness(projects, inputsFromForm(filled));
    expect(r.status).toBe('ready');
    if (r.status === 'ready') expect(r.snapshotHash).toBe(golden.snapshot_hash);
  });

  it('converts millions exactly, and sends no cap it was not given', () => {
    expect(inputsFromForm({ ...emptyForm(), capMillions: '4.35' }).budgetCapMinor).toBe(435000000);
    for (const capMillions of ['', 'abc', '-1']) expect(inputsFromForm({ ...emptyForm(), capMillions })).not.toHaveProperty('budgetCapMinor');
  });

  it('defaults nothing a person typed wrongly: the server is left to refuse it', () => {
    const inputs = inputsFromForm({ ...emptyForm(), capMillions: '25', maxSelected: 'two', timeLimitS: '' });
    expect(inputs).toMatchObject({ maxSelected: 'two', timeLimitS: 0 });
    const r = assessReadiness(projects, inputs);
    expect(r.report.inputErrors.map(e => e.code)).toEqual(['invalid_max_selected', 'invalid_time_limit']);
  });

  it('never makes mandatory a project that is left out', () => {
    expect(inputsFromForm({ ...filled, leftOut: ['p_c3'] }).mandatory).toEqual([]);
  });

  it('reads saved inputs back as they were', () => {
    const saved = inputsFromForm(filled);
    expect(inputsFromForm(formFromInputs(saved))).toEqual(saved);
    expect(formFromInputs(input.inputs).capMillions).toBe('25');
    expect(formFromInputs(null)).toEqual(emptyForm());
  });

  it('names the projects a profile cannot weigh', () => {
    const planned = projects.filter(p => ['p_a1', 'p_d4'].includes(p.id)) as { id: string; strategicScore?: object }[];
    expect(incompleteFor(planned, ['strategic_alignment'])).toEqual([]);
    expect(incompleteFor(planned, ['resource_efficiency'])).toEqual(['p_a1']);
    expect(incompleteFor(planned, SCORE_DIMENSIONS)).toEqual(['p_a1', 'p_d4']);
  });
});

describe('history and scenarios', () => {
  const runs = [
    run({ id: 'a', createdAt: '2026-12-01T00:00:00Z' }),
    run({ id: 'b', parentRunId: 'a', status: 'infeasible', solverStatus: 'INFEASIBLE', result: infeasible.result, createdAt: '2026-12-02T00:00:00Z' }),
    run({ id: 'c', parentRunId: 'b', createdAt: '2026-12-03T00:00:00Z', requestedBy: 'admin',
      result: { ...solved.result, selected: ['p_a1', 'p_b2', 'p_c3'] } }),
    run({ id: 'd', status: 'failed', createdAt: '2026-12-04T00:00:00Z' }),
  ];

  it('filters without hiding anything it was not asked to', () => {
    expect(filterRuns(runs, NO_FILTER)).toHaveLength(4);
    expect(filterRuns(runs, { ...NO_FILTER, status: 'failed' }).map(r => r.id)).toEqual(['d']);
    expect(filterRuns(runs, { ...NO_FILTER, requestedBy: 'admin' }).map(r => r.id)).toEqual(['c']);
    expect(filterRuns(runs, { ...NO_FILTER, parentRunId: 'a' }).map(r => r.id)).toEqual(['a', 'b']);
    expect(filterRuns(runs, { ...NO_FILTER, from: '2026-12-03' }).map(r => r.id)).toEqual(['c', 'd']);
    expect(filterRuns(runs, { ...NO_FILTER, solverStatus: 'INFEASIBLE' }).map(r => r.id)).toEqual(['b']);
  });

  it('gathers a family from any of its members, and survives a loop', () => {
    for (const id of ['a', 'b', 'c']) expect(familyOf(runs, id).map(r => r.id)).toEqual(['a', 'b', 'c']);
    expect(familyOf(runs, 'd').map(r => r.id)).toEqual(['d']);
    const loop = [run({ id: 'x', parentRunId: 'y' }), run({ id: 'y', parentRunId: 'x' })];
    expect(familyOf(loop, 'x').length).toBeGreaterThan(0);
  });

  it('compares solved runs only, lists the rest, and marks what differs', () => {
    const c = compareRuns(familyOf(runs, 'a'));
    expect(c.columns.map(x => x.run.id)).toEqual(['a', 'c']);
    expect(c.others.map(r => r.id)).toEqual(['b']);
    const row = (id: string) => c.rows.find(r => r.projectId === id)!;
    expect(row('p_a1')).toMatchObject({ places: ['selected', 'selected'], differs: false, ref: 'PRJ-001' });
    expect(row('p_b2')).toMatchObject({ places: ['not_selected', 'selected'], differs: true });
    expect(row('p_d4')).toMatchObject({ places: ['selected', 'not_selected'], differs: true });
  });
});

describe('per project', () => {
  it('values add up to the objective of the selection, and costs come from the snapshot', () => {
    const r = readResult(run());
    if (r?.kind !== 'solved') throw new Error('expected a selection');
    expect(r.selected.reduce((sum, id) => sum + (candidateValue(snapshot, id) ?? NaN), 0)).toBe(r.objectiveValue);
    expect(costOf(snapshot, 'p_a1')).toBe(435000000);
    expect(costOf(snapshot, 'p_run')).toBe(620000000);
    expect(costOf(snapshot, 'nobody')).toBeNull();
    expect(candidateValue(snapshot, 'p_run')).toBeNull();           // a commitment adds nothing to the objective
  });
});

describe('a weight profile', () => {
  const typed = { name: 'p', currency: 'SAR', mode: 'overall_only' as const, weights: {}, maxSelected: '', timeLimitS: '20' };
  /** as it reaches the server */
  const sent = (over: Partial<Parameters<typeof profileFromForm>[0]>) =>
    JSON.parse(JSON.stringify(profileFromForm({ ...typed, ...over }))) as Record<string, unknown>;

  it('means "no limit" only when the maximum is left empty', () => {
    expect(sent({}).maxSelected).toBeNull();
    expect(sent({ maxSelected: ' 3 ' }).maxSelected).toBe(3);
    for (const maxSelected of ['\u0663', 'three', '3,0']) expect(sent({ maxSelected }).maxSelected).toBe(maxSelected);
  });

  it('is refused by the server when a number cannot be read', async () => {
    // refused while the body is read: nothing is reached that would need the database
    const refusal = async (body: unknown) => createProfile({} as never, {} as never, body);
    expect(await refusal(sent({ maxSelected: '\u0663' }))).toMatchObject({ status: 400, body: { field: 'maxSelected' } });
    expect(await refusal(sent({ timeLimitS: '' }))).toMatchObject({ status: 400, body: { field: 'timeLimitS' } });
    expect(await refusal(sent({ mode: 'weighted_dimensions' as never, weights: { business_value: 'x' } })))
      .toMatchObject({ status: 400, body: { field: 'objective' } });
  });

  it('weighs only the dimensions that were given a weight', () => {
    expect(sent({ mode: 'weighted_dimensions' as never, weights: { business_value: '40', risk_reduction: ' ' } }).objective)
      .toEqual({ mode: 'weighted_dimensions', weights: { business_value: 40 } });
  });
});

describe('what a person is told', () => {
  it('writes amounts out, so that different amounts do not read the same', () => {
    expect(amountText(1_024_000_000, 'en')).toBe('10,240,000');
    expect(amountText(1_020_000_000, 'en')).toBe('10,200,000');
    expect(amountText(105, 'en')).toBe('1.05');
    expect(amountText(1_024_000_000, 'ar')).toMatch(/^10\D240\D000$/);
  });

  it('says so whenever the engine did not answer for a run', () => {
    for (const state of ['unreachable', 'unknown_run', 'bad_response', 'not_configured']) said(engineNotice(state)!);
    for (const state of ['ok', 'not_needed', undefined]) expect(engineNotice(state)).toBeNull();
  });

  it('counts the blockers a long list leaves out', () => {
    expect(unlistedBlockers(500, 900, num)!.en).toContain('400');
    for (const total of [undefined, 0, 3]) expect(unlistedBlockers(3, total, num)).toBeNull();
  });

  it('words an ended session the same however the API names it', () => {
    expect(errorSentence('unauthenticated')).toEqual(errorSentence('unauthorized'));
    expect(errorSentence('unauthenticated')).not.toEqual(errorSentence('anything_else'));
  });
});
