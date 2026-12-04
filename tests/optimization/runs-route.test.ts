import { createHmac } from 'node:crypto';
import { NextRequest } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import input from '../fixtures/optimization/portfolio-01.input.json';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import { MAX_RUN_CANDIDATES, MAX_STORED_BLOCKERS } from '@/lib/optimization/limits';
import { DECISION_SETTLE_MS } from '@/lib/optimization/reconcile';
import { resultHashOf } from '@/lib/optimization/result';
import { readRun } from '@/lib/optimization/stored';
import { FakeEngine, resultFor, type EngineRun } from './_fakeEngine';
import { memDb, type MemDb } from './_memDb';

const wired = vi.hoisted(() => ({
  db: null as unknown, auth: null as unknown, configured: true,
  fetch: null as unknown as (path: string, init?: RequestInit) => Promise<Response>,
}));
vi.mock('@/lib/firebase/admin', () => ({ adminAuth: () => wired.auth, adminDb: () => wired.db }));
vi.mock('@/lib/nasaq/server', () => ({
  NASAQ_URL: 'http://engine.test',
  nasaqConfigured: () => wired.configured,
  nasaqFetch: (path: string, init?: RequestInit) => wired.fetch(path, init),
}));

import { POST as eventsPOST } from '@/app/api/nasaq/events/route';
import { PUT as profilePUT } from '@/app/api/optimization/profiles/[profileId]/route';
import { POST as profilesPOST } from '@/app/api/optimization/profiles/route';
import { POST as applyPOST } from '@/app/api/optimization/runs/[runId]/apply/route';
import { POST as cancelPOST } from '@/app/api/optimization/runs/[runId]/cancel/route';
import { POST as decisionPOST } from '@/app/api/optimization/runs/[runId]/decision/route';
import { DELETE as draftDELETE, PUT as draftPUT } from '@/app/api/optimization/runs/[runId]/draft/route';
import { GET as runGET } from '@/app/api/optimization/runs/[runId]/route';
import { POST as stalePOST } from '@/app/api/optimization/runs/[runId]/stale-check/route';
import { POST as runsPOST } from '@/app/api/optimization/runs/route';
import { GET as settingsGET, PUT as settingsPUT } from '@/app/api/optimization/settings/route';

const ORG = 'org-fixture';
const API_KEY = 'test-api-key';
const INPUTS = input.inputs as Record<string, unknown>;
const CANDIDATES = ['p_a1', 'p_b2', 'p_c3', 'p_d4'];
const SELECTED = ['p_a1', 'p_c3', 'p_d4'];
const USERS: Record<string, Record<string, unknown>> = {
  director: { orgId: ORG, role: 'pmo_director', isActive: true, displayName: 'مدير المكتب' },
  admin: { orgId: ORG, role: 'org_admin', isActive: true, displayName: 'Second Director' },
  pm: { orgId: ORG, role: 'project_manager', isActive: true, displayName: 'PM' },
  inactive: { orgId: ORG, role: 'org_admin', isActive: false, displayName: 'Gone' },
  platform: { orgId: ORG, role: 'platform_admin', isActive: true, displayName: 'Platform' },
  stranger: { orgId: 'org-other', role: 'org_admin', isActive: true, displayName: 'Stranger' },
};

let mem: MemDb;
let engine: FakeEngine;

const projectPath = (id: string, org = ORG) => `organizations/${org}/projects/${id}`;
const seed = () => ({
  ...Object.fromEntries(Object.entries(USERS).map(([id, u]) => [`users/${id}`, u])),
  ...Object.fromEntries(input.projects.map(({ id, ...rest }) => [projectPath(id), { ...rest, name: { ar: 'مشروع', en: 'Project' } }])),
});

