import { describe, expect, it } from 'vitest';
import input from '../fixtures/optimization/portfolio-01.input.json';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import { canonicalJson } from '@/lib/optimization/canonical';
import {
  MAX_CANDIDATES, MAX_COMMITMENTS, MAX_SNAPSHOT_BYTES, MAX_TEXT_LENGTH, MAX_WEIGHT,
} from '@/lib/optimization/limits';
import {
  RUN_INPUT_FIELDS, assessReadiness, blockerPath, parseRunInputs, type Readiness,
} from '@/lib/optimization/readiness';
import type { SnapshotProject } from '@/lib/optimization/snapshot';
import { BLOCKER_CODES, INPUT_ERROR_CODES, type BlockerCode, type InputErrorCode } from '@/lib/optimization/types';

const PROJECTS = input.projects as unknown as SnapshotProject[];
const BODY = input.inputs as Record<string, unknown>;

const SCORES = { overall: 50, strategicAlignment: 50, businessValue: 50, riskReduction: 50, innovationImpact: 50 };
const scored = (id: string, patch: Partial<SnapshotProject> = {}): SnapshotProject =>
  ({ id, ref: id.toUpperCase(), status: 'planned', budget: 1, strategicScore: SCORES, ...patch });
const running = (id: string, patch: Partial<SnapshotProject> = {}): SnapshotProject =>
  ({ id, ref: id.toUpperCase(), status: 'active', budget: 1, ...patch });
const body = (patch: Record<string, unknown> = {}) => ({ ...BODY, mandatory: [], mutuallyExclusive: [], ...patch });

function blocked(r: Readiness) {
  expect(r.status).toBe('blocked');
  expect(r.report.status).toBe('blocked');
  // Nothing that could be sent exists: no snapshot, no hash, in the result or in the report.
  expect('snapshot' in r).toBe(false);
  expect('snapshotHash' in r).toBe(false);
  expect(r.report.snapshotHash).toBeNull();
  expect(JSON.stringify(r)).not.toContain('schema_version');
  return r.report;
}

// ── ready ─────────────────────────────────────────────────────────────────────
describe('a request that can run', () => {
  it('is ready, with the frozen snapshot and its hash', () => {
    const r = assessReadiness(PROJECTS, BODY);
    if (r.status !== 'ready') throw new Error(JSON.stringify(r.report));
    expect(r.snapshot).toEqual(golden.snapshot);
    expect(canonicalJson(r.snapshot)).toBe(golden.canonical);
    expect(r.snapshotHash).toBe(golden.snapshot_hash);
    expect(r.report).toEqual({
      status: 'ready',
      inputErrors: [],
      blockers: [],
      portfolio: {
        candidates: 4, commitments: 3, leftOut: 0, ignored: 4,
        currency: 'SAR', capMinor: 2500000000,
        committedMinor: 1020500000, availableMinor: 1479500000, candidatesMinor: 2415000000,
      },
      snapshotHash: golden.snapshot_hash,
    });
  });

  it('does not put the snapshot in what the browser is shown', () => {
    const r = assessReadiness(PROJECTS, BODY);
    expect(Object.keys(r.report).sort()).toEqual(['blockers', 'inputErrors', 'portfolio', 'snapshotHash', 'status']);
    expect(JSON.stringify(r.report)).not.toContain('cost_minor');
  });

  it('gives the same verdict whatever order the projects were read in', () => {
    const first = assessReadiness(PROJECTS, BODY).report;
    expect(assessReadiness(PROJECTS.slice().reverse(), BODY).report).toEqual(first);
  });

  it('does not change what it was given', () => {
    const before = JSON.stringify({ PROJECTS, BODY });
    assessReadiness(PROJECTS, BODY);
    assessReadiness(PROJECTS, { ...BODY, mandatory: 'p_c3' });
    expect(JSON.stringify({ PROJECTS, BODY })).toBe(before);
  });

  it('counts a project that was left out, and the amounts follow', () => {
    const r = assessReadiness(PROJECTS, { ...BODY, leftOut: ['p_d4'], mutuallyExclusive: [] });
    if (r.status !== 'ready') throw new Error(JSON.stringify(r.report));
    expect(r.report.portfolio).toMatchObject({ candidates: 3, leftOut: 1, candidatesMinor: 2415000000 - 700000000 });
    expect(r.snapshot.candidates.map(c => c.project_id)).toEqual(['p_a1', 'p_b2', 'p_c3']);
    expect(r.snapshotHash).not.toBe(golden.snapshot_hash);
  });
});

