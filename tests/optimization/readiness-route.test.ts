import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import input from '../fixtures/optimization/portfolio-01.input.json';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import { fakeDb, type FakeDb } from './_fakeDb';

// The route reaches Firebase through lib/firebase/admin and nothing else.
const admin = vi.hoisted(() => ({ auth: null as unknown, db: null as unknown }));
vi.mock('@/lib/firebase/admin', () => ({ adminAuth: () => admin.auth, adminDb: () => admin.db }));

import { POST } from '@/app/api/optimization/readiness/route';

const ROOT = path.resolve(__dirname, '../..');
const TOKENS: Record<string, string> = { 'token-director': 'u-director', 'token-pm': 'u-pm', 'token-other': 'u-other', 'token-ghost': 'u-ghost' };
const projectsOf = (extra: Record<string, unknown> = {}) =>
  Object.fromEntries(input.projects.map(({ id, ...rest }) => [id, { ...rest, ...extra }]));

let store: FakeDb;
let outbound: ReturnType<typeof vi.fn>;

beforeEach(() => {
  store = fakeDb({
    users: {
      'u-director': { orgId: 'org-1', role: 'pmo_director', isActive: true },
      'u-pm': { orgId: 'org-1', role: 'project_manager', isActive: true },
      'u-other': { orgId: 'org-2', role: 'org_admin', isActive: true },
    },
    projects: {
      'org-1': projectsOf(),
      'org-2': { only: { ref: 'O-1', status: 'planned', budget: 1, strategicScore: { overall: 1 } } },
    },
  });
  admin.db = store.db;
  admin.auth = { verifyIdToken: async (t: string) => { if (!TOKENS[t]) throw new Error('bad token'); return { uid: TOKENS[t] }; } };
  outbound = vi.fn(async () => { throw new Error('the readiness check must not make a network call'); });
  vi.stubGlobal('fetch', outbound);
});
afterEach(() => vi.unstubAllGlobals());

function post(body: unknown, token: string | null = 'token-director', raw = false) {
  return POST(new NextRequest('http://localhost/api/optimization/readiness', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: raw ? (body as string) : JSON.stringify(body),
  }));
}