beforeEach(() => {
  vi.stubEnv('NASAQ_API_KEY', API_KEY);
  vi.stubEnv('NASAQ_PMO_WEBHOOK_SECRET', '');
  vi.stubEnv('OPTIMIZATION_APPROVAL_WINDOW_DAYS', '');
  mem = memDb(seed());
  engine = new FakeEngine();
  wired.db = mem.db;
  wired.configured = true;
  wired.fetch = engine.fetch;
  wired.auth = { verifyIdToken: async (t: string) => { if (!USERS[t]) throw new Error('bad token'); return { uid: t }; } };
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

// ── requests ─────────────────────────────────────────────────────────────────

const request = (method: string, body: unknown, who: string | null) => new NextRequest('http://localhost/api/optimization', {
  method,
  headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${who}` } : {}) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
type Reply = { status: number; body: any };
const read = async (r: Response): Promise<Reply> => ({ status: r.status, body: await r.json() });
const run = (id: string) => ({ params: { runId: id } });

const start = async (body: unknown = { inputs: INPUTS }, who: string | null = 'director') => read(await runsPOST(request('POST', body, who)));
const get = async (id: string, who: string | null = 'director') => read(await runGET(request('GET', undefined, who), run(id)));
const decide = async (id: string, body: unknown, who: string | null = 'director') => read(await decisionPOST(request('POST', body, who), run(id)));
const apply = async (id: string, who: string | null = 'director') => read(await applyPOST(request('POST', undefined, who), run(id)));
const cancel = async (id: string, who: string | null = 'director') => read(await cancelPOST(request('POST', undefined, who), run(id)));
const stale = async (id: string, who: string | null = 'director') => read(await stalePOST(request('POST', undefined, who), run(id)));
const save = async (id: string, body: unknown, who: string | null = 'director') => read(await draftPUT(request('PUT', body, who), run(id)));
const discard = async (id: string, who: string | null = 'director') => read(await draftDELETE(request('DELETE', undefined, who), run(id)));

const stored = (id: string) => readRun(mem.get(`optimizationRuns/${id}`)!) as unknown as Record<string, any>;
const auditOf = (id: string) => mem.list(`optimizationRuns/${id}/audit`) as Record<string, any>[];
const path = (id: string) => auditOf(id).filter(a => a.from !== a.to).map(a => `${a.from ?? '-'}>${a.to}`);
const projectWrites = () => mem.writes.filter(w => w.split(' ')[1].startsWith('organizations/'));
const patchProject = (id: string, patch: Record<string, unknown>) => mem.docs.set(projectPath(id), { ...mem.get(projectPath(id)), ...patch });

/** A run that has reached the approval gate. */
async function atGate(solveAs: 'OPTIMAL' | 'FEASIBLE' = 'OPTIMAL') {
  engine.solveAs = solveAs;
  const r = await start();
  expect(r.body.run.status).toBe('awaiting_approval');
  return { id: r.body.run.id as string, resultHash: r.body.run.resultHash as string };
}
async function approved() {
  const g = await atGate();
  expect((await decide(g.id, { outcome: 'approved', resultHash: g.resultHash })).body.run.status).toBe('approved');
  return g;
}

let eventNo = 0;
/** One of the engine's events, signed and sent to the real receiver. Returns what the receiver answered. */
async function sendEvent(r: EngineRun, event: string): Promise<number> {
  const body = JSON.stringify({
    v: 2, event_id: `evt_${++eventNo}`, event, target_type: 'optimization_run', external_id: r.run_id, org_id: r.org_id,
    aidos_run_id: `opt-${r.run_id}`, seq: r.event_seq, snapshot_hash: r.snapshot_hash,
    data: event === 'optimization.result_ready' ? { result_hash: r.result_hash, solver_status: r.solver_status }
      : event === 'optimization.failed' ? { reason: r.reason } : {},
    ts: Math.floor(Date.now() / 1000),
  });
  const ts = String(Math.floor(Date.now() / 1000));
  const answer = await eventsPOST(new NextRequest('http://localhost/api/nasaq/events', {
    method: 'POST', body,
    headers: { 'x-nasaq-timestamp': ts, 'x-nasaq-signature': createHmac('sha256', API_KEY).update(`${ts}.${body}`).digest('hex') },
  }));
  return answer.status;
}

/** The engine's events arrive while the engine is still answering. */
function eventsArrive() {
  engine.deliver = async (r: EngineRun, event: string) => { expect(await sendEvent(r, event)).toBe(200); };
}

// ── who ──────────────────────────────────────────────────────────────────────

describe('who may call each route', () => {
  const ROUTES: [string, (id: string, who: string | null) => Promise<Reply>, 'view' | 'write', boolean][] = [
    ['start', (_id, who) => start({ inputs: INPUTS }, who), 'write', false],
    ['get', (id, who) => get(id, who), 'view', true],
    ['decision', (id, who) => decide(id, { outcome: 'approved', resultHash: 'x' }, who), 'write', true],
    ['apply', (id, who) => apply(id, who), 'write', true],
    ['cancel', (id, who) => cancel(id, who), 'write', true],
    ['stale-check', (id, who) => stale(id, who), 'view', true],
    ['save draft', (id, who) => save(id, { inputs: INPUTS }, who), 'write', true],
    ['discard draft', (id, who) => discard(id, who), 'write', true],
    ['create profile', async (_id, who) => read(await profilesPOST(request('POST', {}, who))), 'write', false],
    ['update profile', async (_id, who) => read(await profilePUT(request('PUT', {}, who), { params: { profileId: 'p1' } })), 'write', false],
    ['read settings', async (_id, who) => read(await settingsGET(request('GET', undefined, who))), 'view', false],
    ['write settings', async (_id, who) => read(await settingsPUT(request('PUT', { explain: true }, who))), 'write', false],
  ];

  it.each(ROUTES)('%s: refuses a stranger to the organization, a lesser role and no sign-in, and changes nothing', async (_name, call, kind, onRun) => {
    const { id } = await atGate();
    const before = mem.writes.length;
    const asked = engine.calls.length;
    for (const [who, status] of [[null, 401], ['nobody', 401], ['pm', 403], ['inactive', 403]] as const) {
      expect((await call(id, who)).status, `${who}`).toBe(status);
    }
    if (kind === 'write') expect((await call(id, 'platform')).status).toBe(403);
    if (onRun) {
      // another organization's run is not found, not forbidden
      expect(await call(id, 'stranger')).toMatchObject({ status: 404, body: { error: 'not_found' } });
    }
    expect(mem.writes.length).toBe(before);
    expect(engine.calls.length).toBe(asked);
  });

  it('lets a platform admin view their own organization\'s run, and no other', async () => {
    const { id } = await atGate();
    expect((await get(id, 'platform')).status).toBe(200);
    expect((await stale(id, 'platform')).status).toBe(200);
  });

  it('takes the organization from the caller, and an id that is a path is no run', async () => {
    expect(await start({ inputs: INPUTS, orgId: 'org-other' })).toMatchObject({ status: 400, body: { error: 'unknown_field', fields: ['orgId'] } });
    for (const id of ['../users', 'a/b', 'nope']) expect((await get(id)).status).toBe(404);
  });
});

// ── starting ─────────────────────────────────────────────────────────────────

describe('starting a run', () => {
  it('stores the run and its snapshot before sending, then takes the answer', async () => {
    let whenSent: Record<string, any> | null = null;
    engine.beforeCreate = (body) => { whenSent = stored(body.run_id); };
    const r = await start();
    expect(r.status).toBe(201);
    expect(whenSent).toMatchObject({ status: 'validating', orgId: ORG, snapshotHash: golden.snapshot_hash });
    expect(whenSent!.snapshot).toEqual(golden.snapshot);
    const id = r.body.run.id;
    expect(r.body.run).toMatchObject({
      status: 'awaiting_approval', solverStatus: 'OPTIMAL', requestedBy: 'director', requestedByName: 'مدير المكتب',
      snapshotHash: golden.snapshot_hash, expiresAt: null, explain: false,
    });
    expect(r.body.run.result.selected).toEqual(SELECTED);
    expect(path(id)).toEqual(['->draft', 'draft>validating', 'validating>queued', 'queued>solved', 'solved>awaiting_approval']);
    expect(engine.runs.get(id)!.snapshot).toEqual(golden.snapshot);
    expect(projectWrites()).toEqual([]);
  });

  it('reaches the same state when the events arrive while the request is still being answered', async () => {
    eventsArrive();
    const r = await start();
    expect(r.status).toBe(201);
    expect(r.body.run.status).toBe('awaiting_approval');
    expect(path(r.body.run.id)).toEqual(
      ['->draft', 'draft>validating', 'validating>queued', 'queued>running', 'running>solved', 'solved>awaiting_approval']);
  });

  it('sends nothing when the data blocks the run, and says what blocks it', async () => {
    patchProject('p_a1', { budget: undefined });
    mem.docs.set(projectPath('p_a1'), Object.fromEntries(Object.entries(mem.get(projectPath('p_a1'))!).filter(([, v]) => v !== undefined)));
    const r = await start();
    expect(r.status).toBe(200);
    expect(r.body.run).toMatchObject({ status: 'blocked', snapshot: null, snapshotHash: null });
    expect(r.body.run.blockers).toEqual([expect.objectContaining({ code: 'missing_budget', projectId: 'p_a1' })]);
    expect(engine.calls).toEqual([]);
  });

  it('stores the first blockers of a very long list and their number, and answers with all of them', async () => {
    const extra = MAX_STORED_BLOCKERS + 100;
    for (let i = 0; i < extra; i++) mem.docs.set(projectPath(`bare_${i}`), { ref: `B-${i}`, status: 'planned', strategicScore: { overall: 1 } });
    const r = await start({ inputs: { currency: 'SAR', budgetCapMinor: 10 ** 12, objective: { mode: 'overall_only' }, timeLimitS: 30 } });
    expect(r.status).toBe(200);
    const all = r.body.readiness.blockers.length;
    expect(all).toBeGreaterThanOrEqual(extra);
    expect(r.body.run).toMatchObject({ status: 'blocked', blockersTotal: all });
    expect(r.body.run.blockers).toEqual(r.body.readiness.blockers.slice(0, MAX_STORED_BLOCKERS));
    const id = r.body.run.id;
    expect(stored(id).blockers).toHaveLength(MAX_STORED_BLOCKERS);
    expect((await get(id)).body.run.blockersTotal).toBe(all);
    // editing the run clears what blocked it
    expect((await save(id, { inputs: INPUTS })).body.run).toMatchObject({ status: 'draft', blockers: [], blockersTotal: 0 });
  });

  it('keeps an organization named inside the inputs as an input error', async () => {
    const r = await start({ inputs: { ...INPUTS, orgId: 'org-other' } });
    expect(r.body.run).toMatchObject({ status: 'blocked', orgId: ORG, inputErrors: [expect.objectContaining({ code: 'unknown_field', ids: ['orgId'] })] });
    expect(engine.calls).toEqual([]);
  });

  it('blocks more candidates than one transaction could apply', async () => {
    for (let i = 0; i < MAX_RUN_CANDIDATES; i++) {
      mem.docs.set(projectPath(`many_${i}`), { ref: `M-${i}`, status: 'planned', budget: 0.001, strategicScore: { overall: 1 } });
    }
    const r = await start({ inputs: { currency: 'SAR', budgetCapMinor: 10 ** 12, objective: { mode: 'overall_only' }, timeLimitS: 30 } });
    expect(r.body.run.status).toBe('blocked');
    expect(r.body.run.blockers).toEqual([expect.objectContaining({ code: 'exceeds_limits', limit: 'candidates', max: MAX_RUN_CANDIDATES })]);
    expect(engine.calls).toEqual([]);
  });

  it('keeps the run a draft when no engine is configured', async () => {
    wired.configured = false;
    const r = await start();
    expect(r).toMatchObject({ status: 503, body: { error: 'nasaq_not_configured' } });
    expect(stored(r.body.runId)).toMatchObject({ status: 'draft', snapshotHash: null, inputs: INPUTS });
    expect(engine.calls).toEqual([]);
  });

  it('is not queued when the engine cannot be reached, and sends the same frozen snapshot on retry', async () => {
    engine.down = true;
    const r = await start();
    expect(r).toMatchObject({ status: 503, body: { error: 'engine_unreachable' } });
    const id = r.body.runId;
    expect(stored(id)).toMatchObject({ status: 'validating', snapshotHash: golden.snapshot_hash, result: null });
    expect(path(id)).not.toContain('validating>queued');
    expect(await start({ draftId: id, inputs: INPUTS })).toMatchObject({ status: 409, body: { error: 'not_editable' } });

    patchProject('p_a1', { budget: 99 });                       // the retry does not rebuild
    engine.down = false;
    const again = await start({ draftId: id });
    expect(again.status).toBe(201);
    expect(again.body.run).toMatchObject({ id, status: 'awaiting_approval', snapshotHash: golden.snapshot_hash });
  });

  it.each([
    ['the solver is unavailable', { status: 503, body: { error: 'solver_unavailable' } }, 'solver_unavailable'],
    ['the engine rejects the snapshot', { status: 422, body: { error: 'snapshot_rejected', details: ['$.x: bad'] } }, 'snapshot_rejected'],
    ['the engine holds this id with another snapshot', { status: 409, body: { error: 'snapshot_hash_mismatch' } }, 'internal'],
  ])('fails the run, with no selection anywhere, when %s', async (_name, answer, reason) => {
    engine.answer.create = answer;
    const r = await start();
    expect(r.status).toBe(200);
    expect(r.body.run).toMatchObject({ status: 'failed', reason, result: null, resultHash: null });
    expect(path(r.body.run.id)).not.toContain('validating>queued');
  });

  it.each([
    ['the engine\'s run API is closed', { status: 404, body: { error: 'not found' } }, 'engine_not_available'],
    ['the key is refused', { status: 401, body: {} }, 'engine_not_available'],
    ['the engine is paused', { status: 423, body: {} }, 'engine_paused'],
    ['the engine errors', { status: 500, body: {} }, 'engine_unreachable'],
    ['the answer is about another run', { status: 201, body: { run_id: 'other' } }, 'engine_bad_response'],
  ])('leaves the run unsent when %s', async (_name, answer, error) => {
    engine.answer.create = answer;
    const r = await start();
    expect(r).toMatchObject({ status: 503, body: { error, run: { status: 'validating', result: null } } });
  });

  it('refuses a result that is not the document its hash names', async () => {
    engine.tamper = (result) => { result.objective_value += 1; };
    const r = await start();
    expect(r.body.run).toMatchObject({ status: 'failed', reason: 'result_rejected', result: null, resultHash: null });
  });

  it('refuses a selection that breaks the frozen snapshot, however well it is hashed', async () => {
    engine.tamper = (result) => {
      result.selected = ['p_a1', 'p_b2', 'p_c3', 'p_d4'];
      result.result_hash = resultHashOf(result);
    };
    const r = await start();
    expect(r.body.run).toMatchObject({ status: 'failed', reason: 'result_rejected', failure: { reason: 'selection_exclusions' } });
  });

  it('keeps FEASIBLE as FEASIBLE and INFEASIBLE as a run with no plan', async () => {
    expect((await atGate('FEASIBLE')).resultHash).toBeTruthy();
    engine.solveAs = 'INFEASIBLE';
    const r = await start();
    expect(r.body.run).toMatchObject({ status: 'infeasible', solverStatus: 'INFEASIBLE' });
    expect(r.body.run.result.selected).toEqual([]);
  });

  it('asks for an explanation only when the organization turned it on', async () => {
    await start();
    expect((await read(await settingsPUT(request('PUT', { explain: true }, 'director')))).body).toMatchObject({ explain: true });
    const r = await start();
    expect(Array.from(engine.runs.values()).map(x => x.explain)).toEqual([false, true]);
    expect(stored(r.body.run.id).explain).toBe(true);
  });

  it('links a scenario to its parent, and only to one of this organization', async () => {
    const parent = await atGate();
    const child = await start({ inputs: INPUTS, parentRunId: parent.id, scenarioLabel: '  budget +15%  ' });
    expect(child.body.run).toMatchObject({ parentRunId: parent.id, scenarioLabel: 'budget +15%' });
    expect(await start({ inputs: INPUTS, parentRunId: parent.id }, 'stranger')).toMatchObject({ status: 404, body: { error: 'unknown_parent' } });
    expect(await start({ inputs: INPUTS, profileId: 'nope' })).toMatchObject({ status: 404, body: { error: 'unknown_profile' } });
  });

  it.each([
    ['not an object', [1]],
    ['no inputs and no draft', {}],
    ['inputs that are a list', { inputs: [] }],
    ['a draft id that is a path', { draftId: 'a/b' }],
  ])('creates nothing for a request that is %s', async (_name, body) => {
    expect((await start(body)).status).toBe(400);
    expect(mem.writes).toEqual([]);
  });
});

// ── drafts ───────────────────────────────────────────────────────────────────

describe('drafts', () => {
  it('saves without validating or sending, edits, starts and discards', async () => {
    const saved = await start({ inputs: { currency: 'SAR' }, saveOnly: true });
    expect(saved).toMatchObject({ status: 201, body: { run: { status: 'draft', inputs: { currency: 'SAR' } } } });
    const id = saved.body.run.id;
    expect(await save(id, { inputs: INPUTS, scenarioLabel: 'A' })).toMatchObject({ status: 200, body: { run: { status: 'draft', inputs: INPUTS, scenarioLabel: 'A' } } });
    expect(engine.calls).toEqual([]);
    expect((await start({ draftId: id })).body.run).toMatchObject({ id, status: 'awaiting_approval' });
    expect(await save(id, { inputs: INPUTS })).toMatchObject({ status: 409, body: { error: 'not_editable' } });
    expect(await discard(id)).toMatchObject({ status: 409 });
  });

  it('brings a blocked run back to a draft when it is edited, and discards it with its trail kept', async () => {
    const blocked = await start({ inputs: { ...INPUTS, timeLimitS: 0 } });
    const id = blocked.body.run.id;
    expect((await save(id, { inputs: INPUTS })).body.run).toMatchObject({ status: 'draft', inputErrors: [], blockers: [] });
    expect(path(id)).toEqual(['->draft', 'draft>validating', 'validating>blocked', 'blocked>draft']);
    expect(await discard(id)).toEqual({ status: 200, body: { ok: true } });
    expect(mem.get(`optimizationRuns/${id}`)).toBeUndefined();
    expect(auditOf(id).at(-1)).toMatchObject({ action: 'run.discard', actor: 'director' });
  });
});

// ── viewing and reconciliation ───────────────────────────────────────────────

describe('viewing a run', () => {
  it('brings a run to the right state when every event was lost', async () => {
    engine.lazy = true;
    const r = await start();
    expect(r.body.run.status).toBe('queued');
    const seen = await get(r.body.run.id);
    expect(seen.body).toMatchObject({ engine: 'ok', run: { status: 'awaiting_approval', solverStatus: 'OPTIMAL' } });
  });

  it('finds a run the engine accepted although the answer was lost', async () => {
    engine.loseAnswer = ['create'];
    const r = await start();
    expect(r.status).toBe(503);
    engine.loseAnswer = [];
    expect((await get(r.body.runId)).body.run.status).toBe('awaiting_approval');
  });

  it('changes nothing when the engine cannot be asked', async () => {
    engine.lazy = true;
    const id = (await start()).body.run.id;
    engine.down = true;
    const before = mem.writes.length;
    expect((await get(id)).body).toMatchObject({ engine: 'unreachable', run: { status: 'queued' } });
    engine.down = false;
    wired.configured = false;
    expect((await get(id)).body.engine).toBe('not_configured');
    expect(mem.writes.length).toBe(before);
  });

  it('leaves a run that never arrived as validating', async () => {
    engine.down = true;
    const id = (await start()).body.runId;
    engine.down = false;
    expect((await get(id)).body).toMatchObject({ engine: 'unknown_run', run: { status: 'validating' } });
  });

  it('writes nothing when the engine holds nothing new', async () => {
    const { id } = await atGate();
    const before = mem.writes.length;
    await get(id);
    expect(mem.writes.length).toBe(before);
  });

  it('takes no approval from the engine that nobody recorded here', async () => {
    const { id, resultHash } = await atGate();
    const held = engine.runs.get(id)!;
    Object.assign(held, { status: 'completed', event_seq: held.event_seq + 1, decision: { outcome: 'approved', approver: { uid: 'director', name: 'x' }, result_hash: resultHash } });
    expect((await get(id)).body.run).toMatchObject({ status: 'awaiting_approval' });
    expect(stored(id).decision).toBeUndefined();
  });

  it('fails a run the engine reports as failed', async () => {
    engine.lazy = true;
    const id = (await start()).body.run.id;
    Object.assign(engine.runs.get(id)!, { status: 'failed', reason: 'solver_unknown', event_seq: 2 });
    engine.answer.get = { status: 200, body: engine.public(engine.runs.get(id)!) };
    expect((await get(id)).body.run).toMatchObject({ status: 'failed', reason: 'solver_unknown', result: null });
  });
});

// ── the decision ─────────────────────────────────────────────────────────────

describe('deciding', () => {
  it('records the approval once the engine has it, with who and why, and applies nothing', async () => {
    const { id, resultHash } = await atGate();
    const r = await decide(id, { outcome: 'approved', resultHash, rationale: ' ok ' });
    expect(r.status).toBe(200);
    expect(r.body.run).toMatchObject({
      status: 'approved', pendingDecision: null,
      decision: { outcome: 'approved', by: 'director', byName: 'مدير المكتب', rationale: 'ok', acknowledgedNotOptimal: false },
    });
    expect(engine.runs.get(id)!.decision).toMatchObject({ approver: { uid: 'director', name: 'مدير المكتب' }, result_hash: resultHash });
    expect(auditOf(id).at(-1)).toMatchObject({ actor: 'director', action: 'decision.approved', from: 'awaiting_approval', to: 'approved' });
    expect(projectWrites()).toEqual([]);
  });

  it('needs a reason to reject', async () => {
    const { id, resultHash } = await atGate();
    expect(await decide(id, { outcome: 'rejected', resultHash, rationale: '   ' })).toMatchObject({ status: 422, body: { error: 'rationale_required' } });
    expect((await decide(id, { outcome: 'rejected', resultHash, rationale: 'Too concentrated' })).body.run)
      .toMatchObject({ status: 'rejected', decision: { rationale: 'Too concentrated' } });
  });

  it('needs a FEASIBLE plan to be acknowledged as not proven optimal before approval, not before rejection', async () => {
    const { id, resultHash } = await atGate('FEASIBLE');
    expect(await decide(id, { outcome: 'approved', resultHash })).toMatchObject({ status: 422, body: { error: 'acknowledgement_required' } });
    expect(engine.calls.filter(c => c.endsWith('/decision'))).toEqual([]);
    expect((await decide(id, { outcome: 'approved', resultHash, acknowledgedNotOptimal: true })).body.run)
      .toMatchObject({ status: 'approved', solverStatus: 'FEASIBLE', decision: { acknowledgedNotOptimal: true } });
    const other = await atGate('FEASIBLE');
    expect((await decide(other.id, { outcome: 'rejected', resultHash: other.resultHash, rationale: 'no' })).body.run.status).toBe('rejected');
  });

  it('refuses a decision about another result, without telling the engine', async () => {
    const { id } = await atGate();
    expect(await decide(id, { outcome: 'approved', resultHash: `sha256:${'0'.repeat(64)}` }))
      .toMatchObject({ status: 409, body: { error: 'result_hash_mismatch' } });
    expect(engine.calls.filter(c => c.endsWith('/decision'))).toEqual([]);
  });

  it('records one decision sent twice once', async () => {
    const { id, resultHash } = await atGate();
    await decide(id, { outcome: 'approved', resultHash });
    expect(await decide(id, { outcome: 'approved', resultHash })).toMatchObject({ status: 200, body: { repeated: true } });
    expect(await decide(id, { outcome: 'rejected', resultHash, rationale: 'no' })).toMatchObject({ status: 409, body: { error: 'not_at_gate' } });
    expect(engine.calls.filter(c => c.endsWith('/decision'))).toHaveLength(1);
  });

  it('lets exactly one of two decisions made at once win', async () => {
    const { id, resultHash } = await atGate();
    const [a, b] = await Promise.all([
      decide(id, { outcome: 'approved', resultHash }, 'director'),
      decide(id, { outcome: 'rejected', resultHash, rationale: 'no' }, 'admin'),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(engine.calls.filter(c => c.endsWith('/decision'))).toHaveLength(1);
    const winner = a.status === 200 ? 'director' : 'admin';
    expect(stored(id).decision.by).toBe(winner);
    expect(engine.runs.get(id)!.decision.approver.uid).toBe(winner);
  });

  it('claims no approval the engine did not confirm, and completes it when the engine turns out to have it', async () => {
    const { id, resultHash } = await atGate();
    engine.loseAnswer = ['decision'];
    const r = await decide(id, { outcome: 'approved', resultHash });
    expect(r).toMatchObject({ status: 503, body: { error: 'engine_unreachable', run: { status: 'awaiting_approval' } } });
    expect(stored(id)).toMatchObject({ status: 'awaiting_approval', pendingDecision: { outcome: 'approved', by: 'director' } });
    expect(await apply(id)).toMatchObject({ status: 409, body: { error: 'not_approved' } });
    engine.loseAnswer = [];
    expect((await get(id)).body.run).toMatchObject({ status: 'approved', pendingDecision: null, decision: { by: 'director' } });
  });

  it('drops a decision the engine never received, after it has had time to', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T09:00:00Z'));
    const { id, resultHash } = await atGate();
    engine.answer.decision = 'throw';
    expect((await decide(id, { outcome: 'approved', resultHash })).status).toBe(503);
    delete engine.answer.decision;
    // too soon to tell: another decision waits
    expect(await decide(id, { outcome: 'rejected', resultHash, rationale: 'no' }, 'admin'))
      .toMatchObject({ status: 409, body: { error: 'decision_in_progress' } });
    expect(stored(id).pendingDecision).toMatchObject({ by: 'director' });
    vi.setSystemTime(new Date(Date.now() + DECISION_SETTLE_MS + 1000));
    expect((await get(id)).body.run).toMatchObject({ status: 'awaiting_approval', pendingDecision: null });
    expect(auditOf(id).at(-1)).toMatchObject({ action: 'decision.reverted' });
    expect(engine.runs.get(id)!.decision).toBeNull();           // reverted, never sent on its own
    expect((await decide(id, { outcome: 'rejected', resultHash, rationale: 'no' }, 'admin')).body.run.status).toBe('rejected');
  });

  it('drops a decision the engine refuses, and says what it said', async () => {
    const { id, resultHash } = await atGate();
    engine.answer.decision = { status: 409, body: { error: 'not_at_gate' } };
    expect(await decide(id, { outcome: 'approved', resultHash })).toMatchObject({ status: 409, body: { error: 'not_at_gate' } });
    expect(stored(id)).toMatchObject({ status: 'awaiting_approval', pendingDecision: null });
  });

  it.each([
    ['the answer arrives', [] as string[], 200],
    ['the answer is lost', ['decision'], 503],
  ])('keeps who approved when the failure is reported while the decision is still being answered and %s', async (_name, lose, status) => {
    const { id, resultHash } = await atGate();
    engine.reviewFails = true;
    engine.loseAnswer = lose;
    eventsArrive();
    const r = await decide(id, { outcome: 'approved', resultHash, rationale: 'ok' });
    expect(r.status).toBe(status);
    expect(r.body.run).toMatchObject({
      status: 'failed', reason: 'verification_failed', pendingDecision: null,
      decision: { outcome: 'approved', by: 'director', byName: 'مدير المكتب', rationale: 'ok' },
    });
    expect(path(id).slice(-2)).toEqual(['awaiting_approval>approved', 'approved>failed']);
    expect(auditOf(id).find(a => a.to === 'approved')).toMatchObject({ actor: 'director', action: 'decision.approved' });
    expect((await apply(id)).status).toBe(409);
    expect(projectWrites()).toEqual([]);
  });

  it('asks for the failure again while it cannot read whether the engine recorded the waiting decision', async () => {
    const { id, resultHash } = await atGate();
    engine.reviewFails = true;
    engine.loseAnswer = ['decision'];
    expect((await decide(id, { outcome: 'approved', resultHash })).status).toBe(503);
    engine.loseAnswer = [];
    const held = engine.runs.get(id)!;
    for (const unreadable of ['throw', { status: 401, body: {} }, { status: 200, body: {} }] as const) {
      engine.answer.get = unreadable;
      expect(await sendEvent(held, 'optimization.failed')).toBe(503);
      expect(stored(id)).toMatchObject({ status: 'awaiting_approval', pendingDecision: { by: 'director' } });
    }
    delete engine.answer.get;
    expect(await sendEvent(held, 'optimization.failed')).toBe(200);
    expect(stored(id)).toMatchObject({ status: 'failed', pendingDecision: null, decision: { by: 'director' } });
  });

  it('records no decision on a failed run when the engine never recorded the waiting one', async () => {
    const { id, resultHash } = await atGate();
    engine.answer.decision = 'throw';
    expect((await decide(id, { outcome: 'approved', resultHash })).status).toBe(503);
    const held = engine.runs.get(id)!;
    Object.assign(held, { status: 'failed', reason: 'internal', event_seq: held.event_seq + 1 });
    expect(await sendEvent(held, 'optimization.failed')).toBe(200);
    expect(stored(id)).toMatchObject({ status: 'failed', pendingDecision: null });
    expect(stored(id).decision ?? null).toBeNull();
  });

  it('fails a run whose result the engine refuses after the approval', async () => {
    const { id, resultHash } = await atGate();
    engine.reviewFails = true;
    const r = await decide(id, { outcome: 'approved', resultHash });
    expect(r.body.run).toMatchObject({ status: 'failed', reason: 'verification_failed', decision: { outcome: 'approved' } });
    expect(await apply(id)).toMatchObject({ status: 409 });
    expect(projectWrites()).toEqual([]);
  });

  it('expires a run whose approval window has closed', async () => {
    vi.stubEnv('OPTIMIZATION_APPROVAL_WINDOW_DAYS', '7');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T09:00:00Z'));
    const { id, resultHash } = await atGate();
    expect(stored(id).expiresAt.toMillis()).toBe(Date.parse('2026-12-11T09:00:00Z'));
    vi.setSystemTime(new Date('2026-12-11T09:00:00Z'));
    expect(await decide(id, { outcome: 'approved', resultHash })).toMatchObject({ status: 409, body: { error: 'expired' } });
    expect(stored(id)).toMatchObject({ status: 'expired', expiredReason: 'approval_window' });
  });
});

// ── cancel ───────────────────────────────────────────────────────────────────

describe('cancelling', () => {
  async function inFlight() {
    engine.lazy = true;
    return (await start()).body.run.id as string;
  }

  it('cancels on both sides, records who, and ignores a result that arrives late', async () => {
    const id = await inFlight();
    const r = await cancel(id);
    expect(r.body.run).toMatchObject({ status: 'cancelled', cancelled: { by: 'director' }, result: null });
    expect(engine.runs.get(id)!.status).toBe('cancelled');
    expect((await get(id)).body).toMatchObject({ engine: 'not_needed', run: { status: 'cancelled' } });
    expect(await cancel(id)).toMatchObject({ status: 200, body: { repeated: true } });
  });

  it('records who asked even when the engine\'s event arrives first', async () => {
    const id = await inFlight();
    eventsArrive();
    expect((await cancel(id)).body.run).toMatchObject({ status: 'cancelled', cancelled: { by: 'director' } });
  });

  it('cancels a run that was never received', async () => {
    engine.down = true;
    const id = (await start()).body.runId;
    engine.down = false;
    expect((await cancel(id)).body.run.status).toBe('cancelled');
  });

  it('changes nothing when the engine cannot confirm it', async () => {
    const id = await inFlight();
    engine.down = true;
    expect(await cancel(id)).toMatchObject({ status: 503, body: { run: { status: 'queued' } } });
    engine.down = false;
    engine.answer.cancel = { status: 404, body: {} };
    expect(await cancel(id)).toMatchObject({ status: 409, body: { error: 'engine_unknown_run' } });
    expect(stored(id).status).toBe('queued');
  });

  it('does not cancel a run that waits for a decision', async () => {
    const { id } = await atGate();
    expect(await cancel(id)).toMatchObject({ status: 409, body: { error: 'not_cancellable' } });
  });
});

// ── apply ────────────────────────────────────────────────────────────────────

describe('applying an approved run', () => {
  it('writes portfolioDecision on the candidates and nothing else on any project', async () => {
    const { id } = await approved();
    const before = Object.fromEntries(input.projects.map(p => [p.id, { ...mem.get(projectPath(p.id)) }]));
    const r = await apply(id, 'admin');
    expect(r.status).toBe(200);
    expect(r.body.run).toMatchObject({ status: 'applied', applied: { by: 'admin', hashAtApply: golden.snapshot_hash } });
    expect(r.body.run.applied.changes).toEqual(CANDIDATES.map(projectId => ({ projectId, outcome: SELECTED.includes(projectId) ? 'selected' : 'not_selected' })));
    expect(projectWrites().sort()).toEqual(CANDIDATES.map(p => `update ${projectPath(p)}`));
    for (const p of input.projects) {
      const { portfolioDecision, ...rest } = mem.get(projectPath(p.id)) as Record<string, any>;
      expect(rest).toEqual(before[p.id]);
      if (CANDIDATES.includes(p.id)) {
        expect(portfolioDecision).toMatchObject({ runId: id, decidedBy: 'director', outcome: SELECTED.includes(p.id) ? 'selected' : 'not_selected' });
      } else expect(portfolioDecision).toBeUndefined();
    }
    expect(auditOf(id).at(-1)).toMatchObject({ actor: 'admin', action: 'run.apply', from: 'approved', to: 'applied', detail: { selected: 3, notSelected: 1 } });
  });

  it('does nothing the second time, and applies once when asked twice at once', async () => {
    const { id } = await approved();
    const [a, b] = await Promise.all([apply(id), apply(id, 'admin')]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect([a.body.alreadyApplied, b.body.alreadyApplied].filter(Boolean)).toHaveLength(1);
    expect(projectWrites()).toHaveLength(CANDIDATES.length);
    expect((await apply(id)).body.alreadyApplied).toBe(true);
    expect(projectWrites()).toHaveLength(CANDIDATES.length);
  });

  it.each([
    ['a budget changes', () => patchProject('p_a1', { budget: 4.36 })],
    ['a score in use changes', () => patchProject('p_b2', { strategicScore: { ...(mem.get(projectPath('p_b2'))!.strategicScore as object), businessValue: 67 } })],
    ['a status changes', () => patchProject('p_run', { status: 'completed' })],
    ['a dependency changes', () => patchProject('p_d4', { dependencies: [] })],
    ['a candidate appears', () => mem.docs.set(projectPath('p_new'), { ref: 'N', status: 'planned', budget: 1, strategicScore: { overall: 1, strategicAlignment: 1, businessValue: 1, riskReduction: 1, innovationImpact: 1 } })],
    ['a candidate is deleted', () => patchProject('p_a1', { isDeleted: true })],
  ])('writes nothing and expires the run when %s after approval', async (_name, change) => {
    const { id } = await approved();
    change();
    const check = await stale(id);
    expect(check.body.stale).toBe(true);
    const r = await apply(id);
    expect(r).toMatchObject({ status: 409, body: { error: 'portfolio_changed', run: { status: 'expired', expiredReason: 'portfolio_changed' } } });
    expect(projectWrites()).toEqual([]);
    expect(await apply(id)).toMatchObject({ status: 409, body: { error: 'expired' } });
  });

  it('is not made stale by a field the snapshot does not read, or by what happens to an ignored project', async () => {
    const { id } = await approved();
    patchProject('p_a1', { name: { ar: 'اسم جديد', en: 'New name' }, progressPercentage: 40 });
    patchProject('p_x', { budget: 3 });
    expect((await stale(id)).body).toMatchObject({ stale: false, changes: [] });
    expect((await apply(id)).status).toBe(200);
  });

  it('applies nothing the engine now reports as failed', async () => {
    const { id } = await approved();
    const held = engine.runs.get(id)!;
    Object.assign(held, { status: 'failed', reason: 'verification_failed', event_seq: held.event_seq + 1 });
    expect(await apply(id)).toMatchObject({ status: 409, body: { error: 'engine_run_failed', run: { status: 'failed' } } });
    expect(projectWrites()).toEqual([]);
  });

  it.each([
    ['cannot be reached', () => { engine.down = true; }, 503],
    ['no longer knows the run', () => { engine.answer.get = { status: 404, body: {} }; }, 503],
    ['is not configured', () => { wired.configured = false; }, 503],
    ['holds it as undecided', () => { engine.answer.get = { status: 200, body: { ...engine.public(Array.from(engine.runs.values())[0]), status: 'awaiting_decision', decision: null } }; }, 409],
  ])('applies nothing when the engine %s', async (_name, breakIt, status) => {
    const { id } = await approved();
    breakIt();
    expect((await apply(id)).status).toBe(status);
    expect(stored(id).status).toBe('approved');
    expect(projectWrites()).toEqual([]);
  });

  it('applies nothing when the stored result no longer verifies', async () => {
    const { id } = await approved();
    const doc = mem.get(`optimizationRuns/${id}`)!;
    mem.docs.set(`optimizationRuns/${id}`, { ...doc, resultJson: JSON.stringify({ ...resultFor(id, ORG), selected: CANDIDATES }) });
    expect(await apply(id)).toMatchObject({ status: 409, body: { error: 'result_rejected', run: { status: 'failed' } } });
    expect(projectWrites()).toEqual([]);
  });

  /** Runs `then` once, after the engine has answered the next read and before the caller hears it. */
  function whileAsking(then: () => Promise<void>) {
    let done = false;
    wired.fetch = async (path, init) => {
      const answer = await engine.fetch(path, init);
      if (!done && !init?.method) { done = true; await then(); }
      return answer;
    };
  }

  it('says a run was applied, not that it failed, when someone else applied it while the engine was asked', async () => {
    const { id } = await approved();
    let other: Reply | null = null;
    whileAsking(async () => { other = await apply(id, 'admin'); });
    const r = await apply(id);
    expect(other).toMatchObject({ status: 200, body: { run: { status: 'applied', applied: { by: 'admin' } } } });
    expect(r).toMatchObject({ status: 200, body: { alreadyApplied: true, run: { status: 'applied', applied: { by: 'admin' } } } });
    expect(projectWrites()).toHaveLength(CANDIDATES.length);
  });

  it('says the approval expired when it expired while the engine was asked', async () => {
    vi.stubEnv('OPTIMIZATION_APPROVAL_WINDOW_DAYS', '1');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T09:00:00Z'));
    const { id } = await approved();
    whileAsking(async () => {
      vi.setSystemTime(new Date('2026-12-06T09:00:00Z'));
      expect((await get(id)).body.run.status).toBe('expired');
    });
    expect(await apply(id)).toMatchObject({ status: 409, body: { error: 'expired', run: { status: 'expired' } } });
    expect(projectWrites()).toEqual([]);
  });

  it('refuses a run nobody approved', async () => {
    const { id } = await atGate();
    expect(await apply(id)).toMatchObject({ status: 409, body: { error: 'not_approved' } });
    expect(projectWrites()).toEqual([]);
  });

  it('expires an approval older than the window', async () => {
    vi.stubEnv('OPTIMIZATION_APPROVAL_WINDOW_DAYS', '1');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T09:00:00Z'));
    const { id } = await approved();
    vi.setSystemTime(new Date('2026-12-06T09:00:00Z'));
    expect(await apply(id)).toMatchObject({ status: 409, body: { error: 'expired' } });
    expect(projectWrites()).toEqual([]);
    expect(stored(id).expiresAt).toBeInstanceOf(Timestamp);
  });
});

describe('the stale check', () => {
  it('writes nothing and names what changed', async () => {
    const { id } = await atGate();
    patchProject('p_a1', { budget: 5 });
    const before = mem.writes.length;
    expect((await stale(id)).body).toMatchObject({ stale: true, changes: [{ projectId: 'p_a1', change: 'changed' }] });
    expect(mem.writes.length).toBe(before);
    expect(stored(id).status).toBe('awaiting_approval');
  });

  it('says why when today\'s data builds no snapshot at all', async () => {
    const { id } = await atGate();
    patchProject('p_a1', { budget: 'soon' });
    expect((await stale(id)).body).toMatchObject({ stale: true, currentHash: null, blockers: [expect.objectContaining({ code: 'missing_budget' })] });
  });

  it('has nothing to compare for a draft', async () => {
    const id = (await start({ inputs: INPUTS, saveOnly: true })).body.run.id;
    expect(await stale(id)).toMatchObject({ status: 409, body: { error: 'no_snapshot' } });
  });
});

// ── profiles and settings ────────────────────────────────────────────────────

describe('profiles and settings', () => {
  const profile = { name: 'Strategy first', currency: 'SAR', objective: INPUTS.objective, maxSelected: null, timeLimitS: 30 };

  it('creates and replaces a profile of the caller\'s organization', async () => {
    const made = await read(await profilesPOST(request('POST', profile, 'director')));
    expect(made).toMatchObject({ status: 201, body: { profile: { ...profile, orgId: ORG, createdBy: 'director' } } });
    const id = made.body.profile.id;
    const update = async (who: string, body: unknown) => read(await profilePUT(request('PUT', body, who), { params: { profileId: id } }));
    expect((await update('stranger', profile)).status).toBe(404);
    expect((await update('admin', { ...profile, name: 'Renamed', objective: { mode: 'overall_only' } })).body.profile)
      .toMatchObject({ name: 'Renamed', createdBy: 'director', objective: { mode: 'overall_only' } });
    expect((await start({ inputs: INPUTS, profileId: id })).body.run.profileId).toBe(id);
  });

  it.each([
    ['no name', { ...profile, name: ' ' }, 'name'],
    ['an unknown currency', { ...profile, currency: 'XXX' }, 'currency'],
    ['a fractional weight', { ...profile, objective: { mode: 'weighted_dimensions', weights: { business_value: 1.5 } } }, 'objective'],
    ['an unknown dimension', { ...profile, objective: { mode: 'weighted_dimensions', weights: { charm: 1 } } }, 'objective'],
    ['no time limit', { ...profile, timeLimitS: undefined }, 'timeLimitS'],
    ['a negative maximum', { ...profile, maxSelected: -1 }, 'maxSelected'],
  ])('refuses a profile with %s', async (_name, body, field) => {
    expect(await read(await profilesPOST(request('POST', body, 'director')))).toMatchObject({ status: 400, body: { error: 'invalid_field', field } });
    expect(mem.writes).toEqual([]);
  });

  it('has the explanation off until someone turns it on, and takes nothing else', async () => {
    expect((await read(await settingsGET(request('GET', undefined, 'director')))).body).toEqual({ explain: false, engineConfigured: true, approvalWindowDays: null });
    for (const body of [{ explain: 'yes' }, { explain: true, orgId: 'org-other' }, {}]) {
      expect((await read(await settingsPUT(request('PUT', body, 'director')))).status).toBe(400);
    }
    expect(mem.writes).toEqual([]);
  });
});
