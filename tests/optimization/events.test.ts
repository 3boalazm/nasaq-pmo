import { describe, expect, it } from 'vitest';
import {
  ENGINE_STAGES, RUN_EVENT_NAMES, isKnownRunEvent, parseRunEvent, planRunEvent, type RunEvent, type RunEventName,
} from '@/lib/optimization/events';
import type { ResultVerdict } from '@/lib/optimization/result';
import { RUN_STATUSES, type RunStatus } from '@/lib/optimization/types';

const HASH = `sha256:${'a'.repeat(64)}`;
const envelope = (patch: Record<string, unknown> = {}) => ({
  v: 2, event_id: 'evt_1', event: 'optimization.started', target_type: 'optimization_run',
  external_id: 'run-1', org_id: 'org-1', aidos_run_id: 'opt-abc', seq: 1, snapshot_hash: HASH, data: {}, ts: 1796300000,
  ...patch,
});

describe('reading an event envelope', () => {
  it('reads a v2 envelope', () => {
    expect(parseRunEvent(envelope())).toEqual({
      ok: true,
      event: { v: 2, eventId: 'evt_1', event: 'optimization.started', runId: 'run-1', orgId: 'org-1', aidosRunId: 'opt-abc', seq: 1, snapshotHash: HASH, data: {} },
    });
  });

  it('keeps an event name it does not know, for the receiver to acknowledge and ignore', () => {
    const r = parseRunEvent(envelope({ event: 'optimization.something_new' }));
    expect(r.ok && r.event.event).toBe('optimization.something_new');
    expect(isKnownRunEvent('optimization.something_new')).toBe(false);
    RUN_EVENT_NAMES.forEach(n => expect(isKnownRunEvent(n)).toBe(true));
  });

  it.each([
    ['not an object', 'text', 'envelope'],
    ['a list', [envelope()], 'envelope'],
    ['version 1', envelope({ v: 1 }), 'v'],
    ['no version', envelope({ v: undefined }), 'v'],
    ['another target', envelope({ target_type: 'project' }), 'target_type'],
    ['no event id', envelope({ event_id: '' }), 'event_id'],
    ['an event id that is a path', envelope({ event_id: 'a/b' }), 'event_id'],
    ['an event id of dots', envelope({ event_id: '..' }), 'event_id'],
    ['a run id that is a path', envelope({ external_id: 'run-1/audit/x' }), 'external_id'],
    ['a run id that is not text', envelope({ external_id: 7 }), 'external_id'],
    ['no organization', envelope({ org_id: '' }), 'org_id'],
    ['an organization that is a path', envelope({ org_id: 'org-1/x' }), 'org_id'],
    ['no event name', envelope({ event: '' }), 'event'],
    ['a sequence of zero', envelope({ seq: 0 }), 'seq'],
    ['a fractional sequence', envelope({ seq: 1.5 }), 'seq'],
    ['a sequence sent as text', envelope({ seq: '4' }), 'seq'],
    ['no snapshot hash', envelope({ snapshot_hash: undefined }), 'snapshot_hash'],
    ['a snapshot hash that is not one', envelope({ snapshot_hash: 'sha256:xyz' }), 'snapshot_hash'],
    ['data that is a list', envelope({ data: [] }), 'data'],
  ])('refuses %s', (_name, raw, field) => {
    expect(parseRunEvent(raw)).toEqual({ ok: false, error: field });
  });

  it('takes missing data as empty, and an engine id it cannot use as absent', () => {
    const r = parseRunEvent(envelope({ data: undefined, aidos_run_id: 'a/b' }));
    expect(r.ok && r.event.data).toEqual({});
    expect(r.ok && r.event.aidosRunId).toBeNull();
  });
});

// ── what each event does ──────────────────────────────────────────────────────
const event = (name: RunEventName, data: Record<string, unknown> = {}, seq = 5) => {
  const r = parseRunEvent(envelope({ event: name, data, seq }));
  if (!r.ok) throw new Error(r.error);
  return r.event as RunEvent & { event: RunEventName };
};
const at = (status: RunStatus, lastEventSeq = 0) => ({ status, lastEventSeq });
const SOLVED: ResultVerdict = { accepted: true, outcome: 'solved', solverStatus: 'OPTIMAL', resultHash: HASH };
const FEASIBLE: ResultVerdict = { accepted: true, outcome: 'solved', solverStatus: 'FEASIBLE', resultHash: HASH };
const NO_PLAN: ResultVerdict = { accepted: true, outcome: 'infeasible', solverStatus: 'INFEASIBLE', resultHash: HASH };
const UNKNOWN: ResultVerdict = { accepted: true, outcome: 'failed', solverStatus: 'UNKNOWN', reason: 'solver_unknown' };
const REJECTED: ResultVerdict = { accepted: false, why: 'result_hash' };
const NOTHING = { kind: 'noted', patch: {} };

