import { describe, expect, it } from 'vitest';
import input from '../fixtures/optimization/portfolio-01.input.json';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import { canonicalJson, sha256Of } from '@/lib/optimization/canonical';
import { buildSnapshot, type SnapshotInputs, type SnapshotProject } from '@/lib/optimization/snapshot';
import type { BlockerCode } from '@/lib/optimization/types';

const PROJECTS = input.projects as unknown as SnapshotProject[];
const INPUTS = input.inputs as unknown as SnapshotInputs;

function built(projects: SnapshotProject[] = PROJECTS, inputs: SnapshotInputs = INPUTS) {
  const r = buildSnapshot(projects, inputs);
  if (!r.ok) throw new Error(`expected a snapshot, got ${JSON.stringify(r)}`);
  return r;
}

function refused(projects: SnapshotProject[], inputs: SnapshotInputs = INPUTS) {
  const r = buildSnapshot(projects, inputs);
  if (r.ok) throw new Error('expected a refusal, got a snapshot');
  return r;
}

const codes = (r: { blockers: { code: BlockerCode }[] }) => r.blockers.map(b => b.code);

// Seeded shuffle, so a failure can be reproduced.
function shuffled<T>(items: T[], seed: number): T[] {
  const out = items.slice();
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

describe('the golden portfolio', () => {
  it('builds exactly the stored snapshot, byte for byte', () => {
    const r = built();
    expect(r.snapshot).toEqual(golden.snapshot);
    expect(canonicalJson(r.snapshot)).toBe(golden.canonical);
    expect(r.snapshotHash).toBe(golden.snapshot_hash);
    expect(sha256Of(golden.snapshot)).toBe(golden.snapshot_hash);
  });

  it('holds the values the contract says it should', () => {
    const s = built().snapshot;
    expect(s.schema_version).toBe('1.0');
    expect(s.kind).toBe('portfolio_selection');
    expect(s.currency).toBe('SAR');
    expect(s.budget_cap_minor).toBe(2500000000);
    expect(s.objective).toEqual({
      mode: 'weighted_dimensions', score_scale: 100,
      weights: { strategic_alignment: 40, business_value: 25, risk_reduction: 20, innovation_impact: 15 },
    });
    expect(s.candidates.map(c => c.project_id)).toEqual(['p_a1', 'p_b2', 'p_c3', 'p_d4']);
    expect(s.candidates[0]).toEqual({
      project_id: 'p_a1', ref: 'PRJ-001', cost_minor: 435000000,
      scores: { strategic_alignment: 9500, business_value: 7000, risk_reduction: 4000, innovation_impact: 8800 },
      mandatory: false, depends_on: [],
    });
    // a completed prerequisite is satisfied and dropped; a running one is kept; duplicates collapse
    expect(s.candidates[1].depends_on).toEqual(['p_a1', 'p_run']);
    expect(s.candidates[1].scores).toEqual({
      strategic_alignment: 8050, business_value: 6600, risk_reduction: 5525, innovation_impact: 6000,
    });
    expect(s.candidates[2]).toMatchObject({ cost_minor: 30000000, mandatory: true });
    // only the weighted dimensions are sent
    expect(Object.keys(s.candidates[3].scores).sort()).toEqual(
      ['business_value', 'innovation_impact', 'risk_reduction', 'strategic_alignment']);
    // running, delayed and on hold are commitments at their full budget (D4, D5)
    expect(s.commitments).toEqual([
      { project_id: 'p_hold', ref: 'PRJ-011', cost_minor: 100500000 },
      { project_id: 'p_late', ref: 'PRJ-012', cost_minor: 300000000 },
      { project_id: 'p_run', ref: 'PRJ-010', cost_minor: 620000000 },
    ]);
    expect(s.constraints).toEqual({ max_selected: null, mutually_exclusive: [['p_b2', 'p_d4']] });
    expect(s.solver).toEqual({ time_limit_s: 30, random_seed: 0, num_workers: 1 });
  });

  it('carries no names, no people and no free text', () => {
    const s = built().snapshot;
    const allowed = new Set(['project_id', 'ref', 'cost_minor', 'scores', 'mandatory', 'depends_on']);
    s.candidates.forEach(c => Object.keys(c).forEach(k => expect(allowed.has(k)).toBe(true)));
    s.commitments.forEach(c => expect(Object.keys(c).sort()).toEqual(['cost_minor', 'project_id', 'ref']));
    const named = PROJECTS.map(p => ({ ...p, name: { ar: 'سري', en: 'SECRET-NAME' }, clientName: 'SECRET-CLIENT', tags: ['SECRET-TAG'] }));
    expect(canonicalJson(built(named as SnapshotProject[]).snapshot)).not.toContain('SECRET');
  });

  it('holds integers only', () => {
    const walk = (v: unknown): void => {
      if (typeof v === 'number') expect(Number.isSafeInteger(v)).toBe(true);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(built().snapshot);
  });

  it('is identical whatever order the data was read or entered in', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const projects = shuffled(PROJECTS, seed).map(p => ({ ...p, dependencies: p.dependencies && shuffled(p.dependencies, seed) }));
      const inputs: SnapshotInputs = {
        ...INPUTS,
        mandatory: shuffled(INPUTS.mandatory || [], seed),
        mutuallyExclusive: shuffled((INPUTS.mutuallyExclusive || []).map(g => shuffled(g, seed)), seed),
      };
      const r = built(projects, inputs);
      expect(canonicalJson(r.snapshot)).toBe(golden.canonical);
      expect(r.snapshotHash).toBe(golden.snapshot_hash);
    }
  });

  it('does not change what it was given', () => {
    const before = JSON.stringify({ PROJECTS, INPUTS });
    built();
    expect(JSON.stringify({ PROJECTS, INPUTS })).toBe(before);
  });
});