// ── one fixture per blocker code ──────────────────────────────────────────────
type BlockerCase = {
  code: BlockerCode;
  name: string;
  projects: SnapshotProject[];
  body?: Record<string, unknown>;
  expected: Record<string, unknown>[];
};

const LONG = 'x'.repeat(MAX_TEXT_LENGTH + 1);
const many = (n: number, make: (id: string) => SnapshotProject) =>
  Array.from({ length: n }, (_, i) => make(`p${String(i).padStart(5, '0')}`));

const BLOCKERS: BlockerCase[] = [
  { code: 'missing_budget', name: 'a candidate without a budget, a commitment with a negative one',
    projects: [scored('a', { budget: undefined }), scored('b'), running('c', { budget: -1 })],
    expected: [
      { code: 'missing_budget', projectId: 'a', ref: 'A', path: 'projects/a/budget' },
      { code: 'missing_budget', projectId: 'c', ref: 'C', path: 'projects/c/budget' },
    ] },
  { code: 'missing_score', name: 'a weighted dimension absent on a candidate',
    projects: [scored('a', { strategicScore: { overall: 50, strategicAlignment: 50, riskReduction: 50, innovationImpact: 50 } as never })],
    expected: [{ code: 'missing_score', projectId: 'a', ref: 'A', dimension: 'business_value', path: 'projects/a/strategicScore/businessValue' }] },
  { code: 'score_out_of_range', name: 'a score above 100',
    projects: [scored('a', { strategicScore: { ...SCORES, riskReduction: 100.5 } })],
    expected: [{ code: 'score_out_of_range', projectId: 'a', ref: 'A', dimension: 'risk_reduction', path: 'projects/a/strategicScore/riskReduction' }] },
  { code: 'unknown_dependency', name: 'a dependency that matches no project',
    projects: [scored('a', { dependencies: ['nowhere'] })],
    expected: [{ code: 'unknown_dependency', projectId: 'a', ref: 'A', dependsOn: 'nowhere', path: 'projects/a/dependencies/nowhere' }] },
  { code: 'dependency_unavailable', name: 'a dependency on a cancelled project',
    projects: [scored('a', { dependencies: ['x'] }), { id: 'x', ref: 'X', status: 'cancelled' }],
    expected: [{ code: 'dependency_unavailable', projectId: 'a', ref: 'A', dependsOn: 'x', path: 'projects/a/dependencies/x' }] },
  { code: 'dependency_outside_snapshot', name: 'a dependency on a planned project left out of this run',
    projects: [scored('a', { dependencies: ['b'] }), scored('b')],
    body: { leftOut: ['b'] },
    expected: [{ code: 'dependency_outside_snapshot', projectId: 'a', ref: 'A', dependsOn: 'b', path: 'projects/a/dependencies/b' }] },
  { code: 'dependency_cycle', name: 'three candidates in a circle',
    projects: [scored('a', { dependencies: ['b'] }), scored('b', { dependencies: ['c'] }), scored('c', { dependencies: ['a'] })],
    expected: [{ code: 'dependency_cycle', projectIds: ['a', 'b', 'c'], path: 'projects/a/dependencies' }] },
  { code: 'mixed_currency', name: 'a project in another currency',
    projects: [scored('a', { budgetCurrency: 'USD' }), scored('b', { budgetCurrency: 'SAR' })],
    expected: [{ code: 'mixed_currency', projectId: 'a', ref: 'A', currency: 'USD', path: 'projects/a/budgetCurrency' }] },
  { code: 'no_candidates', name: 'nothing planned',
    projects: [running('c'), { id: 'd', ref: 'D', status: 'completed', budget: 1 }],
    expected: [{ code: 'no_candidates', path: 'projects' }] },
  { code: 'commitments_exceed_cap', name: 'commitments one halala above the cap',
    projects: [scored('a'), running('c', { budget: 20 }), running('d', { status: 'delayed', budget: 5.00000001 })],
    expected: [{ code: 'commitments_exceed_cap', committedMinor: 2500000001, capMinor: 2500000000, path: 'inputs/budgetCapMinor' }] },
  { code: 'cost_overflow', name: 'an amount beyond the safe range',
    projects: [scored('a', { budget: 1e12 })],
    expected: [{ code: 'cost_overflow', projectId: 'a', ref: 'A', path: 'projects/a/budget' }] },
  { code: 'cost_overflow', name: 'a total beyond the safe range',
    projects: [scored('a', { budget: 45000000 }), scored('b', { budget: 45000000 }), scored('c', { budget: 45000000 })],
    body: { budgetCapMinor: Number.MAX_SAFE_INTEGER },
    expected: [{ code: 'cost_overflow', path: 'projects' }] },
  { code: 'exceeds_limits', name: 'one candidate more than the engine takes',
    projects: many(MAX_CANDIDATES + 1, id => scored(id, { budget: 0.001 })),
    expected: [{ code: 'exceeds_limits', limit: 'candidates', value: MAX_CANDIDATES + 1, max: MAX_CANDIDATES, path: 'projects' }] },
  { code: 'exceeds_limits', name: 'one commitment more than the engine takes',
    projects: [scored('a'), ...many(MAX_COMMITMENTS + 1, id => running(id, { budget: 0.001 }))],
    expected: [{ code: 'exceeds_limits', limit: 'commitments', value: MAX_COMMITMENTS + 1, max: MAX_COMMITMENTS, path: 'projects' }] },
  { code: 'exceeds_limits', name: 'a ref one character too long',
    projects: [scored('a', { ref: LONG }), scored('b', { ref: 'x'.repeat(MAX_TEXT_LENGTH) })],
    expected: [{ code: 'exceeds_limits', limit: 'reference_length', projectId: 'a', ref: LONG, value: MAX_TEXT_LENGTH + 1, max: MAX_TEXT_LENGTH, path: 'projects/a/ref' }] },
];

