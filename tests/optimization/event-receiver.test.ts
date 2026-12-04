import { beforeEach, describe, expect, it, vi } from 'vitest';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import solved from '../fixtures/optimization/portfolio-01.result.json';
import infeasible from '../fixtures/optimization/portfolio-02.infeasible.json';
import { approvalWindowDays, receiveRunEvent, type ReceiverDeps } from '@/lib/optimization/eventReceiver';
import { resultHashOf } from '@/lib/optimization/result';
import { readRun } from '@/lib/optimization/stored';
import { memDb, type MemDb } from './_memDb';

const RUN_ID = solved.run_id;
const ORG = solved.org_id;
const RUN_PATH = `optimizationRuns/${RUN_ID}`;
const RESULT = solved.result as unknown as Record<string, unknown>;
const NOW = new Date('2026-12-04T09:00:00Z');
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

const run = (patch: Record<string, unknown> = {}) => ({
  id: RUN_ID, orgId: ORG, kind: 'portfolio_selection', status: 'queued', solverStatus: null,
  snapshotHash: golden.snapshot_hash, snapshotJson: JSON.stringify(golden.snapshot), resultHash: null, resultJson: null,
  blockers: [], requestedBy: 'u-director', lastEventSeq: 0, ...patch,
});

let n = 0;
const envelope = (event: string, patch: Record<string, unknown> = {}) => ({
  v: 2, event_id: `evt_${++n}`, event, target_type: 'optimization_run', external_id: RUN_ID, org_id: ORG,
  aidos_run_id: 'opt-abc', seq: n, snapshot_hash: golden.snapshot_hash, data: {}, ts: 1796374800, ...patch,
});
const resultReady = (result: Record<string, unknown> = RESULT, patch: Record<string, unknown> = {}) =>
  envelope('optimization.result_ready', {
    data: { result_hash: result.result_hash, solver_status: (result.solver as { status: string }).status }, ...patch,
  });

/** What the engine answers on GET /api/pmo/optimization-runs/{id}. */
const engineRun = (result: Record<string, unknown> | null = RESULT, patch: Record<string, unknown> = {}) => ({
  run_id: RUN_ID, aidos_run_id: 'opt-abc', org_id: ORG, kind: 'portfolio_selection', status: 'awaiting_decision',
  snapshot_hash: golden.snapshot_hash, solver_status: result ? (result.solver as { status: string }).status : null,
  result_hash: result ? result.result_hash : null, result, event_seq: 4, ...patch,
});

let mem: MemDb;
let fetchRun: ReturnType<typeof vi.fn>;
const deps = (patch: Partial<ReceiverDeps> = {}): ReceiverDeps => ({ fetchRun, approvalWindowDays: 14, now: () => NOW, ...patch });
const send = (ev: unknown, d: ReceiverDeps = deps()) => receiveRunEvent(mem.db, ev, d);
const stored = () => readRun(mem.get(RUN_PATH)!) as unknown as Record<string, any>;
const audit = () => mem.list(`${RUN_PATH}/audit`);
const markers = () => mem.list(`${RUN_PATH}/events`);

beforeEach(() => {
  n = 0;
  mem = memDb({ [RUN_PATH]: run() });
  fetchRun = vi.fn(async () => ({ status: 200, body: engineRun() }));
});