describe('what makes a snapshot stale', () => {
  const change = (id: string, patch: Partial<SnapshotProject>) => PROJECTS.map(p => (p.id === id ? { ...p, ...patch } : p));
  const base = golden.snapshot_hash;

  it.each([
    ['a budget', change('p_a1', { budget: 4.36 })],
    ['a budget by one halala', change('p_a1', { budget: 4.35000001 })],
    ['a commitment budget', change('p_run', { budget: 6.3 })],
    ['a score in use', change('p_d4', { strategicScore: { overall: 90, strategicAlignment: 92, businessValue: 89, riskReduction: 77, innovationImpact: 64 } })],
    ['a status: candidate started', change('p_a1', { status: 'active' })],
    ['a status: commitment finished', change('p_late', { status: 'completed' })],
    ['a dependency', change('p_a1', { dependencies: ['p_c3'] })],
    ['a deletion', change('p_a1', { isDeleted: true }).map(p => (p.id === 'p_b2' ? { ...p, dependencies: ['p_run'] } : p))],
    ['a new candidate', PROJECTS.concat([{ id: 'p_new', ref: 'PRJ-099', status: 'planned', budget: 1,
      strategicScore: { overall: 1, strategicAlignment: 1, businessValue: 1, riskReduction: 1, innovationImpact: 1 } }])],
  ])('%s', (_name, projects) => {
    expect(built(projects as SnapshotProject[]).snapshotHash).not.toBe(base);
  });

  it.each([
    ['a score that is not weighted', change('p_d4', { strategicScore: { overall: 5, strategicAlignment: 91, businessValue: 89, riskReduction: 77, innovationImpact: 64, resourceEfficiency: 99 } })],
    ['what a commitment has spent', change('p_run', { actualCost: 5.5 } as unknown as Partial<SnapshotProject>)],
    ['a finished project', change('p_done', { budget: 1 })],
    ['a cancelled project appearing', PROJECTS.concat([{ id: 'p_zz', ref: 'PRJ-098', status: 'cancelled', budget: 50 }])],
  ])('but not %s', (_name, projects) => {
    expect(built(projects as SnapshotProject[]).snapshotHash).toBe(base);
  });
});

describe('overall_only', () => {
  it('uses the overall score with a weight of one', () => {
    const s = built(PROJECTS, { ...INPUTS, objective: { mode: 'overall_only' } }).snapshot;
    expect(s.objective).toEqual({ mode: 'overall_only', score_scale: 100, weights: { overall: 1 } });
    expect(s.candidates.map(c => c.scores)).toEqual([{ overall: 8200 }, { overall: 7400 }, { overall: 6100 }, { overall: 9000 }]);
  });
});