describe('what blocks a run', () => {
  it.each(BLOCKERS.map(c => [c.code, c.name, c] as const))('%s: %s', (_code, _name, c) => {
    const report = blocked(assessReadiness(c.projects, body(c.body)));
    expect(report.blockers).toEqual(c.expected);
    expect(report.inputErrors).toEqual([]);
  });

  it('exceeds_limits: a snapshot larger than the engine accepts, counted in bytes', () => {
    // Within every other limit. An Arabic letter is one character and two bytes.
    const ref = 'م'.repeat(MAX_TEXT_LENGTH);
    const projects = [scored('a'), ...many(MAX_COMMITMENTS, id => running(id.padEnd(MAX_TEXT_LENGTH / 2, '0'), { ref, budget: 0.001 }))];
    const report = blocked(assessReadiness(projects, body({ budgetCapMinor: 10 ** 12 })));
    expect(report.blockers).toHaveLength(1);
    expect(report.blockers[0]).toMatchObject({ code: 'exceeds_limits', limit: 'snapshot_bytes', max: MAX_SNAPSHOT_BYTES, path: 'projects' });
    expect(report.blockers[0].value).toBeGreaterThan(MAX_SNAPSHOT_BYTES);
    // the same projects with one-byte refs fit: the count is bytes, not characters
    const ascii = projects.map(p => ({ ...p, ref: 'm'.repeat(MAX_TEXT_LENGTH) }));
    expect(assessReadiness(ascii, body({ budgetCapMinor: 10 ** 12 })).status).toBe('ready');
  });

  it('has a fixture for every blocker code, and no code the contract does not list', () => {
    expect(Array.from(new Set(BLOCKERS.map(c => c.code))).sort()).toEqual([...BLOCKER_CODES].sort());
    BLOCKERS.forEach(c => c.expected.forEach(b => expect(BLOCKER_CODES).toContain(b.code)));
  });

  it('exactly at each limit is ready', () => {
    expect(assessReadiness(many(MAX_CANDIDATES, id => scored(id, { budget: 0.001 })), body()).status).toBe('ready');
    const weights = { objective: { mode: 'weighted_dimensions', weights: { business_value: MAX_WEIGHT } } };
    expect(assessReadiness([scored('a')], body({ ...weights, maxSelected: MAX_CANDIDATES })).status).toBe('ready');
  });

  it('reports everything at once: what was set and what the data holds', () => {
    const report = blocked(assessReadiness(
      [scored('b', { budget: undefined }), scored('a', { dependencies: ['nowhere'] }), scored('c', { strategicScore: { overall: 1 } as never })],
      body({ timeLimitS: 0, mandatory: ['zzz'] })));
    expect(report.inputErrors.map(e => e.code)).toEqual(['unknown_mandatory', 'invalid_time_limit']);
    expect(report.blockers.map(b => b.code)).toEqual(
      ['missing_budget', 'missing_score', 'missing_score', 'missing_score', 'missing_score', 'unknown_dependency']);
  });

  it('gives no amount it cannot state exactly', () => {
    const report = blocked(assessReadiness([scored('a', { budget: undefined }), running('c', { budget: undefined })], body()));
    expect(report.portfolio).toMatchObject({ committedMinor: null, availableMinor: null, candidatesMinor: null });
    const over = blocked(assessReadiness([scored('a'), running('c', { budget: 30 })], body()));
    expect(over.portfolio).toMatchObject({ committedMinor: 3000000000, availableMinor: null });
  });

  it('carries no names', () => {
    const named = [scored('a', { budget: undefined }), scored('b')]
      .map(p => ({ ...p, name: { ar: 'سري', en: 'SECRET-NAME' }, clientName: 'SECRET-CLIENT' })) as SnapshotProject[];
    expect(JSON.stringify(blocked(assessReadiness(named, body())))).not.toContain('SECRET');
  });
});