describe('a run event that is applied', () => {
  it('started: the run is running, with one audit entry', async () => {
    const r = await send(envelope('optimization.started'));
    expect(r).toEqual({ status: 200, body: { ok: true, status: 'running', applied: true } });
    expect(stored()).toMatchObject({ status: 'running', lastEventSeq: 1, aidosRunId: 'opt-abc' });
    expect(audit()).toHaveLength(1);
    expect(audit()[0]).toMatchObject({
      actor: 'aidos', action: 'optimization.started', from: 'queued', to: 'running',
      snapshotHash: golden.snapshot_hash, resultHash: null, detail: { eventId: 'evt_1', seq: 1 },
    });
    expect(fetchRun).not.toHaveBeenCalled();
  });

  it('progress: the stage is noted and the state is not touched', async () => {
    mem = memDb({ [RUN_PATH]: run({ status: 'running', lastEventSeq: 1 }) });
    n = 1;
    const r = await send(envelope('optimization.progress', { data: { stage: 'Synthesize' } }));
    expect(r.body).toEqual({ ok: true, status: 'running', applied: false });
    expect(stored()).toMatchObject({ status: 'running', engineStage: 'Synthesize', lastEventSeq: 2 });
    expect(audit()).toHaveLength(0);
  });

  it('result_ready: the result is fetched, judged, stored, and the run waits for approval', async () => {
    mem = memDb({ [RUN_PATH]: run({ status: 'running', lastEventSeq: 1 }) });
    n = 1;
    const r = await send(resultReady());
    expect(r).toEqual({ status: 200, body: { ok: true, status: 'awaiting_approval', applied: true } });
    expect(fetchRun).toHaveBeenCalledTimes(1);
    expect(fetchRun).toHaveBeenCalledWith(RUN_ID, ORG);
    const doc = stored();
    expect(doc).toMatchObject({ status: 'awaiting_approval', solverStatus: 'OPTIMAL', resultHash: RESULT.result_hash, lastEventSeq: 2 });
    expect(doc.result).toEqual(RESULT);
    expect(resultHashOf(doc.result as Record<string, unknown>)).toBe(doc.resultHash);
    expect((doc.expiresAt as { toMillis(): number }).toMillis()).toBe(NOW.getTime() + 14 * 86_400_000);
    expect(audit().map(a => [a.from, a.to])).toEqual([['running', 'solved'], ['solved', 'awaiting_approval']]);
    audit().forEach(a => expect(a).toMatchObject({ actor: 'aidos', action: 'optimization.result_ready', resultHash: RESULT.result_hash }));
    // nothing was decided, approved or applied by an event
    expect(doc.decision).toBeUndefined();
    expect(doc.applied).toBeUndefined();
  });

  it('result_ready without an approval window: the approval does not expire', async () => {
    await send(resultReady(), deps({ approvalWindowDays: null }));
    expect(stored()).toMatchObject({ status: 'awaiting_approval', expiresAt: null });
  });

  it('a FEASIBLE result is stored as FEASIBLE', async () => {
    const feasible = clone(RESULT) as any;
    feasible.solver.status = 'FEASIBLE';
    feasible.best_bound = feasible.objective_value + 500;
    feasible.result_hash = resultHashOf(feasible);
    fetchRun.mockResolvedValue({ status: 200, body: engineRun(feasible) });
    await send(resultReady(feasible));
    expect(stored()).toMatchObject({ status: 'awaiting_approval', solverStatus: 'FEASIBLE' });
    expect(stored().solverStatus).not.toBe('OPTIMAL');
  });

  it('no plan: the run is infeasible, with the diagnostics, and waits for nobody', async () => {
    const id = infeasible.run_id;
    const path = `optimizationRuns/${id}`;
    const none = infeasible.result as unknown as Record<string, unknown>;
    mem = memDb({ [path]: run({ id, status: 'running', snapshotJson: JSON.stringify(infeasible.snapshot), snapshotHash: infeasible.snapshot_hash }) });
    fetchRun.mockResolvedValue({ status: 200, body: engineRun(none, { run_id: id, snapshot_hash: infeasible.snapshot_hash }) });
    const r = await send(resultReady(none, { external_id: id, snapshot_hash: infeasible.snapshot_hash }));
    expect(r.body).toEqual({ ok: true, status: 'infeasible', applied: true });
    const doc = readRun(mem.get(path)!) as unknown as Record<string, any>;
    expect(doc).toMatchObject({ status: 'infeasible', solverStatus: 'INFEASIBLE', resultHash: none.result_hash });
    expect((doc.result as { diagnostics: unknown[] }).diagnostics).toHaveLength(2);
    expect((doc.result as { selected: unknown[] }).selected).toEqual([]);
    expect(doc.expiresAt).toBeUndefined();
    expect(mem.list(`${path}/audit`).map(a => [a.from, a.to])).toEqual([['running', 'infeasible']]);
  });

  it('failed: the run fails with the reason', async () => {
    const r = await send(envelope('optimization.failed', { data: { reason: 'verification_failed' } }));
    expect(r.body).toMatchObject({ status: 'failed', applied: true });
    expect(stored()).toMatchObject({ status: 'failed', reason: 'verification_failed', result: null, resultHash: null });
    expect(audit()[0]).toMatchObject({ from: 'queued', to: 'failed', detail: { reason: 'verification_failed' } });
  });

  it('validation_failed: the run fails as a rejected snapshot', async () => {
    await send(envelope('optimization.validation_failed', { data: { reason: 'schema', errors: [{ code: 'bad_type', path: '$.currency' }] } }));
    expect(stored()).toMatchObject({
      status: 'failed', reason: 'snapshot_rejected', failure: { reason: 'schema', errors: [{ code: 'bad_type', path: '$.currency' }] },
    });
  });

  it('cancelled: the run is cancelled', async () => {
    await send(envelope('optimization.cancelled'));
    expect(stored()).toMatchObject({ status: 'cancelled' });
  });
});

