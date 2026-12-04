import { createHmac } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import solved from '../fixtures/optimization/portfolio-01.result.json';
import { readRun } from '@/lib/optimization/stored';
import { memDb, type MemDb } from './_memDb';

// The route reaches Firebase through lib/firebase/admin, and the engine through lib/nasaq/server.
const wired = vi.hoisted(() => ({ db: null as unknown, fetch: null as unknown as (path: string) => Promise<Response> }));
vi.mock('@/lib/firebase/admin', () => ({ adminAuth: () => null, adminDb: () => wired.db }));
vi.mock('@/lib/nasaq/server', () => ({
  NASAQ_URL: 'http://engine.test',
  nasaqFetch: (path: string) => wired.fetch(path),
}));

import { POST } from '@/app/api/nasaq/events/route';

const API_KEY = 'test-api-key';
const WEBHOOK_SECRET = 'test-webhook-secret';
const RUN_ID = solved.run_id;
const ORG = solved.org_id;
const RUN_PATH = `optimizationRuns/${RUN_ID}`;
const RESULT = solved.result as unknown as Record<string, unknown>;
const PROJECT = 'proj-1';
const PROJECT_PATH = `organizations/${ORG}/projects/${PROJECT}`;

let mem: MemDb;
let engine: ReturnType<typeof vi.fn>;
let n = 0;

beforeEach(() => {
  n = 0;
  vi.stubEnv('NASAQ_API_KEY', API_KEY);
  vi.stubEnv('NASAQ_PMO_WEBHOOK_SECRET', '');
  vi.stubEnv('OPTIMIZATION_APPROVAL_WINDOW_DAYS', '');
  mem = memDb({
    [RUN_PATH]: {
      id: RUN_ID, orgId: ORG, kind: 'portfolio_selection', status: 'queued', solverStatus: null,
      snapshotHash: golden.snapshot_hash, snapshotJson: JSON.stringify(golden.snapshot), resultHash: null, resultJson: null, lastEventSeq: 0,
    },
    [`nasaqLinks/${PROJECT}`]: { orgId: ORG },
    [PROJECT_PATH]: { name: { ar: 'مشروع', en: 'Project' }, clientId: 'c1', projectManagerId: 'u-pm', progressPercentage: 0 },
  });
  wired.db = mem.db;
  engine = vi.fn(async () => new Response(JSON.stringify({
    run_id: RUN_ID, org_id: ORG, snapshot_hash: golden.snapshot_hash, solver_status: 'OPTIMAL',
    result_hash: RESULT.result_hash, result: RESULT,
  }), { status: 200 }));
  wired.fetch = engine as never;
});
afterEach(() => vi.unstubAllEnvs());

const sign = (secret: string, ts: string, body: string) => createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
const nowTs = () => String(Math.floor(Date.now() / 1000));

function post(event: unknown, opts: { secret?: string; ts?: string; signature?: string | null; raw?: string } = {}) {
  const body = opts.raw ?? JSON.stringify(event);
  const ts = opts.ts ?? nowTs();
  const signature = opts.signature === undefined ? sign(opts.secret ?? API_KEY, ts, body) : opts.signature;
  return POST(new NextRequest('http://localhost/api/nasaq/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-nasaq-timestamp': ts, ...(signature === null ? {} : { 'x-nasaq-signature': signature }) },
    body,
  }));
}

const runEvent = (event: string, patch: Record<string, unknown> = {}) => ({
  v: 2, event_id: `evt_r${++n}`, event, target_type: 'optimization_run', external_id: RUN_ID, org_id: ORG,
  aidos_run_id: 'opt-abc', seq: n, snapshot_hash: golden.snapshot_hash, data: {}, ts: Number(nowTs()), ...patch,
});
const projectEvent = (event: string, patch: Record<string, unknown> = {}) => ({
  event, external_id: PROJECT, project_id: 'exec-9', summary: null, data: {}, ts: Number(nowTs()), ...patch,
});
const run = () => readRun(mem.get(RUN_PATH)!) as unknown as Record<string, any>;

