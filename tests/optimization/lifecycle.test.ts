import { describe, expect, it } from 'vitest';
import { IN_FLIGHT, RUN_TRANSITIONS, canTransition, isRunStatus } from '@/lib/optimization/lifecycle';
import { RUN_STATUSES, TERMINAL_RUN_STATUSES, type RunStatus } from '@/lib/optimization/types';

// The table in 01-domain-model.md, plus the two moves an out-of-order event needs
// (a queued run told its result or its failure before it is told it started).
const ALLOWED: [RunStatus, RunStatus][] = [
  ['draft', 'validating'],
  ['validating', 'blocked'], ['validating', 'queued'],
  // sent and not accepted
  ['validating', 'failed'], ['validating', 'cancelled'],
  ['blocked', 'draft'],
  ['queued', 'running'], ['queued', 'cancelled'],
  ['queued', 'solved'], ['queued', 'infeasible'], ['queued', 'failed'],
  ['running', 'solved'], ['running', 'infeasible'], ['running', 'failed'], ['running', 'cancelled'],
  ['solved', 'awaiting_approval'],
  ['awaiting_approval', 'approved'], ['awaiting_approval', 'rejected'], ['awaiting_approval', 'expired'],
  ['approved', 'applied'], ['approved', 'expired'],
  // what the engine reports as failed or cancelled is never applied
  ['awaiting_approval', 'failed'], ['awaiting_approval', 'cancelled'], ['approved', 'failed'],
];
const key = (a: string, b: string) => `${a}>${b}`;
const allowed = new Set(ALLOWED.map(([a, b]) => key(a, b)));

describe('the run lifecycle', () => {
  it.each(RUN_STATUSES.flatMap(from => RUN_STATUSES.map(to => [from, to] as const)))('%s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(allowed.has(key(from, to)));
  });

  it('is exactly the documented table', () => {
    const inCode = RUN_STATUSES.flatMap(from => RUN_TRANSITIONS[from].map(to => key(from, to))).sort();
    expect(inCode).toEqual(Array.from(allowed).sort());
    expect(Object.keys(RUN_TRANSITIONS).sort()).toEqual([...RUN_STATUSES].sort());
  });

  it('lets nothing leave a terminal state', () => {
    TERMINAL_RUN_STATUSES.forEach(s => expect(RUN_TRANSITIONS[s]).toEqual([]));
    RUN_STATUSES.filter(s => RUN_TRANSITIONS[s].length === 0).forEach(s => expect(TERMINAL_RUN_STATUSES).toContain(s));
  });

  it('has no shortcut to applied, and none from a run without a plan', () => {
    RUN_STATUSES.filter(s => s !== 'approved').forEach(s => expect(canTransition(s, 'applied')).toBe(false));
    (['infeasible', 'failed', 'cancelled', 'rejected', 'expired'] as RunStatus[]).forEach((s) => {
      RUN_STATUSES.forEach(to => expect(canTransition(s, to)).toBe(false));
    });
    expect(canTransition('draft', 'applied')).toBe(false);
    expect(canTransition('solved', 'approved')).toBe(false);          // approval only from the gate
    expect(canTransition('running', 'awaiting_approval')).toBe(false); // and the gate only after a result
  });

  it('never moves a run backward', () => {
    const order = ['draft', 'validating', 'queued', 'running', 'solved', 'awaiting_approval', 'approved', 'applied'];
    ALLOWED.filter(([a, b]) => order.includes(a) && order.includes(b))
      .forEach(([a, b]) => expect(order.indexOf(b)).toBeGreaterThan(order.indexOf(a)));
  });

  it('refuses anything that is not a state', () => {
    expect(canTransition('queued', 'done')).toBe(false);
    expect(canTransition(undefined, 'running')).toBe(false);
    expect(canTransition('constructor', 'running')).toBe(false);
    expect(isRunStatus('running')).toBe(true);
    expect(isRunStatus('RUNNING')).toBe(false);
    expect(IN_FLIGHT).toEqual(['queued', 'running']);
  });
});