describe('where a blocker points', () => {
  it('names a field for every code', () => {
    BLOCKER_CODES.forEach((code) => {
      const path = blockerPath({ code, projectId: 'p1', projectIds: ['p1'], dimension: 'overall', dependsOn: 'p2' });
      expect(path).toMatch(/^(projects|inputs)(\/[^/]+)*$/);
    });
  });
});

// ── what the director set ─────────────────────────────────────────────────────
type InputCase = [name: string, code: InputErrorCode, request: unknown, expected: Record<string, unknown>];
const two = [scored('a'), scored('b')];

const INPUTS: InputCase[] = [
  ['something that is not an object', 'invalid_request', [BODY], { path: 'inputs' }],
  ['no body at all', 'invalid_request', null, { path: 'inputs' }],
  ['a field this model does not know', 'unknown_field', body({ note: 'x', explain: true }), { ids: ['explain', 'note'], path: 'inputs' }],
  ['an organization named in the request', 'unknown_field', body({ orgId: 'another-org' }), { ids: ['orgId'], path: 'inputs' }],
  ['no currency', 'invalid_currency', body({ currency: undefined }), { path: 'inputs/currency' }],
  ['a currency that is not supported', 'invalid_currency', body({ currency: 'KWD' }), { path: 'inputs/currency' }],
  ['a currency that is not text', 'invalid_currency', body({ currency: 682 }), { path: 'inputs/currency' }],
  ['a cap sent as text', 'invalid_budget_cap', body({ budgetCapMinor: '2500000000' }), { path: 'inputs/budgetCapMinor' }],
  ['a cap in millions, not minor units', 'invalid_budget_cap', body({ budgetCapMinor: 25.5 }), { path: 'inputs/budgetCapMinor' }],
  ['a negative cap', 'invalid_budget_cap', body({ budgetCapMinor: -1 }), { path: 'inputs/budgetCapMinor' }],
  ['no cap', 'invalid_budget_cap', body({ budgetCapMinor: undefined }), { path: 'inputs/budgetCapMinor' }],
  ['no objective', 'invalid_objective', body({ objective: undefined }), { path: 'inputs/objective' }],
  ['an objective with a field of its own', 'invalid_objective', body({ objective: { mode: 'overall_only', boost: ['a'] } }), { path: 'inputs/objective' }],
  ['weights beside overall_only', 'invalid_objective', body({ objective: { mode: 'overall_only', weights: { business_value: 1 } } }), { path: 'inputs/objective' }],
  ['weights that are a list', 'invalid_objective', body({ objective: { mode: 'weighted_dimensions', weights: [40, 25] } }), { path: 'inputs/objective' }],
  ['a weight sent as text', 'invalid_objective', body({ objective: { mode: 'weighted_dimensions', weights: { business_value: '25' } } }), { path: 'inputs/objective' }],
  ['a zero weight', 'invalid_objective', body({ objective: { mode: 'weighted_dimensions', weights: { business_value: 0 } } }), { path: 'inputs/objective' }],
  ['a weight above what the engine takes', 'invalid_objective', body({ objective: { mode: 'weighted_dimensions', weights: { business_value: MAX_WEIGHT + 1 } } }), { path: 'inputs/objective' }],
  ['a weight on an unknown dimension', 'invalid_objective', body({ objective: { mode: 'weighted_dimensions', weights: { charisma: 5 } } }), { path: 'inputs/objective' }],
  ['mandatory that is not a list', 'invalid_mandatory', body({ mandatory: 'a' }), { path: 'inputs/mandatory' }],
  ['mandatory holding something that is not an id', 'invalid_mandatory', body({ mandatory: ['a', 5] }), { path: 'inputs/mandatory' }],
  ['a mandatory project that is not a candidate', 'unknown_mandatory', body({ mandatory: ['zzz', 'a'] }), { ids: ['zzz'], path: 'inputs/mandatory' }],
  ['a project both mandatory and left out', 'unknown_mandatory', body({ mandatory: ['a'], leftOut: ['a'] }), { ids: ['a'], path: 'inputs/mandatory' }],
  ['left out that is not a list', 'invalid_left_out', body({ leftOut: { a: true } }), { path: 'inputs/leftOut' }],
  ['a left-out project that is not planned', 'unknown_left_out', body({ leftOut: ['zzz', 'b', 'zzz'] }), { ids: ['zzz'], path: 'inputs/leftOut' }],
  ['exclusion groups that are not lists of ids', 'invalid_exclusion_group', body({ mutuallyExclusive: [['a', 'b', 5]] }), { path: 'inputs/mutuallyExclusive' }],
  ['exclusion groups that are not a list', 'invalid_exclusion_group', body({ mutuallyExclusive: 'a,b' }), { path: 'inputs/mutuallyExclusive' }],
  ['an exclusion group of one', 'invalid_exclusion_group', body({ mutuallyExclusive: [['a', 'a']] }), { path: 'inputs/mutuallyExclusive' }],
  ['an exclusion group naming a non-candidate', 'unknown_exclusion_member', body({ mutuallyExclusive: [['a', 'zzz']] }), { ids: ['zzz'], path: 'inputs/mutuallyExclusive' }],
  ['a fractional maximum', 'invalid_max_selected', body({ maxSelected: 1.5 }), { path: 'inputs/maxSelected' }],
  ['a maximum sent as text', 'invalid_max_selected', body({ maxSelected: '2' }), { path: 'inputs/maxSelected' }],
  ['a maximum above what the engine takes', 'invalid_max_selected', body({ maxSelected: MAX_CANDIDATES + 1 }), { path: 'inputs/maxSelected' }],
  ['no time limit', 'invalid_time_limit', body({ timeLimitS: undefined }), { path: 'inputs/timeLimitS' }],
  ['a time limit above the ceiling', 'invalid_time_limit', body({ timeLimitS: 301 }), { path: 'inputs/timeLimitS' }],
  ['a time limit sent as text', 'invalid_time_limit', body({ timeLimitS: '30' }), { path: 'inputs/timeLimitS' }],
];