describe('who may send an event', () => {
  it.each([
    ['no signature', { signature: null }],
    ['a signature made with another key', { secret: 'someone-else' }],
    ['a signature that is not hex of the right length', { signature: 'abc' }],
    ['a timestamp from ten minutes ago', { ts: String(Math.floor(Date.now() / 1000) - 600) }],
    ['a timestamp from ten minutes ahead', { ts: String(Math.floor(Date.now() / 1000) + 600) }],
    ['a timestamp that is not a number', { ts: 'now' }],
  ])('refuses %s, for a run event and for a project event alike', async (_name, opts) => {
    for (const ev of [runEvent('optimization.started'), projectEvent('progress', { summary: { progress_pct: 50 } })]) {
      const r = await post(ev, opts);
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ error: 'bad_signature' });
    }
    expect(mem.writes).toEqual([]);
    expect(engine).not.toHaveBeenCalled();
  });

  it('refuses a body changed after it was signed', async () => {
    const body = JSON.stringify(runEvent('optimization.started'));
    const ts = nowTs();
    const r = await post(null, { raw: body.replace(ORG, 'org-other'), ts, signature: sign(API_KEY, ts, body) });
    expect(r.status).toBe(401);
    expect(mem.writes).toEqual([]);
  });

  it('accepts the API key, and the signing key of its own once it is set', async () => {
    expect((await post(runEvent('optimization.progress', { data: { stage: 'Discover' } }))).status).toBe(200);
    // before the signing key is configured, a request signed with it is refused
    expect((await post(runEvent('optimization.progress'), { secret: WEBHOOK_SECRET })).status).toBe(401);
    vi.stubEnv('NASAQ_PMO_WEBHOOK_SECRET', WEBHOOK_SECRET);
    expect((await post(runEvent('optimization.progress'), { secret: WEBHOOK_SECRET })).status).toBe(200);
    expect((await post(runEvent('optimization.progress'), { secret: API_KEY })).status).toBe(200);
    expect((await post(runEvent('optimization.progress'), { secret: 'someone-else' })).status).toBe(401);
  });

  it('answers "not configured" without a key or a database, whatever is sent', async () => {
    vi.stubEnv('NASAQ_API_KEY', '');
    vi.stubEnv('NASAQ_PMO_WEBHOOK_SECRET', WEBHOOK_SECRET);
    expect((await post(runEvent('optimization.started'), { secret: WEBHOOK_SECRET })).status).toBe(503);
    vi.stubEnv('NASAQ_API_KEY', API_KEY);
    wired.db = null;
    expect((await post(runEvent('optimization.started'))).status).toBe(503);
    expect(mem.writes).toEqual([]);
  });

  it('refuses a signed body that is not JSON', async () => {
    const r = await post(null, { raw: '{"v": 2,' });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'bad_json' });
  });
});

describe('an event about an optimization run', () => {
  it('moves the run, and reads nothing of the project path', async () => {
    const r = await post(runEvent('optimization.started'));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, status: 'running', applied: true });
    expect(run()).toMatchObject({ status: 'running', lastEventSeq: 1 });
    expect(mem.writtenOutside(RUN_PATH)).toEqual([]);
  });

  it('fetches the result from the engine with the run and its organization, and never from the event', async () => {
    const smuggled = { ...RESULT, selected: ['p_a1', 'p_b2', 'p_c3', 'p_d4'] };
    const r = await post(runEvent('optimization.result_ready', {
      data: { result_hash: RESULT.result_hash, solver_status: 'OPTIMAL', result: smuggled, selected: smuggled.selected },
    }));
    expect(await r.json()).toEqual({ ok: true, status: 'awaiting_approval', applied: true });
    expect(engine).toHaveBeenCalledTimes(1);
    expect(engine).toHaveBeenCalledWith(`/api/pmo/optimization-runs/${RUN_ID}?org_id=${ORG}`);
    expect(run()).toMatchObject({ status: 'awaiting_approval', solverStatus: 'OPTIMAL', resultHash: RESULT.result_hash, expiresAt: null });
    expect(run().result).toEqual(RESULT);
    expect(mem.writtenOutside(RUN_PATH)).toEqual([]);
    expect(Array.from(mem.docs.keys()).some(k => k.includes('/decisions/'))).toBe(false);
  });

  it('sets the approval window from configuration', async () => {
    vi.stubEnv('OPTIMIZATION_APPROVAL_WINDOW_DAYS', '10');
    const before = Date.now();
    await post(runEvent('optimization.result_ready', { data: { result_hash: RESULT.result_hash, solver_status: 'OPTIMAL' } }));
    const expires = (run().expiresAt as { toMillis(): number }).toMillis();
    expect(expires).toBeGreaterThanOrEqual(before + 10 * 86_400_000);
    expect(expires).toBeLessThanOrEqual(Date.now() + 10 * 86_400_000);
  });

  it('asks for the event again when the engine does not answer', async () => {
    engine.mockResolvedValue(new Response('upstream error', { status: 502 }));
    const ev = runEvent('optimization.result_ready', { data: { result_hash: RESULT.result_hash, solver_status: 'OPTIMAL' } });
    const r = await post(ev);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: 'engine_unavailable' });
    expect(mem.writes).toEqual([]);
    engine.mockRejectedValue(new Error('ECONNRESET'));
    expect((await post(ev)).status).toBe(503);
    expect(run().status).toBe('queued');
  });

  it.each([
    ['a run that does not exist', { external_id: 'run-nowhere' }, 404, { error: 'unknown_run' }],
    ['another organization', { org_id: 'org-other' }, 409, { error: 'org_mismatch' }],
    ['another snapshot', { snapshot_hash: `sha256:${'0'.repeat(64)}` }, 409, { error: 'snapshot_mismatch' }],
    ['envelope version 1', { v: 1 }, 400, { error: 'bad_event', field: 'v' }],
    ['a run id that is a path', { external_id: `${RUN_ID}/audit/a` }, 400, { error: 'bad_event', field: 'external_id' }],
  ])('refuses %s', async (_name, patch, status, body) => {
    const r = await post(runEvent('optimization.started', patch));
    expect(r.status).toBe(status);
    expect(await r.json()).toEqual(body);
    expect(run()).toMatchObject({ status: 'queued', lastEventSeq: 0 });
    expect(mem.writtenOutside(RUN_PATH)).toEqual([]);
  });

  it('acknowledges and ignores a name it does not know', async () => {
    const r = await post(runEvent('optimization.reoptimized'));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, ignored: true });
    expect(mem.writes).toEqual([]);
  });

  it('is not taken for a project event when the run id is also a linked project', async () => {
    mem.docs.set(`nasaqLinks/${RUN_ID}`, { orgId: ORG });
    mem.docs.set(`organizations/${ORG}/projects/${RUN_ID}`, { progressPercentage: 0 });
    await post(runEvent('optimization.progress', { data: { stage: 'Decide' }, summary: { progress_pct: 90, project_id: 'x', stage: 'Decide' } }));
    expect(mem.get(`organizations/${ORG}/projects/${RUN_ID}`)).toEqual({ progressPercentage: 0 });
    expect(run().engineStage).toBe('Decide');
  });
});