describe('a result that cannot be trusted', () => {
  const rejectedWith = async (body: unknown, event = resultReady()) => {
    fetchRun.mockResolvedValue({ status: 200, body });
    const r = await send(event);
    expect(r).toEqual({ status: 200, body: { ok: true, status: 'failed', applied: true } });
    const doc = stored();
    expect(doc).toMatchObject({ status: 'failed', reason: 'result_rejected', result: null, resultHash: null });
    expect(doc.expiresAt).toBeUndefined();
    expect(audit().map(a => [a.from, a.to])).toEqual([['queued', 'failed']]);
    return (doc.failure as { reason: string }).reason;
  };

  it('a result changed after it was hashed', async () => {
    const tampered = clone(RESULT) as any;
    tampered.selected = ['p_a1', 'p_c3'];
    expect(await rejectedWith(engineRun(tampered))).toBe('result_hash');
  });

  it('a well-hashed result whose selection breaks a constraint', async () => {
    const forged = clone(RESULT) as any;
    forged.selected = ['p_a1', 'p_d4'];                       // the mandatory project dropped
    forged.result_hash = resultHashOf(forged);
    expect(await rejectedWith(engineRun(forged), resultReady(forged))).toBe('selection_mandatory');
  });

  it('a result that is not the one the event announced', async () => {
    const other = clone(RESULT) as any;
    other.objective_value += 0;                               // same result; the event names another hash
    expect(await rejectedWith(engineRun(other), resultReady(RESULT, { data: { result_hash: `sha256:${'1'.repeat(64)}`, solver_status: 'OPTIMAL' } })))
      .toBe('result_hash_announced');
  });

  it('a status announced as OPTIMAL for a FEASIBLE result', async () => {
    const feasible = clone(RESULT) as any;
    feasible.solver.status = 'FEASIBLE';
    feasible.result_hash = resultHashOf(feasible);
    expect(await rejectedWith(engineRun(feasible), resultReady(feasible, { data: { result_hash: feasible.result_hash, solver_status: 'OPTIMAL' } })))
      .toBe('solver_status_announced');
  });

  it('another run\'s record', async () => {
    expect(await rejectedWith(engineRun(RESULT, { run_id: 'run-other' }))).toBe('engine_run_identity');
    mem = memDb({ [RUN_PATH]: run() });
    expect(await rejectedWith(engineRun(RESULT, { org_id: 'org-other' }))).toBe('engine_run_identity');
  });

  it('a run the engine has no result for, or does not know', async () => {
    expect(await rejectedWith(engineRun(null))).toBe('engine_has_no_result');
    mem = memDb({ [RUN_PATH]: run() });
    fetchRun.mockResolvedValue({ status: 404, body: { error: 'not_found' } });
    await send(resultReady());
    expect(stored()).toMatchObject({ status: 'failed', reason: 'result_rejected', failure: { reason: 'engine_answered_404' } });
  });

  it('an undecided solve is a failure with its own reason, and nothing is stored as a result', async () => {
    const unknown = clone(RESULT) as any;
    Object.assign(unknown, { selected: [], not_selected: [], objective_value: null, best_bound: null, verification: null });
    unknown.solver.status = 'UNKNOWN';
    unknown.result_hash = resultHashOf(unknown);
    fetchRun.mockResolvedValue({ status: 200, body: engineRun(unknown) });
    await send(resultReady(unknown));
    expect(stored()).toMatchObject({ status: 'failed', reason: 'solver_unknown', solverStatus: 'UNKNOWN', result: null, resultHash: null });
  });
});