describe('readiness blockers: one per code', () => {
  const scored = (id: string, extra: Partial<SnapshotProject> = {}): SnapshotProject => ({
    id, ref: id.toUpperCase(), status: 'planned', budget: 1,
    strategicScore: { overall: 50, strategicAlignment: 50, businessValue: 50, riskReduction: 50, innovationImpact: 50 },
    ...extra,
  });
  const inputs: SnapshotInputs = { ...INPUTS, mandatory: [], mutuallyExclusive: [] };

  it('missing_budget: a candidate without a number', () => {
    const r = refused([scored('a', { budget: undefined }), scored('b')], inputs);
    expect(r.blockers).toEqual([{ code: 'missing_budget', projectId: 'a' }]);
  });

  it('missing_budget: a negative budget, and a commitment without one', () => {
    const r = refused([scored('a', { budget: -1 }), scored('b'), { id: 'c', ref: 'C', status: 'active' }], inputs);
    expect(r.blockers).toEqual([{ code: 'missing_budget', projectId: 'a' }, { code: 'missing_budget', projectId: 'c' }]);
  });

  it('a budget of zero is a budget', () => {
    expect(built([scored('a', { budget: 0 })], inputs).snapshot.candidates[0].cost_minor).toBe(0);
  });

  it('missing_score: a weighted dimension is absent, and it is never read as zero', () => {
    const r = refused([scored('a', { strategicScore: { overall: 50, strategicAlignment: 50, businessValue: 50 } }), scored('b')], inputs);
    expect(r.blockers).toEqual([
      { code: 'missing_score', projectId: 'a', dimension: 'innovation_impact' },
      { code: 'missing_score', projectId: 'a', dimension: 'risk_reduction' },
    ]);
  });

  it('missing_score: no score at all', () => {
    expect(codes(refused([scored('a', { strategicScore: undefined })], inputs)))
      .toEqual(['missing_score', 'missing_score', 'missing_score', 'missing_score']);
    expect(refused([scored('a', { strategicScore: undefined })], { ...inputs, objective: { mode: 'overall_only' } }).blockers)
      .toEqual([{ code: 'missing_score', projectId: 'a', dimension: 'overall' }]);
  });

  it('score_out_of_range', () => {
    const r = refused([scored('a', { strategicScore: { overall: 50, strategicAlignment: 100.5, businessValue: -1, riskReduction: 50, innovationImpact: 50 } })], inputs);
    expect(r.blockers).toEqual([
      { code: 'score_out_of_range', projectId: 'a', dimension: 'business_value' },
      { code: 'score_out_of_range', projectId: 'a', dimension: 'strategic_alignment' },
    ]);
  });

  it('unknown_dependency', () => {
    const r = refused([scored('a', { dependencies: ['nowhere'] })], inputs);
    expect(r.blockers).toEqual([{ code: 'unknown_dependency', projectId: 'a', dependsOn: 'nowhere' }]);
  });

  it('dependency_unavailable: cancelled, deleted, or a template', () => {
    const r = refused([
      scored('a', { dependencies: ['x', 'd', 't'] }),
      { id: 'x', ref: 'X', status: 'cancelled' },
      scored('d', { isDeleted: true }),
      scored('t', { isTemplate: true }),
    ], inputs);
    expect(r.blockers).toEqual([
      { code: 'dependency_unavailable', projectId: 'a', dependsOn: 'd' },
      { code: 'dependency_unavailable', projectId: 'a', dependsOn: 't' },
      { code: 'dependency_unavailable', projectId: 'a', dependsOn: 'x' },
    ]);
  });

  it('dependency_outside_snapshot: a planned project left out of this run', () => {
    const r = refused([scored('a', { dependencies: ['b'] }), scored('b')], { ...inputs, leftOut: ['b'] });
    expect(r.blockers).toEqual([{ code: 'dependency_outside_snapshot', projectId: 'a', dependsOn: 'b' }]);
  });

  it('a project left out with nothing depending on it is simply absent', () => {
    const s = built([scored('a'), scored('b')], { ...inputs, leftOut: ['b'] }).snapshot;
    expect(s.candidates.map(c => c.project_id)).toEqual(['a']);
  });

  it('dependency_cycle', () => {
    const r = refused([
      scored('a', { dependencies: ['b'] }), scored('b', { dependencies: ['c'] }), scored('c', { dependencies: ['a'] }),
      scored('d', { dependencies: ['a'] }), scored('e', { dependencies: ['e'] }),
    ], inputs);
    expect(r.blockers).toEqual([
      { code: 'dependency_cycle', projectIds: ['a', 'b', 'c'] },
      { code: 'dependency_cycle', projectIds: ['e'] },
    ]);
  });

  it('mixed_currency', () => {
    const r = refused([scored('a', { budgetCurrency: 'USD' }), scored('b'), { id: 'c', ref: 'C', status: 'active', budget: 1, budgetCurrency: 'USD' }], inputs);
    expect(r.blockers).toEqual([
      { code: 'mixed_currency', projectId: 'a', currency: 'USD' },
      { code: 'mixed_currency', projectId: 'c', currency: 'USD' },
    ]);
  });

  it('no_candidates', () => {
    expect(refused([{ id: 'c', ref: 'C', status: 'active', budget: 1 }], inputs).blockers).toEqual([{ code: 'no_candidates' }]);
    expect(refused([], inputs).blockers).toEqual([{ code: 'no_candidates' }]);
  });

  it('commitments_exceed_cap', () => {
    const r = refused([scored('a'), { id: 'c', ref: 'C', status: 'active', budget: 20 }, { id: 'd', ref: 'D', status: 'delayed', budget: 5.00000001 }], inputs);
    expect(r.blockers).toEqual([{ code: 'commitments_exceed_cap', committedMinor: 2500000001, capMinor: 2500000000 }]);
  });

  it('commitments exactly at the cap are allowed', () => {
    built([scored('a'), { id: 'c', ref: 'C', status: 'active', budget: 25 }], inputs);
  });

  it('cost_overflow: one amount, or the total', () => {
    expect(refused([scored('a', { budget: 1e12 })], inputs).blockers).toEqual([{ code: 'cost_overflow', projectId: 'a' }]);
    const big = 45000000; // 4.5e15 halalas each: fine alone, too large together
    expect(refused([scored('a', { budget: big }), scored('b', { budget: big }), scored('c', { budget: big })],
      { ...inputs, budgetCapMinor: Number.MAX_SAFE_INTEGER }).blockers).toEqual([{ code: 'cost_overflow' }]);
  });

  it('reports every blocker at once, in a fixed order', () => {
    const r = refused(shuffled([
      scored('b', { budget: undefined }), scored('a', { dependencies: ['nowhere'] }),
      scored('c', { strategicScore: { overall: 1 } }),
    ], 7), inputs);
    expect(codes(r)).toEqual(['missing_budget', 'missing_score', 'missing_score', 'missing_score', 'missing_score', 'unknown_dependency']);
    expect(r.inputErrors).toEqual([]);
  });
});

