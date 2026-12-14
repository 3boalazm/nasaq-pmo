/**
 * Both systems, for real, on this machine.
 *
 * AI-DOS runs as its own process (uvicorn, SQLite, OR-Tools), and this app's
 * API route handlers are called the way the browser calls them. They talk over
 * HTTP, and the engine's events travel over HTTP to the real receiver route.
 * The one stand-in is the database on this side: the in-memory Firestore of
 * _memDb.ts, because the emulator needs Java. Keys are made up for each run.
 * Nothing leaves the machine, and no deployment is involved.
 *
 * Skipped unless both of these are set:
 *   AIDOS_E2E_REPO     an AI-DOS checkout
 *   AIDOS_E2E_PYTHON   a Python with that checkout's dependencies installed
 *
 *   npm run test:e2e
 *
 * What this cannot show, and so remains unproven: behaviour on Firestore and on
 * Postgres, the security rules, two deployed systems talking, and hosting limits.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createSocket, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import input from '../fixtures/optimization/portfolio-01.input.json';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import { resultHashOf } from '@/lib/optimization/result';
import { readRun } from '@/lib/optimization/stored';
import type { OptimizationRun } from '@/lib/optimization/types';
import { candidateValue, readResult } from '@/lib/optimization/view';
import { memDb, type MemDb } from '../optimization/_memDb';

const REPO = process.env.AIDOS_E2E_REPO ?? '';
const PYTHON = process.env.AIDOS_E2E_PYTHON ?? '';

const wired = vi.hoisted(() => ({ db: null as unknown, users: new Set<string>() }));
vi.mock('@/lib/firebase/admin', () => ({
  adminDb: () => wired.db,
  adminAuth: () => ({ verifyIdToken: async (t: string) => { if (!wired.users.has(t)) throw new Error('bad token'); return { uid: t }; } }),
}));

/** The address this app is configured with. The test's fetch points it at whichever local engine a test needs. */
const ENGINE = 'http://engine.e2e.invalid';
const API_KEY = randomBytes(24).toString('hex');
const WEBHOOK_SECRET = randomBytes(24).toString('hex');
const NOWHERE = 'http://127.0.0.1:1';

type Routes = Awaited<ReturnType<typeof loadRoutes>>;
async function loadRoutes() {
  return {
    events: (await import('@/app/api/nasaq/events/route')).POST,
    start: (await import('@/app/api/optimization/runs/route')).POST,
    get: (await import('@/app/api/optimization/runs/[runId]/route')).GET,
    decide: (await import('@/app/api/optimization/runs/[runId]/decision/route')).POST,
    apply: (await import('@/app/api/optimization/runs/[runId]/apply/route')).POST,
    cancel: (await import('@/app/api/optimization/runs/[runId]/cancel/route')).POST,
    stale: (await import('@/app/api/optimization/runs/[runId]/stale-check/route')).POST,
  };
}

interface Delivery { headers: Record<string, string>; body: string; status: number }
interface Running { base: string; process: ChildProcess; log: () => string }

const realFetch = globalThis.fetch;
const net = {
  base: '', loseNextAnswer: false,
  /** take the engine's events without handing them to the receiver, so a test can deliver them itself */
  holdEvents: false,
  /** changes the engine's record of a run on its way here */
  tamper: null as null | ((record: Record<string, any>) => void),
};
const deliveries: Delivery[] = [];
const engines: Running[] = [];
let routes: Routes;
let mem: MemDb;
let receiver: Server;
let workdir: string;
let main: Running;
let silent: Running;
let broken: Running;
let slow: Running;

const freePort = () => new Promise<number>((resolve, reject) => {
  const s = createSocket();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => resolve(port)); });
});