describe('the engine not answering', () => {
  it.each([
    ['unreachable', () => { throw new Error('ECONNREFUSED'); }],
    ['500', async () => ({ status: 500, body: null })],
    ['503', async () => ({ status: 503, body: { error: 'x' } })],
    ['429', async () => ({ status: 429, body: null })],
    ['408', async () => ({ status: 408, body: null })],
  ])('%s: asks for the event again and changes nothing', async (_name, answer) => {
    fetchRun.mockImplementation(answer as never);
    const ev = resultReady();
    expect(await send(ev)).toEqual({ status: 503, body: { error: 'engine_unavailable' } });
    expect(mem.writes).toEqual([]);
    expect(stored()).toMatchObject({ status: 'queued', lastEventSeq: 0 });
    // the same event, sent again once the engine answers, is applied
    fetchRun.mockImplementation(async () => ({ status: 200, body: engineRun() }));
    expect((await send(ev)).body).toMatchObject({ status: 'awaiting_approval', applied: true });
  });
});

describe('delivery at least once, in any order', () => {
  it('applies an event once however often it arrives', async () => {
    const ev = resultReady();
    await send(ev);
    const after = clone(stored());
    const writes = mem.writes.length;
    for (let i = 0; i < 3; i += 1) {
      expect(await send(ev)).toEqual({ status: 200, body: { ok: true, duplicate: true } });
    }
    expect(mem.writes).toHaveLength(writes);
    expect(clone(stored())).toEqual(after);
    expect(audit()).toHaveLength(2);
    expect(markers()).toHaveLength(1);
    expect(fetchRun).toHaveBeenCalledOnce();                   // a duplicate does not ask the engine again
  });

  it('a result that arrives before "started" lands; the late "started" changes nothing', async () => {
    const started = envelope('optimization.started');          // seq 1
    const result = resultReady();                              // seq 2
    expect((await send(result)).body).toMatchObject({ status: 'awaiting_approval' });
    expect(await send(started)).toEqual({ status: 200, body: { ok: true, stale: true } });
    expect(stored()).toMatchObject({ status: 'awaiting_approval', lastEventSeq: 2 });
    expect(audit().map(a => [a.from, a.to])).toEqual([['queued', 'solved'], ['solved', 'awaiting_approval']]);
    expect(markers()).toHaveLength(2);                         // seen, so a third delivery is a duplicate
    expect((await send(started)).body).toEqual({ ok: true, duplicate: true });
  });

  it('never lets an older event undo a newer one', async () => {
    const progress = envelope('optimization.progress', { data: { stage: 'Discover' } });   // seq 1
    const started = envelope('optimization.started');                                       // seq 2
    const failed = envelope('optimization.failed', { data: { reason: 'internal' } });       // seq 3
    await send(failed);
    await send(started);
    await send(progress);
    expect(stored()).toMatchObject({ status: 'failed', lastEventSeq: 3 });
    expect(stored().engineStage).toBeUndefined();
    expect(audit()).toHaveLength(1);
  });

  it('a late result for a cancelled run is ignored, and the engine is not asked', async () => {
    mem = memDb({ [RUN_PATH]: run({ status: 'cancelled', lastEventSeq: 3 }) });
    n = 3;
    expect((await send(resultReady())).body).toEqual({ ok: true, status: 'cancelled', applied: false });
    expect(stored()).toMatchObject({ status: 'cancelled', result: null, resultHash: null, lastEventSeq: 4 });
    expect(fetchRun).not.toHaveBeenCalled();
    expect(audit()).toHaveLength(0);
  });

  it.each(['awaiting_approval', 'approved', 'applied', 'rejected', 'expired', 'infeasible', 'failed'])(
    'no event moves a run that is %s', async (status) => {
      for (const name of ['optimization.started', 'optimization.failed', 'optimization.cancelled', 'optimization.validation_failed',
        'optimization.result_ready', 'optimization.approval_needed', 'optimization.completed', 'optimization.progress']) {
        // the two exceptions have their own test below
        if (name === 'optimization.failed' && (status === 'awaiting_approval' || status === 'approved')) continue;
        if (name === 'optimization.cancelled' && status === 'awaiting_approval') continue;
        mem = memDb({ [RUN_PATH]: run({ status, resultHash: 'sha256:kept', resultJson: '{"kept":true}' }) });
        const r = await send(envelope(name, { data: { reason: 'internal', stage: 'Ship', outcome: 'approved', result_hash: RESULT.result_hash } }));
        expect(r.body).toMatchObject({ ok: true, status, applied: false });
        expect(stored()).toMatchObject({ status, resultHash: 'sha256:kept', result: { kept: true } });
        expect(audit()).toHaveLength(0);
      }
      expect(fetchRun).not.toHaveBeenCalled();
    });

  it.each([
    ['optimization.failed', 'awaiting_approval', 'failed'],
    ['optimization.failed', 'approved', 'failed'],
    ['optimization.cancelled', 'awaiting_approval', 'cancelled'],
  ])('%s ends a run that is %s: what the engine no longer holds is never applied', async (name, from, to) => {
    mem = memDb({ [RUN_PATH]: run({ status: from, resultHash: 'sha256:kept', pendingDecision: { outcome: 'approved' } }) });
    expect((await send(envelope(name, { data: { reason: 'verification_failed' } }))).body).toMatchObject({ status: to, applied: true });
    expect(stored()).toMatchObject({ status: to, pendingDecision: null });
    expect(audit()[0]).toMatchObject({ actor: 'aidos', from, to });
  });

  it('a run stored before it was sent takes the engine\'s first events: they say it was accepted', async () => {
    mem = memDb({ [RUN_PATH]: run({ status: 'validating' }) });
    await send(envelope('optimization.started'));
    expect(stored()).toMatchObject({ status: 'running', lastEventSeq: 1 });
    await send(resultReady());
    expect(stored()).toMatchObject({ status: 'awaiting_approval', resultHash: RESULT.result_hash });
    expect(audit().map(a => `${a.from}>${a.to}`)).toEqual(
      ['validating>queued', 'queued>running', 'running>solved', 'solved>awaiting_approval']);
  });

  it('"completed" approves nothing: the decision is this app\'s own', async () => {
    mem = memDb({ [RUN_PATH]: run({ status: 'awaiting_approval' }) });
    await send(envelope('optimization.completed', { data: { outcome: 'approved', result_hash: RESULT.result_hash } }));
    expect(stored().status).toBe('awaiting_approval');
    expect(stored().decision).toBeUndefined();
  });
});