describe('a request that cannot be used as given', () => {
  it.each(INPUTS)('%s → %s', (_name, code, request, expected) => {
    const report = blocked(assessReadiness(two, request));
    expect(report.inputErrors).toEqual([{ code, ...expected }]);
    expect(report.blockers).toEqual([]);
  });

  it('has a case for every input error code', () => {
    expect(Array.from(new Set(INPUTS.map(c => c[1]))).sort()).toEqual([...INPUT_ERROR_CODES].sort());
  });

  it('accepts exactly the documented fields', () => {
    expect([...RUN_INPUT_FIELDS].sort()).toEqual(
      ['budgetCapMinor', 'currency', 'leftOut', 'mandatory', 'maxSelected', 'mutuallyExclusive', 'objective', 'timeLimitS']);
    const minimal = { currency: 'SAR', budgetCapMinor: 2500000000, objective: { mode: 'overall_only' }, timeLimitS: 30 };
    const r = assessReadiness(two, minimal);
    if (r.status !== 'ready') throw new Error(JSON.stringify(r.report));
    expect(r.snapshot.constraints).toEqual({ max_selected: null, mutually_exclusive: [] });
    expect(r.snapshot.objective).toEqual({ mode: 'overall_only', score_scale: 100, weights: { overall: 1 } });
  });

  it('coerces nothing: a valid request stays valid, the same values as text do not', () => {
    expect(assessReadiness(two, body()).status).toBe('ready');
    const asText = body({ budgetCapMinor: '2500000000', timeLimitS: '30', maxSelected: '1' });
    expect(blocked(assessReadiness(two, asText)).inputErrors.map(e => e.code))
      .toEqual(['invalid_budget_cap', 'invalid_max_selected', 'invalid_time_limit']);
  });

  it('still checks the data when the request is wrong, and reports both', () => {
    const report = blocked(assessReadiness([scored('a', { budget: undefined })], body({ mandatory: 'a' })));
    expect(report.inputErrors.map(e => e.code)).toEqual(['invalid_mandatory']);
    expect(report.blockers.map(b => b.code)).toEqual(['missing_budget']);
  });

  it('a wrong currency is one error, not a currency blocker on every project', () => {
    const report = blocked(assessReadiness([scored('a', { budgetCurrency: 'SAR' }), scored('b', { budgetCurrency: 'USD' })], body({ currency: 'riyal' })));
    expect(report.inputErrors.map(e => e.code)).toEqual(['invalid_currency']);
    expect(report.blockers).toEqual([]);
    expect(report.portfolio.currency).toBeNull();
  });

  it('a request with a replaced field can never come out ready', () => {
    // Every field parseRunInputs replaces with an empty one is also reported.
    for (const patch of [{ mandatory: 'a' }, { leftOut: 'a' }, { mutuallyExclusive: 'a' }, { objective: { mode: 'overall_only', x: 1 } }]) {
      const parsed = parseRunInputs(body(patch));
      expect(parsed.inputErrors.length).toBeGreaterThan(0);
      blocked(assessReadiness(two, body(patch)));
    }
  });
});