describe('POST /api/optimization/readiness', () => {
  it('answers ready, with the hash and without the snapshot', async () => {
    const r = await post(input.inputs);
    expect(r.status).toBe(200);
    const report = await r.json();
    expect(report.status).toBe('ready');
    expect(report.snapshotHash).toBe(golden.snapshot_hash);
    expect(report.portfolio).toMatchObject({ candidates: 4, commitments: 3, committedMinor: 1020500000, availableMinor: 1479500000 });
    expect(Object.keys(report).sort()).toEqual(['blockers', 'inputErrors', 'portfolio', 'snapshotHash', 'status']);
  });

  it('answers blocked, with what stops the run and where', async () => {
    store = fakeDb({
      users: { 'u-director': { orgId: 'org-1', role: 'pmo_director', isActive: true } },
      projects: { 'org-1': { ...projectsOf(), p_a1: { ref: 'PRJ-001', status: 'planned', strategicScore: { overall: 82, strategicAlignment: 95, riskReduction: 40, innovationImpact: 88 } } } },
    });
    admin.db = store.db;
    const r = await post(input.inputs);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({
      status: 'blocked',
      snapshotHash: null,
      blockers: [
        { code: 'missing_budget', projectId: 'p_a1', ref: 'PRJ-001', path: 'projects/p_a1/budget' },
        { code: 'missing_score', projectId: 'p_a1', dimension: 'business_value', path: 'projects/p_a1/strategicScore/businessValue' },
      ],
    });
  });

  it('reads the caller\'s profile and their organization\'s projects, and nothing else', async () => {
    await post(input.inputs);
    expect(store.reads).toHaveLength(2);
    expect(store.reads[0]).toBe('doc users/u-director');
    expect(store.reads[1]).toMatch(/^collection organizations\/org-1\/projects select /);
  });

  it('contacts nothing: ready or blocked, no request leaves the server', async () => {
    await post(input.inputs);
    await post({ ...input.inputs, timeLimitS: 0 });
    expect(outbound).not.toHaveBeenCalled();
  });

  it('takes the organization from the profile; a request that names one is refused', async () => {
    const r = await post({ ...input.inputs, orgId: 'org-2' });
    const report = await r.json();
    expect(report.status).toBe('blocked');
    expect(report.inputErrors).toEqual([{ code: 'unknown_field', ids: ['orgId'], path: 'inputs' }]);
    expect(store.reads.some(x => x.includes('org-2'))).toBe(false);
  });

  it('shows another organization\'s director only their own projects', async () => {
    const r = await post({ currency: 'SAR', budgetCapMinor: 1000000000, objective: { mode: 'overall_only' }, timeLimitS: 30 }, 'token-other');
    const report = await r.json();
    expect(report).toMatchObject({ status: 'ready', portfolio: { candidates: 1, commitments: 0 } });
    expect(store.reads.some(x => x.includes('org-1'))).toBe(false);
    // and org-1's ids mean nothing there
    const named = await (await post({ currency: 'SAR', budgetCapMinor: 1000000000, objective: { mode: 'overall_only' }, timeLimitS: 30, mandatory: ['p_a1'] }, 'token-other')).json();
    expect(named.inputErrors).toEqual([{ code: 'unknown_mandatory', ids: ['p_a1'], path: 'inputs/mandatory' }]);
  });

  it.each([
    ['no token', null, 401, 'unauthenticated'],
    ['a token that does not verify', 'token-forged', 401, 'unauthenticated'],
    ['a role that may not run', 'token-pm', 403, 'forbidden'],
    ['a user with no profile', 'token-ghost', 403, 'forbidden'],
  ])('refuses %s before reading any project', async (_name, token, status, error) => {
    const r = await post(input.inputs, token);
    expect(r.status).toBe(status);
    expect(await r.json()).toEqual({ error });
    expect(store.reads.some(x => x.startsWith('collection'))).toBe(false);
  });

  it('refuses an inactive director', async () => {
    store = fakeDb({ users: { 'u-director': { orgId: 'org-1', role: 'pmo_director', isActive: false } }, projects: { 'org-1': projectsOf() } });
    admin.db = store.db;
    expect((await post(input.inputs)).status).toBe(403);
    expect(store.reads).toEqual(['doc users/u-director']);
  });

  it('answers 503 when the server has no Firebase credentials', async () => {
    admin.auth = null; admin.db = null;
    const r = await post(input.inputs);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: 'firebase_admin_not_configured' });
  });

  it('answers 400 to a body that is not JSON, and reads no project', async () => {
    const r = await post('{not json', 'token-director', true);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'invalid_json' });
    expect(store.reads.some(x => x.startsWith('collection'))).toBe(false);
  });

  it('answers blocked to JSON that is not a request', async () => {
    const report = await (await post([1, 2, 3])).json();
    expect(report).toMatchObject({ status: 'blocked', inputErrors: [{ code: 'invalid_request', path: 'inputs' }] });
  });
});

describe('the readiness path has no way to the engine and no way to write', () => {
  const FILES = [
    'app/api/optimization/readiness/route.ts',
    'lib/optimization/access.ts', 'lib/optimization/projects.ts', 'lib/optimization/readiness.ts',
    'lib/optimization/snapshot.ts', 'lib/optimization/limits.ts', 'lib/optimization/money.ts',
    'lib/optimization/canonical.ts', 'lib/optimization/types.ts',
  ];
  const source = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

  it.each(FILES)('%s', (file) => {
    const code = source(file);
    expect(code).not.toMatch(/nasaq\/server|nasaqFetch|NASAQ_API|\bfetch\s*\(/);
    // No write to Firestore: no transaction, batch or sentinel value, and nothing written through a document
    // or a collection. (The route tests above also run against a store that has no write methods at all.)
    expect(code).not.toMatch(/runTransaction|\.batch\s*\(|bulkWriter|FieldValue|\.(doc|collection)\([^)]*\)\s*\.(set|update|create|delete|add)\s*\(/);
  });

  it('covers every file the route is built from', () => {
    const imported = new Set<string>();
    const walk = (file: string) => {
      if (imported.has(file)) return;
      imported.add(file);
      const dir = path.dirname(file);
      for (const m of Array.from(source(file).matchAll(/from\s+'([^']+)'/g))) {
        const target = m[1].startsWith('@/') ? m[1].slice(2) : m[1].startsWith('.') ? path.posix.join(dir, m[1]) : null;
        if (target && fs.existsSync(path.join(ROOT, `${target}.ts`))) walk(`${target}.ts`);
      }
    };
    walk('app/api/optimization/readiness/route.ts');
    // lib/firebase/admin is the read connection; lib/nasaq/access verifies the token (it also holds the project routes' helpers).
    const own = Array.from(imported).filter(f => f !== 'lib/firebase/admin.ts' && f !== 'lib/nasaq/access.ts').sort();
    expect(own).toEqual([...FILES].sort());
  });
});