describe('an event that is refused', () => {
  it('for another organization: 409, audited, the run untouched', async () => {
    const before = clone(stored());
    const r = await send(envelope('optimization.started', { org_id: 'org-other' }));
    expect(r).toEqual({ status: 409, body: { error: 'org_mismatch' } });
    expect(clone(stored())).toEqual(before);
    expect(markers()).toHaveLength(0);
    expect(audit()).toHaveLength(1);
    expect(audit()[0]).toMatchObject({ actor: 'aidos', action: 'event.org_mismatch', from: 'queued', to: 'queued', detail: { eventId: 'evt_1', seq: 1 } });
    // the audit entry does not repeat the organization the event claimed
    expect(JSON.stringify(audit()[0])).not.toContain('org-other');
  });

  it('for another snapshot: 409, audited, the run untouched, the engine not asked', async () => {
    const r = await send(resultReady(RESULT, { snapshot_hash: `sha256:${'0'.repeat(64)}` }));
    expect(r).toEqual({ status: 409, body: { error: 'snapshot_mismatch' } });
    expect(stored()).toMatchObject({ status: 'queued', lastEventSeq: 0, result: null });
    expect(audit()[0]).toMatchObject({ action: 'event.snapshot_mismatch' });
    expect(fetchRun).not.toHaveBeenCalled();
  });

  it('for a run that does not exist: 404 and nothing is created', async () => {
    const r = await send(envelope('optimization.started', { external_id: 'run-nowhere' }));
    expect(r).toEqual({ status: 404, body: { error: 'unknown_run' } });
    expect(mem.writes).toEqual([]);
    expect(mem.get('optimizationRuns/run-nowhere')).toBeUndefined();
  });

  it.each([
    ['version 1', { v: 1 }, 'v'],
    ['no sequence', { seq: undefined }, 'seq'],
    ['a run id that is a path', { external_id: `${RUN_ID}/audit/x` }, 'external_id'],
    ['an event id that is a path', { event_id: '../x' }, 'event_id'],
    ['no snapshot hash', { snapshot_hash: '' }, 'snapshot_hash'],
  ])('with %s: 400 and nothing is read or written', async (_name, patch, field) => {
    const r = await send(envelope('optimization.started', patch));
    expect(r).toEqual({ status: 400, body: { error: 'bad_event', field } });
    expect(mem.writes).toEqual([]);
  });

  it('with a name this version does not know: acknowledged, ignored, nothing written', async () => {
    const r = await send(envelope('optimization.reoptimized', { data: { anything: true } }));
    expect(r).toEqual({ status: 200, body: { ok: true, ignored: true } });
    expect(mem.writes).toEqual([]);
    expect(stored()).toMatchObject({ status: 'queued', lastEventSeq: 0 });
  });
});