describe('an event with a target this version does not know', () => {
  it.each(['resource_plan', 'optimization', '', 7, null])('refuses target_type %j', async (target) => {
    const r = await post({ ...projectEvent('progress', { summary: { progress_pct: 40 } }), target_type: target });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'unknown_target' });
    expect(mem.writes).toEqual([]);
  });
});

describe('project events, as before', () => {
  it('progress updates the linked project', async () => {
    const r = await post(projectEvent('progress', {
      summary: { project_id: 'exec-9', stage: 'Plan', stages_total: 8, stages_done: 4, progress_pct: 50, awaiting_approval: [], cost_usd: 1.5 },
    }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(mem.get(PROJECT_PATH)).toMatchObject({ progressPercentage: 50, completionPercentage: 50, nasaq: { stage: 'Plan', stagesDone: 4, progressPct: 50 }, updatedBy: 'nasaq' });
    expect(mem.writes).toEqual([`update ${PROJECT_PATH}`]);
  });

  it('is the same event with target_type "project" spelled out', async () => {
    const r = await post({ ...projectEvent('progress', { summary: { progress_pct: 30 } }), target_type: 'project' });
    expect(r.status).toBe(200);
    expect(mem.get(PROJECT_PATH)).toMatchObject({ progressPercentage: 30 });
  });

  it('approval_needed still opens a decision for the project, once', async () => {
    const ev = projectEvent('approval_needed', { data: { key: 'exec:12', title: 'موافقة', kind: 'stage', context: 'c' } });
    expect((await post(ev)).status).toBe(200);
    expect((await post(ev)).status).toBe(200);
    const decisions = mem.list(`organizations/${ORG}/decisions`);
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({ status: 'pending', linkedProjectId: PROJECT, source: 'nasaq', nasaqKey: 'exec:12', nasaqUrl: 'http://engine.test/gates' });
    expect(mem.writes).toEqual([`set organizations/${ORG}/decisions/nasaq-exec-12`]);
  });

  it('approval_resolved closes it', async () => {
    await post(projectEvent('approval_needed', { data: { key: 'exec:12', title: 'موافقة', kind: 'stage' } }));
    await post(projectEvent('approval_resolved', { data: { key: 'exec:12', decision: 'approved', actor: 'pm' } }));
    expect(mem.get(`organizations/${ORG}/decisions/nasaq-exec-12`)).toMatchObject({ status: 'decided', decidedBy: 'pm' });
  });

  it('deliverable records a deliverable for review, once', async () => {
    const ev = projectEvent('deliverable', { data: { key: 'run:loop-x', title: 'T', description: 'D', run_id: 'loop-x', agent: 'writer' } });
    await post(ev);
    await post(ev);
    expect(mem.list(`organizations/${ORG}/deliverables`)).toHaveLength(1);
    expect(mem.get(`organizations/${ORG}/deliverables/nasaq-run-loop-x`)).toMatchObject({ status: 'defined', version: 1, projectId: PROJECT, source: 'nasaq' });
  });

  it.each([
    ['an event name it does not know', projectEvent('optimization.started'), 400, { error: 'unknown_event' }],
    ['a project that is not linked', projectEvent('progress', { external_id: 'proj-unknown' }), 404, { error: 'unknown_project' }],
    ['a project id that is a path', projectEvent('progress', { external_id: 'a/b' }), 400, { error: 'bad_project' }],
    ['no project id', projectEvent('progress', { external_id: '' }), 400, { error: 'bad_project' }],
  ])('still refuses %s', async (_name, ev, status, body) => {
    const r = await post(ev);
    expect(r.status).toBe(status);
    expect(await r.json()).toEqual(body);
    expect(mem.writes).toEqual([]);
  });

  it('never touches an optimization run', async () => {
    const before = JSON.stringify(run());
    await post(projectEvent('progress', { external_id: PROJECT, summary: { progress_pct: 70 } }));
    await post(projectEvent('approval_needed', { data: { key: 'k1', title: 't' } }));
    expect(JSON.stringify(run())).toBe(before);
    expect(mem.writes.filter(w => w.includes('optimizationRuns'))).toEqual([]);
  });
});