describe('what an event does to a run', () => {
  it('started moves a queued run to running, and nothing else', () => {
    expect(planRunEvent(at('queued'), event('optimization.started'))).toEqual({ kind: 'moved', steps: [{ from: 'queued', to: 'running' }], patch: {} });
    RUN_STATUSES.filter(s => s !== 'queued' && s !== 'validating')
      .forEach(s => expect(planRunEvent(at(s), event('optimization.started'))).toEqual(NOTHING));
  });

  it('progress changes no state; it records the stage while the run is in flight', () => {
    expect(planRunEvent(at('running'), event('optimization.progress', { stage: 'Synthesize' }))).toEqual({ kind: 'noted', patch: { engineStage: 'Synthesize' } });
    expect(planRunEvent(at('queued'), event('optimization.progress', { stage: 'Discover' }))).toEqual({ kind: 'noted', patch: { engineStage: 'Discover' } });
    expect(planRunEvent(at('running'), event('optimization.progress', { stage: '<script>' }))).toEqual(NOTHING);
    expect(planRunEvent(at('awaiting_approval'), event('optimization.progress', { stage: 'Plan' }))).toEqual(NOTHING);
    expect(ENGINE_STAGES).toHaveLength(8);
  });

  it('a result moves a run to the approval gate, in two recorded steps', () => {
    expect(planRunEvent(at('running'), event('optimization.result_ready'), SOLVED)).toEqual({
      kind: 'moved',
      steps: [{ from: 'running', to: 'solved' }, { from: 'solved', to: 'awaiting_approval' }],
      patch: { solverStatus: 'OPTIMAL', resultHash: HASH },
    });
    expect(planRunEvent(at('running'), event('optimization.result_ready'), FEASIBLE))
      .toMatchObject({ kind: 'moved', patch: { solverStatus: 'FEASIBLE' } });
  });

  it('a result that arrives before "started" still lands', () => {
    expect(planRunEvent(at('queued'), event('optimization.result_ready'), SOLVED)).toMatchObject({
      kind: 'moved', steps: [{ from: 'queued', to: 'solved' }, { from: 'solved', to: 'awaiting_approval' }],
    });
  });

  it('no plan is its own outcome, kept apart from failure', () => {
    expect(planRunEvent(at('running'), event('optimization.result_ready'), NO_PLAN)).toEqual({
      kind: 'moved', steps: [{ from: 'running', to: 'infeasible' }], patch: { solverStatus: 'INFEASIBLE', resultHash: HASH },
    });
  });

  it('an undecided solve fails the run, with the reason and no result', () => {
    expect(planRunEvent(at('running'), event('optimization.result_ready'), UNKNOWN)).toEqual({
      kind: 'moved', steps: [{ from: 'running', to: 'failed' }], patch: { reason: 'solver_unknown', solverStatus: 'UNKNOWN' },
    });
  });

  it('a rejected result fails the run and carries no result hash', () => {
    const plan = planRunEvent(at('running'), event('optimization.result_ready'), REJECTED);
    expect(plan).toEqual({
      kind: 'moved', steps: [{ from: 'running', to: 'failed' }],
      patch: { reason: 'result_rejected', failure: { reason: 'result_hash', errors: [] } },
    });
  });

  it('asks for the result when a run in flight is told one is ready', () => {
    expect(planRunEvent(at('running'), event('optimization.result_ready'))).toEqual({ kind: 'needs_result' });
    expect(planRunEvent(at('queued'), event('optimization.result_ready'))).toEqual({ kind: 'needs_result' });
  });

  it('ignores a result for a run that is no longer in flight', () => {
    RUN_STATUSES.filter(s => s !== 'queued' && s !== 'running' && s !== 'validating').forEach((s) => {
      expect(planRunEvent(at(s), event('optimization.result_ready'), SOLVED)).toEqual(NOTHING);
      expect(planRunEvent(at(s), event('optimization.result_ready'))).toEqual(NOTHING);
    });
  });

  it('a failure fails a run in flight, with a reason this app knows', () => {
    expect(planRunEvent(at('running'), event('optimization.failed', { reason: 'verification_failed' }))).toEqual({
      kind: 'moved', steps: [{ from: 'running', to: 'failed' }],
      patch: { reason: 'verification_failed', failure: { reason: 'verification_failed', errors: [] } },
    });
    expect(planRunEvent(at('queued'), event('optimization.failed', { reason: 'made_up' })))
      .toMatchObject({ kind: 'moved', patch: { reason: 'internal', failure: { reason: 'made_up' } } });
  });

  it('a failure also fails a run waiting for a decision or approved: it is never applied', () => {
    (['awaiting_approval', 'approved'] as RunStatus[]).forEach((s) => {
      expect(planRunEvent(at(s), event('optimization.failed', { reason: 'verification_failed' })))
        .toMatchObject({ kind: 'moved', steps: [{ from: s, to: 'failed' }], patch: { pendingDecision: null } });
    });
    expect(planRunEvent(at('applied'), event('optimization.failed', { reason: 'internal' }))).toEqual(NOTHING);
  });

  it('a rejected snapshot fails the run and keeps what the engine said, bounded', () => {
    const errors = Array.from({ length: 40 }, (_, i) => ({ code: `c${i}`, path: `$.candidates[${i}]`, extra: 'dropped' }));
    const plan = planRunEvent(at('queued'), event('optimization.validation_failed', { reason: 'schema', errors: [...errors, 'junk'] }));
    if (plan.kind !== 'moved') throw new Error(plan.kind);
    expect(plan.steps).toEqual([{ from: 'queued', to: 'failed' }]);
    expect(plan.patch.reason).toBe('snapshot_rejected');
    const failure = plan.patch.failure as { reason: string; errors: unknown[] };
    expect(failure.errors).toHaveLength(25);
    expect(failure.errors[0]).toEqual({ code: 'c0', path: '$.candidates[0]' });
  });

  it('cancelled confirms a cancel for a run in flight', () => {
    expect(planRunEvent(at('running'), event('optimization.cancelled'))).toEqual({ kind: 'moved', steps: [{ from: 'running', to: 'cancelled' }], patch: {} });
    // a cancel that crossed the result on its way
    expect(planRunEvent(at('awaiting_approval'), event('optimization.cancelled'))).toMatchObject({ kind: 'moved', steps: [{ from: 'awaiting_approval', to: 'cancelled' }] });
    expect(planRunEvent(at('cancelled'), event('optimization.cancelled'))).toEqual(NOTHING);
    expect(planRunEvent(at('approved'), event('optimization.cancelled'))).toEqual(NOTHING);
  });

  it('approval_needed and completed change nothing in any state', () => {
    RUN_STATUSES.filter(s => s !== 'validating').forEach((s) => {
      expect(planRunEvent(at(s), event('optimization.approval_needed', { result_hash: HASH }))).toEqual(NOTHING);
      expect(planRunEvent(at(s), event('optimization.completed', { outcome: 'approved', result_hash: HASH }))).toEqual(NOTHING);
    });
  });

  it('takes any event about a run still validating as the engine saying it holds it', () => {
    const accepted = { from: 'validating', to: 'queued' };
    expect(planRunEvent(at('validating'), event('optimization.started')))
      .toEqual({ kind: 'moved', steps: [accepted, { from: 'queued', to: 'running' }], patch: {} });
    expect(planRunEvent(at('validating'), event('optimization.approval_needed', { result_hash: HASH })))
      .toEqual({ kind: 'moved', steps: [accepted], patch: {} });
    expect(planRunEvent(at('validating'), event('optimization.result_ready'))).toEqual({ kind: 'needs_result' });
    expect(planRunEvent(at('validating'), event('optimization.result_ready'), SOLVED)).toMatchObject({
      kind: 'moved', steps: [accepted, { from: 'queued', to: 'solved' }, { from: 'solved', to: 'awaiting_approval' }],
    });
    expect(planRunEvent(at('validating', 5), event('optimization.started', {}, 5))).toEqual({ kind: 'stale' });
  });

  it('ignores every event that is not newer than the last one applied', () => {
    RUN_EVENT_NAMES.forEach((name) => {
      expect(planRunEvent(at('queued', 5), event(name, {}, 5), SOLVED)).toEqual({ kind: 'stale' });
      expect(planRunEvent(at('running', 9), event(name, {}, 2), SOLVED)).toEqual({ kind: 'stale' });
    });
  });

  it('never moves a run out of a terminal state, whatever arrives', () => {
    (['infeasible', 'failed', 'cancelled', 'rejected', 'applied', 'expired'] as RunStatus[]).forEach((s) => {
      RUN_EVENT_NAMES.forEach((name) => {
        expect(planRunEvent(at(s), event(name, { stage: 'Decide', reason: 'internal' }), SOLVED).kind).toBe('noted');
      });
    });
  });

  it('has a rule for every known event', () => {
    RUN_EVENT_NAMES.forEach(name => expect(planRunEvent(at('running'), event(name), SOLVED)).toBeDefined());
  });
});