describe('inputs that cannot be used', () => {
  const p = (id: string): SnapshotProject => ({
    id, ref: id, status: 'planned', budget: 1,
    strategicScore: { overall: 50, strategicAlignment: 50, businessValue: 50, riskReduction: 50, innovationImpact: 50 },
  });
  const two = [p('a'), p('b')];
  const ok: SnapshotInputs = { ...INPUTS, mandatory: [], mutuallyExclusive: [] };
  const errors = (inputs: SnapshotInputs, projects = two) => refused(projects, inputs).inputErrors.map(e => e.code);

  it.each([
    ['a currency that is not a code', { currency: 'riyal' }, 'invalid_currency'],
    ['a currency with other minor units', { currency: 'KWD' }, 'invalid_currency'],
    ['a fractional cap', { budgetCapMinor: 10.5 }, 'invalid_budget_cap'],
    ['a negative cap', { budgetCapMinor: -1 }, 'invalid_budget_cap'],
    ['a cap beyond the safe range', { budgetCapMinor: 2 ** 53 }, 'invalid_budget_cap'],
    ['no weights', { objective: { mode: 'weighted_dimensions', weights: {} } }, 'invalid_objective'],
    ['a zero weight', { objective: { mode: 'weighted_dimensions', weights: { business_value: 0 } } }, 'invalid_objective'],
    ['a fractional weight', { objective: { mode: 'weighted_dimensions', weights: { business_value: 2.5 } } }, 'invalid_objective'],
    ['an unknown dimension', { objective: { mode: 'weighted_dimensions', weights: { charisma: 5 } } }, 'invalid_objective'],
    ['overall as a weighted dimension', { objective: { mode: 'weighted_dimensions', weights: { overall: 5 } } }, 'invalid_objective'],
    ['an unknown mode', { objective: { mode: 'score_per_riyal' } }, 'invalid_objective'],
    ['a mandatory project that is not a candidate', { mandatory: ['zzz'] }, 'unknown_mandatory'],
    ['a project both mandatory and left out', { mandatory: ['a'], leftOut: ['a'] }, 'unknown_mandatory'],
    ['an exclusion group naming a non-candidate', { mutuallyExclusive: [['a', 'zzz']] }, 'unknown_exclusion_member'],
    ['an exclusion group of one', { mutuallyExclusive: [['a', 'a']] }, 'invalid_exclusion_group'],
    ['a fractional max_selected', { maxSelected: 1.5 }, 'invalid_max_selected'],
    ['a negative max_selected', { maxSelected: -1 }, 'invalid_max_selected'],
    ['no time limit', { timeLimitS: 0 }, 'invalid_time_limit'],
    ['a time limit above the ceiling', { timeLimitS: 301 }, 'invalid_time_limit'],
  ])('%s', (_name, patch, code) => {
    expect(errors({ ...ok, ...patch } as unknown as SnapshotInputs)).toEqual([code]);
  });

  it('never returns a snapshot beside an error', () => {
    const r = buildSnapshot(two, { ...ok, timeLimitS: 0 });
    expect(r.ok).toBe(false);
    expect('snapshot' in r).toBe(false);
  });

  it('accepts max_selected and removes duplicate groups', () => {
    const s = built(two, { ...ok, maxSelected: 1, mutuallyExclusive: [['b', 'a'], ['a', 'b']] }).snapshot;
    expect(s.constraints).toEqual({ max_selected: 1, mutually_exclusive: [['a', 'b']] });
  });
});