describe('where an event may write', () => {
  it('only the run, its event markers and its audit trail — never the organization\'s decisions', async () => {
    mem = memDb({
      [RUN_PATH]: run(),
      [`organizations/${ORG}/decisions/d1`]: { title: 'kept', status: 'pending' },
      [`organizations/${ORG}/projects/p_a1`]: { status: 'planned', budget: 767000 },
    });
    await send(envelope('optimization.started'));
    await send(envelope('optimization.progress', { data: { stage: 'Decide' } }));
    await send(envelope('optimization.approval_needed', { data: { result_hash: RESULT.result_hash } }));
    await send(resultReady());
    await send(envelope('optimization.completed', { data: { outcome: 'approved', result_hash: RESULT.result_hash } }));
    await send(envelope('optimization.started', { org_id: 'org-other' }));
    expect(stored().status).toBe('awaiting_approval');
    expect(mem.writtenOutside(RUN_PATH)).toEqual([]);
    expect(Array.from(mem.docs.keys()).filter(k => k.includes('/decisions/'))).toEqual([`organizations/${ORG}/decisions/d1`]);
    expect(mem.get(`organizations/${ORG}/projects/p_a1`)).toEqual({ status: 'planned', budget: 767000 });
    // every write is the run itself, a marker, or an audit entry
    mem.writes.forEach(w => expect(w).toMatch(new RegExp(`^(update ${RUN_PATH}|create ${RUN_PATH}/events/evt_\\d+|(create|set) ${RUN_PATH}/audit/auto-\\d+)$`)));
  });

  it('keeps the snapshot and who asked for the run exactly as they were', async () => {
    const before = clone(stored());
    await send(envelope('optimization.started'));
    await send(resultReady());
    const after = clone(stored());
    expect(after.snapshot).toEqual(before.snapshot);
    expect(after.snapshotHash).toBe(before.snapshotHash);
    expect(after.orgId).toBe(before.orgId);
    expect(after.requestedBy).toBe(before.requestedBy);
  });
});

describe('the approval window', () => {
  it('is a whole number of days from configuration, and nothing when it is not set', () => {
    expect(approvalWindowDays({ OPTIMIZATION_APPROVAL_WINDOW_DAYS: '14' })).toBe(14);
    expect(approvalWindowDays({ OPTIMIZATION_APPROVAL_WINDOW_DAYS: ' 7 ' })).toBe(7);
    expect(approvalWindowDays({})).toBeNull();
    ['', '0', '-3', '1.5', 'two', '14d', '99999'].forEach(v => expect(approvalWindowDays({ OPTIMIZATION_APPROVAL_WINDOW_DAYS: v })).toBeNull());
  });
});