/** The real receiver route, behind a real socket. */
async function listen(): Promise<{ server: Server; origin: string }> {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', c => chunks.push(c as Buffer));
    req.on('end', async () => {
      const body = Buffer.concat(chunks).toString('utf8');
      const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)]));
      if (net.holdEvents) {
        deliveries.push({ headers, body, status: 200 });
        res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
        return;
      }
      try {
        const answer = await routes.events(new NextRequest(`http://127.0.0.1${req.url}`, { method: 'POST', headers, body }));
        deliveries.push({ headers, body, status: answer.status });
        res.writeHead(answer.status, { 'content-type': 'application/json' }).end(await answer.text());
      } catch (e) {
        deliveries.push({ headers, body, status: 500 });
        res.writeHead(500).end(String(e));
      }
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  return { server, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function startEngine(name: string, eventsOrigin: string, ...flags: string[]): Promise<Running> {
  const port = await freePort();
  const child = spawn(PYTHON, [path.join(__dirname, 'engine_server.py'), REPO, String(port), path.join(workdir, `${name}.db`), ...flags], {
    env: { ...process.env, E2E_API_KEY: API_KEY, E2E_WEBHOOK_SECRET: WEBHOOK_SECRET, E2E_EVENTS_ORIGIN: eventsOrigin },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout!.on('data', d => { output = (output + d).slice(-4000); });
  child.stderr!.on('data', d => { output = (output + d).slice(-4000); });
  const base = `http://127.0.0.1:${port}`;
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    if (child.exitCode !== null) break;
    try {
      // Any answer means it is up; without the key it is a refusal.
      await realFetch(`${base}/api/pmo/optimization-runs/none?org_id=none`);
      return { base, process: child, log: () => output };
    } catch { await new Promise(r => setTimeout(r, 250)); }
  }
  child.kill();
  throw new Error(`the engine did not start:\n${output}`);
}

// ── an organization per test ─────────────────────────────────────────────────

let orgs = 0;
let org = '';
let who = { director: '', stranger: '' };

type Doc = Record<string, unknown>;
const projectPath = (id: string, o = org) => `organizations/${o}/projects/${id}`;

function newOrg(projects: ({ id: string } & Doc)[] = input.projects as ({ id: string } & Doc)[]) {
  org = `org-e2e-${++orgs}`;
  who = { director: `director-${orgs}`, stranger: `stranger-${orgs}` };
  const user = (orgId: string, name: string) => ({ orgId, role: 'pmo_director', isActive: true, displayName: name });
  mem.docs.set(`users/${who.director}`, user(org, 'مدير المكتب'));
  mem.docs.set(`users/${who.stranger}`, user(`${org}-other`, 'Stranger'));
  wired.users.add(who.director).add(who.stranger);
  projects.forEach(({ id, ...rest }) => mem.docs.set(projectPath(id), { name: { ar: id, en: id }, ...rest }));
}

const projectsNow = () => new Map(Array.from(mem.docs.entries()).filter(([k]) => k.startsWith(`organizations/${org}/projects/`)).map(([k, v]) => [k, structuredClone(v)]));
const stored = (id: string): OptimizationRun => readRun(mem.docs.get(`optimizationRuns/${id}`) as Doc);

// ── calls ────────────────────────────────────────────────────────────────────

type Reply = { status: number; body: any };
const request = (method: string, body: unknown, token: string) => new NextRequest('http://localhost/api/optimization', {
  method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const read = async (r: Response): Promise<Reply> => ({ status: r.status, body: await r.json() });
const at = (runId: string) => ({ params: { runId } });

const start = async (body: unknown, token = who.director) => read(await routes.start(request('POST', body, token)));
const get = async (id: string, token = who.director) => read(await routes.get(request('GET', undefined, token), at(id)));
const decide = async (id: string, body: unknown, token = who.director) => read(await routes.decide(request('POST', body, token), at(id)));
const apply = async (id: string) => read(await routes.apply(request('POST', undefined, who.director), at(id)));
const cancel = async (id: string) => read(await routes.cancel(request('POST', undefined, who.director), at(id)));
const stale = async (id: string) => read(await routes.stale(request('POST', undefined, who.director), at(id)));

/** What the engine itself holds, asked directly. */
async function engineRecord(id: string, orgId = org, engine = main): Promise<Reply> {
  return read(await realFetch(`${engine.base}/api/pmo/optimization-runs/${id}?org_id=${orgId}`, { headers: { authorization: `Bearer ${API_KEY}` } }));
}

const INPUTS = input.inputs as Doc;
const approval = (run: OptimizationRun) => ({ outcome: 'approved', resultHash: run.resultHash, rationale: '', acknowledgedNotOptimal: run.solverStatus !== 'OPTIMAL' });

/** Starts a run that the engine solves, and returns it as stored. */
async function solved(inputs: Doc = INPUTS): Promise<OptimizationRun> {
  const r = await start({ inputs });
  expect(r.body.run?.status, JSON.stringify(r.body).slice(0, 800) + main.log()).toBe('awaiting_approval');
  return stored(r.body.run.id);
}

/** The model's constraints, recomputed here from the frozen snapshot, trusting neither side's verifier. */
function checkSelection(run: OptimizationRun) {
  const s = run.snapshot!;
  const result = readResult(run);
  if (result?.kind !== 'solved') throw new Error(`no selection to check: ${run.status}`);
  const chosen = new Set(result.selected);
  const byId = new Map(s.candidates.map(c => [c.project_id, c]));
  const committed = s.commitments.reduce((a, c) => a + c.cost_minor, 0);
  const spent = result.selected.reduce((a, id) => a + byId.get(id)!.cost_minor, 0);
  expect(committed + spent).toBeLessThanOrEqual(s.budget_cap_minor);
  s.candidates.filter(c => c.mandatory).forEach(c => expect(chosen.has(c.project_id)).toBe(true));
  result.selected.forEach(id => byId.get(id)!.depends_on.forEach(dep => { if (byId.has(dep)) expect(chosen.has(dep)).toBe(true); }));
  s.constraints.mutually_exclusive.forEach(group => expect(group.filter(id => chosen.has(id)).length).toBeLessThanOrEqual(1));
  expect(result.selected.reduce((a, id) => a + candidateValue(s, id)!, 0)).toBe(result.objectiveValue);
  expect(result.checks.length).toBeGreaterThan(0);
  expect(result.checks.every(c => c.passed)).toBe(true);
  return result;
}

/** An event as the engine would sign it, handed to the receiver route. */
async function deliver(event: Doc): Promise<Reply> {
  const body = JSON.stringify(event);
  const ts = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', WEBHOOK_SECRET).update(`${ts}.${body}`).digest('hex');
  return read(await routes.events(new NextRequest('http://127.0.0.1/api/nasaq/events', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-nasaq-timestamp': ts, 'x-nasaq-signature': signature }, body,
  })));
}

const auditOf = (id: string) => Array.from(mem.docs.entries()).filter(([k]) => k.startsWith(`optimizationRuns/${id}/audit/`)).map(([, v]) => v);

/** A run whose answer was lost and whose events are in `deliveries`, not yet handed to the receiver. */
async function solvedUnheard(): Promise<OptimizationRun> {
  net.holdEvents = true;
  net.loseNextAnswer = true;
  const r = await start({ inputs: INPUTS });
  net.holdEvents = false;
  const run = stored(r.body.runId);
  expect(run.status).toBe('validating');
  expect(deliveries.length).toBeGreaterThanOrEqual(3);
  return run;
}

/**
 * A portfolio CP-SAT does not prove optimal in one second: cost follows value
 * closely over a large fixed part, and the candidates exclude each other in pairs.
 */
function hardPortfolio(candidates: number) {
  let seed = 7;
  const next = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const id = (i: number) => `h${String(i).padStart(3, '0')}`;
  let total = 0;
  const projects: ({ id: string } & Doc)[] = Array.from({ length: candidates }, (_, i) => {
    const score = 1000 + next(9000);
    const cost = score * 10_000 + 100_000_000;
    total += cost;
    return { id: id(i), ref: `HARD-${i}`, status: 'planned', budget: cost / 100_000_000, budgetCurrency: 'SAR', strategicScore: { overall: score / 100 } };
  });
  const pairs = Array.from({ length: Math.floor(candidates / 2) }, (_, i) => [id(2 * i), id(2 * i + 1)]);
  return {
    projects,
    inputs: { currency: 'SAR', budgetCapMinor: Math.floor(total / 2), objective: { mode: 'overall_only' }, mandatory: [], leftOut: [], mutuallyExclusive: pairs, timeLimitS: 1 },
  };
}

// ── a portfolio of realistic size ────────────────────────────────────────────

function largePortfolio(candidates: number, commitments: number) {
  let seed = 7;
  const next = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const id = (i: number) => `c${String(i).padStart(3, '0')}`;
  const scores = () => ({
    overall: next(101), strategicAlignment: next(101), businessValue: next(101), riskReduction: next(101), innovationImpact: next(101),
  });
  const list: ({ id: string } & Doc)[] = Array.from({ length: candidates }, (_, i) => ({
    id: id(i), ref: `PRJ-${i}`, status: 'planned', budget: (50 + next(900)) / 100, budgetCurrency: 'SAR', strategicScore: scores(),
    ...(i % 9 === 8 ? { dependencies: [id(i - 1)] } : {}),
  }));
  for (let i = 0; i < commitments; i++) list.push({ id: `k${i}`, ref: `RUN-${i}`, status: 'active', budget: (100 + next(200)) / 100 });
  return list;
}

describe.skipIf(!REPO || !PYTHON)('end to end: this app and a local AI-DOS', () => {
  beforeAll(async () => {
    vi.stubEnv('NASAQ_API_URL', ENGINE);
    vi.stubEnv('NASAQ_API_KEY', API_KEY);
    vi.stubEnv('NASAQ_PMO_WEBHOOK_SECRET', WEBHOOK_SECRET);
    vi.stubEnv('OPTIMIZATION_APPROVAL_WINDOW_DAYS', '');
    vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      if (!target.startsWith(ENGINE)) throw new Error(`this test calls nothing but the local engine: ${target}`);
      const lose = net.loseNextAnswer;
      net.loseNextAnswer = false;
      const answer = await realFetch(net.base + target.slice(ENGINE.length), init);
      if (!lose) {
        if (!net.tamper) return answer;
        const record = await answer.json();
        if (record && record.result) net.tamper(record);
        return new Response(JSON.stringify(record), { status: answer.status, headers: { 'content-type': 'application/json' } });
      }
      await answer.text();                                       // the engine finished; the answer never arrived
      throw new TypeError('the connection dropped');
    });
    mem = memDb();
    wired.db = mem.db;
    routes = await loadRoutes();
    workdir = mkdtempSync(path.join(tmpdir(), 'nasaq-e2e-'));
    const listening = await listen();
    receiver = listening.server;
    for (const [name, origin, flags] of [
      ['main', listening.origin, []], ['silent', '', []], ['broken', '', ['--no-solver']], ['slow', listening.origin, ['--slow-solver']],
    ] as const) {
      engines.push(await startEngine(name, origin, ...flags));
    }
    [main, silent, broken, slow] = engines;
  }, 200_000);

  afterAll(async () => {
    await Promise.all(engines.map(e => new Promise<void>((resolve) => {
      if (e.process.exitCode !== null) return resolve();
      e.process.once('exit', () => resolve());
      e.process.kill();
    })));
    receiver?.closeAllConnections();
    receiver?.close();
    if (workdir) rmSync(workdir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    net.base = main.base;
    net.loseNextAnswer = false;
    net.holdEvents = false;
    net.tamper = null;
    deliveries.length = 0;
    vi.useRealTimers();
    newOrg();
  });

  // ── the full cycle ─────────────────────────────────────────────────────────

  it('runs a portfolio from set-up to applied, and writes one field on the candidates', { timeout: 60_000 }, async () => {
    const run = await solved();
    expect(run.snapshotHash).toBe(golden.snapshot_hash);                // frozen here as both repositories expect
    expect(run.solverStatus).toBe('OPTIMAL');
    const result = checkSelection(run);
    expect(result.selected).toContain('p_c3');

    expect(deliveries.length).toBeGreaterThan(0);
    expect(deliveries.map(d => d.status)).toEqual(deliveries.map(() => 200));
    expect(deliveries.map(d => JSON.parse(d.body).event)).toContain('optimization.result_ready');

    const held = await engineRecord(run.id);
    expect(held.body).toMatchObject({ status: 'awaiting_decision', snapshot_hash: run.snapshotHash, result_hash: run.resultHash, solver_status: 'OPTIMAL' });

    const before = projectsNow();
    const approved = await decide(run.id, approval(run));
    expect(approved.status).toBe(200);
    expect(approved.body.run.status).toBe('approved');
    expect(projectsNow()).toEqual(before);                              // approving changes no project
    const decided = await engineRecord(run.id);
    expect(['approved', 'completed']).toContain(decided.body.status);
    expect(decided.body.decision).toMatchObject({ outcome: 'approved', result_hash: run.resultHash, approver: { uid: who.director } });

    expect((await stale(run.id)).body.stale).toBe(false);
    const applied = await apply(run.id);
    expect(applied.status).toBe(200);
    expect(applied.body.run.status).toBe('applied');

    const after = projectsNow();
    const candidates = new Set(run.snapshot!.candidates.map(c => projectPath(c.project_id)));
    after.forEach((doc, key) => {
      const { portfolioDecision, ...rest } = doc as Doc & { portfolioDecision?: { outcome: string; runId: string } };
      expect(rest).toEqual(before.get(key));                            // status and everything else untouched
      if (!candidates.has(key)) return expect(portfolioDecision).toBeUndefined();
      const chosen = result.selected.includes(key.split('/').pop()!);
      expect(portfolioDecision).toMatchObject({ runId: run.id, outcome: chosen ? 'selected' : 'not_selected' });
    });
    expect((await apply(run.id)).body.alreadyApplied).toBe(true);
  });

  it('takes a repeated event once, and refuses a changed one', { timeout: 60_000 }, async () => {
    const run = await solved();
    const first = deliveries.find(d => JSON.parse(d.body).event === 'optimization.result_ready')!;
    const before = JSON.stringify(mem.docs.get(`optimizationRuns/${run.id}`));
    const again = await routes.events(new NextRequest('http://127.0.0.1/api/nasaq/events', { method: 'POST', headers: first.headers, body: first.body }));
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ duplicate: true });
    const changed = await routes.events(new NextRequest('http://127.0.0.1/api/nasaq/events', { method: 'POST', headers: first.headers, body: first.body.replace(org, `${org}x`) }));
    expect(changed.status).toBe(401);
    expect(JSON.stringify(mem.docs.get(`optimizationRuns/${run.id}`))).toBe(before);
  });

  // ── the three runs that end without a plan ─────────────────────────────────

  it('sends nothing for a portfolio that readiness blocks', { timeout: 60_000 }, async () => {
    mem.docs.set(projectPath('p_new'), { ref: 'PRJ-099', status: 'planned', name: { ar: 'ب', en: 'b' } });
    const r = await start({ inputs: INPUTS });
    expect(r.body.run.status).toBe('blocked');
    expect(r.body.run.blockers.map((b: Doc) => b.code)).toContain('missing_budget');
    expect((await engineRecord(r.body.run.id)).status).toBe(404);
    expect(deliveries).toHaveLength(0);
  });

  it('reports a portfolio with no possible plan as that, with the engine\'s reasons and no selection', { timeout: 60_000 }, async () => {
    const r = await start({ inputs: { ...INPUTS, budgetCapMinor: 1_500_000_000, mandatory: ['p_b2'], mutuallyExclusive: [] } });
    expect(r.body.run.status).toBe('infeasible');
    const run = stored(r.body.run.id);
    const result = readResult(run);
    if (result?.kind !== 'infeasible') throw new Error('expected an infeasible result');
    expect(result.diagnostics[0]).toMatchObject({ code: 'mandatory_exceeds_budget' });
    expect(run.result!.selected).toEqual([]);
    expect((await decide(run.id, { outcome: 'approved', resultHash: run.resultHash })).status).toBe(409);
    expect((await apply(run.id)).status).toBe(409);
  });

  it('fails a run when the engine has no solver, and shows nothing as a result', { timeout: 60_000 }, async () => {
    net.base = broken.base;
    const r = await start({ inputs: INPUTS });
    expect(r.body.run).toMatchObject({ status: 'failed', reason: 'solver_unavailable', result: null });
    expect(readResult(stored(r.body.run.id))).toBeNull();
    expect((await engineRecord(r.body.run.id, org, broken)).status).toBe(404);
  });

  // ── things going wrong on the way ──────────────────────────────────────────

  it('keeps a run it could not send, and sends the same snapshot when asked again', { timeout: 60_000 }, async () => {
    net.base = NOWHERE;
    const r = await start({ inputs: INPUTS });
    expect(r.status).toBe(503);
    expect(r.body).toMatchObject({ error: 'engine_unreachable', run: { status: 'validating' } });
    net.base = main.base;
    const again = await start({ draftId: r.body.runId });
    expect(again.body.run).toMatchObject({ id: r.body.runId, status: 'awaiting_approval', snapshotHash: r.body.run.snapshotHash });
  });

  it('catches up from the engine when the answer and every event are lost', { timeout: 60_000 }, async () => {
    net.base = silent.base;
    net.loseNextAnswer = true;
    const r = await start({ inputs: INPUTS });
    expect(r.status).toBe(503);
    expect(stored(r.body.runId).status).toBe('validating');
    expect(deliveries).toHaveLength(0);
    const seen = await get(r.body.runId);
    expect(seen.body).toMatchObject({ engine: 'ok', run: { status: 'awaiting_approval' } });
    checkSelection(stored(r.body.runId));
  });

  it('is brought up to date by the events when only the answer is lost', { timeout: 60_000 }, async () => {
    net.loseNextAnswer = true;
    const r = await start({ inputs: INPUTS });
    expect(r.status).toBe(503);
    expect(stored(r.body.runId).status).toBe('awaiting_approval');
    checkSelection(stored(r.body.runId));
  });

  // ── decisions ──────────────────────────────────────────────────────────────

  it('records one decision, once, about the result that was seen', { timeout: 60_000 }, async () => {
    const run = await solved();
    const wrong = await decide(run.id, { ...approval(run), resultHash: `sha256:${'0'.repeat(64)}` });
    expect(wrong.status).toBe(409);
    expect(wrong.body.error).toBe('result_hash_mismatch');
    expect((await engineRecord(run.id)).body.status).toBe('awaiting_decision');
    expect((await decide(run.id, approval(run))).status).toBe(200);
    expect((await decide(run.id, approval(run))).body.repeated).toBe(true);
    expect((await decide(run.id, { ...approval(run), outcome: 'rejected', rationale: 'changed my mind' })).status).toBe(409);
  });

  it('rejects a plan on both sides, with a reason, and applies nothing', { timeout: 60_000 }, async () => {
    const run = await solved();
    expect((await decide(run.id, { outcome: 'rejected', resultHash: run.resultHash })).status).toBe(422);
    const before = projectsNow();
    const r = await decide(run.id, { outcome: 'rejected', resultHash: run.resultHash, rationale: 'not this quarter' });
    expect(r.body.run.status).toBe('rejected');
    expect((await engineRecord(run.id)).body.decision.outcome).toBe('rejected');
    expect((await apply(run.id)).status).toBe(409);
    expect(projectsNow()).toEqual(before);
  });

  it('cancels on both sides a run whose answer never came, and leaves a run at the gate to be decided', { timeout: 60_000 }, async () => {
    net.base = silent.base;
    net.loseNextAnswer = true;
    const lost = await start({ inputs: INPUTS });
    expect(stored(lost.body.runId).status).toBe('validating');
    expect((await cancel(lost.body.runId)).body.run.status).toBe('cancelled');
    expect((await engineRecord(lost.body.runId, org, silent)).body.status).toBe('cancelled');
    expect((await get(lost.body.runId)).body.run).toMatchObject({ status: 'cancelled', result: null });

    net.base = main.base;
    const atGate = await solved();
    const refused = await cancel(atGate.id);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe('not_cancellable');              // a result is rejected, with a reason
    expect((await engineRecord(atGate.id)).body.status).toBe('awaiting_decision');
  });

  it('cancels a run the engine never received', { timeout: 60_000 }, async () => {
    net.base = NOWHERE;
    const r = await start({ inputs: INPUTS });
    net.base = main.base;
    expect((await cancel(r.body.runId)).body.run.status).toBe('cancelled');
    expect((await engineRecord(r.body.runId)).status).toBe(404);
  });

  it('writes nothing when the portfolio changed after the approval', { timeout: 60_000 }, async () => {
    const run = await solved();
    await decide(run.id, approval(run));
    const key = projectPath('p_a1');
    mem.docs.set(key, { ...mem.docs.get(key)!, budget: 4.36 });
    const before = projectsNow();
    const r = await apply(run.id);
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ error: 'portfolio_changed', run: { status: 'expired' } });
    expect(projectsNow()).toEqual(before);
  });

  // ── who ────────────────────────────────────────────────────────────────────

  it('shows another organization nothing, on either side', { timeout: 60_000 }, async () => {
    const run = await solved();
    expect((await get(run.id, who.stranger)).status).toBe(404);
    expect((await decide(run.id, approval(run), who.stranger)).status).toBe(404);
    expect((await engineRecord(run.id, `${org}-other`)).status).toBe(404);
    expect((await realFetch(`${main.base}/api/pmo/optimization-runs/${run.id}?org_id=${org}`)).status).toBe(401);
  });

  // ── delivery that goes wrong ───────────────────────────────────────────────

  it('reaches the same state when the engine\'s events arrive in the wrong order', { timeout: 60_000 }, async () => {
    const run = await solvedUnheard();
    const events = deliveries.map(d => JSON.parse(d.body) as Doc);
    for (const event of [...events].reverse()) expect((await deliver(event)).status).toBe(200);
    for (const event of events) expect((await deliver(event)).body.duplicate).toBe(true);
    const seen = await get(run.id);
    expect(seen.body.run.status).toBe('awaiting_approval');
    checkSelection(stored(run.id));
    const moves = auditOf(run.id).filter(a => a.from !== a.to).map(a => a.to);
    expect(new Set(moves).size).toBe(moves.length);                     // no state entered twice
  });

  it('changes nothing for an event, correctly signed, about another organization or another snapshot', { timeout: 60_000 }, async () => {
    const run = await solvedUnheard();
    const ready = deliveries.map(d => JSON.parse(d.body) as Doc).find(e => e.event === 'optimization.result_ready')!;
    const before = JSON.stringify(mem.docs.get(`optimizationRuns/${run.id}`));
    const otherOrg = await deliver({ ...ready, org_id: `${org}-other` });
    expect(otherOrg).toMatchObject({ status: 409, body: { error: 'org_mismatch' } });
    const otherSnapshot = await deliver({ ...ready, snapshot_hash: `sha256:${'1'.repeat(64)}` });
    expect(otherSnapshot).toMatchObject({ status: 409, body: { error: 'snapshot_mismatch' } });
    expect(JSON.stringify(mem.docs.get(`optimizationRuns/${run.id}`))).toBe(before);
    expect(auditOf(run.id).map(a => a.action)).toEqual(expect.arrayContaining(['event.org_mismatch', 'event.snapshot_mismatch']));
  });

  // ── a result that is not what it says ──────────────────────────────────────

  it('stores nothing of a result changed on its way after the engine announced it', { timeout: 60_000 }, async () => {
    net.tamper = (record) => { record.result.selected = record.result.selected.slice(1); };
    const r = await start({ inputs: INPUTS });
    net.tamper = null;
    const run = stored(r.body.run.id);
    expect(run).toMatchObject({ status: 'failed', reason: 'result_rejected', result: null });
    expect((await decide(run.id, { outcome: 'approved', resultHash: run.resultHash ?? 'none' })).status).toBe(409);
    expect((await apply(run.id)).status).toBe(409);
    expect((await engineRecord(run.id)).body.status).toBe('awaiting_decision');
  });

  it('refuses a selection that breaks the snapshot, however consistently it is hashed', { timeout: 60_000 }, async () => {
    net.base = silent.base;
    net.loseNextAnswer = true;
    const lost = await start({ inputs: INPUTS });
    const frozen = stored(lost.body.runId).snapshot!;
    net.tamper = (record) => {
      record.result.selected = frozen.candidates.map(c => c.project_id);  // everything: over the cap and the exclusions
      record.result.result_hash = resultHashOf(record.result);
      record.result_hash = record.result.result_hash;
    };
    const seen = await get(lost.body.runId);
    net.tamper = null;
    expect(seen.body.run).toMatchObject({ status: 'failed', reason: 'result_rejected', result: null });
    expect(stored(lost.body.runId).failure!.reason).toMatch(/^selection_/);
  });

  // ── a decision that does not arrive ────────────────────────────────────────

  it('claims no approval the engine has not taken, and gives the decision back after a while', { timeout: 60_000 }, async () => {
    const run = await solved();
    net.base = NOWHERE;
    const r = await decide(run.id, approval(run));
    expect(r).toMatchObject({ status: 503, body: { error: 'engine_unreachable', run: { status: 'awaiting_approval' } } });
    expect(stored(run.id).pendingDecision).toMatchObject({ outcome: 'approved', by: who.director });
    expect((await apply(run.id)).status).toBe(409);
    net.base = main.base;
    expect((await engineRecord(run.id)).body.status).toBe('awaiting_decision');
    expect((await decide(run.id, approval(run))).body.error).toBe('decision_in_progress');

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 180_000);
    const later = await get(run.id);
    vi.useRealTimers();
    expect(later.body.run).toMatchObject({ status: 'awaiting_approval', pendingDecision: null });
    expect((await decide(run.id, approval(run))).body.run.status).toBe('approved');
  });

  it('adopts a decision the engine took when only its answer was lost', { timeout: 60_000 }, async () => {
    const run = await solved();
    net.loseNextAnswer = true;
    const r = await decide(run.id, approval(run));
    expect(r.status).toBe(503);
    const seen = await get(run.id);
    expect(seen.body.run).toMatchObject({ status: 'approved', decision: { outcome: 'approved', by: who.director }, pendingDecision: null });
    expect(auditOf(run.id).filter(a => a.to === 'approved' && a.from === 'awaiting_approval')).toHaveLength(1);
  });

  // ── cancelling while the engine is solving ─────────────────────────────────

  it('cancels a run while it is being solved, and keeps nothing of the solve that finishes after', { timeout: 90_000 }, async () => {
    net.base = slow.base;
    const sending = start({ inputs: INPUTS });
    const mine = () => Array.from(mem.docs.entries()).find(([k, v]) => k.split('/').length === 2 && k.startsWith('optimizationRuns/') && v.orgId === org);
    const until = Date.now() + 30_000;
    let id = '';
    while (Date.now() < until) {
      const found = mine();
      if (found) {
        id = found[0].split('/')[1];
        if ((await engineRecord(id, org, slow)).body.status === 'running') break;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    expect((await engineRecord(id, org, slow)).body.status, slow.log()).toBe('running');
    const cancelled = await cancel(id);
    expect(cancelled.body.run?.status, JSON.stringify(cancelled.body).slice(0, 500)).toBe('cancelled');
    await sending;                                                       // the solve ends after the cancel
    expect(stored(id)).toMatchObject({ status: 'cancelled', result: null, resultHash: null });
    const held = await engineRecord(id, org, slow);
    expect(held.body).toMatchObject({ status: 'cancelled', result: null });
    expect((await get(id)).body.run).toMatchObject({ status: 'cancelled', result: null });
  });

  // ── a plan that is not proven best ─────────────────────────────────────────

  it('shows a plan the solver did not prove optimal as that, and takes an approval only with the acknowledgement', { timeout: 120_000 }, async () => {
    const hard = hardPortfolio(300);
    newOrg(hard.projects);
    const run = await solved(hard.inputs);
    expect(run.solverStatus).toBe('FEASIBLE');
    const result = checkSelection(run);
    expect((run.result!.best_bound as number)).toBeGreaterThan(result.objectiveValue!);
    const silentApproval = await decide(run.id, { ...approval(run), acknowledgedNotOptimal: false });
    expect(silentApproval).toMatchObject({ status: 422, body: { error: 'acknowledgement_required' } });
    expect((await engineRecord(run.id)).body.status).toBe('awaiting_decision');
    expect((await decide(run.id, approval(run))).body.run.status).toBe('approved');
    expect((await engineRecord(run.id)).body.decision.acknowledged_not_optimal).toBe(true);
    expect((await apply(run.id)).body.run.status).toBe('applied');
  });

  // ── size ───────────────────────────────────────────────────────────────────

  it('completes a cycle with 100 candidates, 20 commitments, dependencies and exclusions', { timeout: 120_000 }, async () => {
    const projects = largePortfolio(100, 20);
    newOrg(projects);
    const total = (status: string) => projects.filter(p => p.status === status).reduce((a, p) => a + Math.round((p.budget as number) * 1e8), 0);
    const run = await solved({
      currency: 'SAR', budgetCapMinor: total('active') + Math.floor(total('planned') * 0.4),
      objective: { mode: 'weighted_dimensions', weights: { strategic_alignment: 40, business_value: 25, risk_reduction: 20, innovation_impact: 15 } },
      mandatory: ['c000'], leftOut: [], mutuallyExclusive: [['c001', 'c002', 'c003'], ['c010', 'c020']], maxSelected: 60, timeLimitS: 20,
    });
    expect(run.snapshot!.candidates).toHaveLength(100);
    const result = checkSelection(run);
    expect(result.selected.length).toBeGreaterThan(0);
    expect(result.selected.length).toBeLessThanOrEqual(60);
    expect(result.notSelected).toHaveLength(100 - result.selected.length);
    expect((await decide(run.id, approval(run))).body.run.status).toBe('approved');
    expect((await apply(run.id)).body.run.status).toBe('applied');
    expect(Array.from(projectsNow().values()).filter(p => p.portfolioDecision)).toHaveLength(100);
  });
});
