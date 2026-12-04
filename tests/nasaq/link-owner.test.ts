/**
 * nasaqLinks/{projectId} decides which organisation the engine's project belongs
 * to. Organisations choose their own project ids, so one of them can create a
 * project under another's id: the link must stay with whoever made it.
 */
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memDb, type MemDb } from '../optimization/_memDb';

const wired = vi.hoisted(() => ({ db: null as unknown, engine: [] as string[] }));
vi.mock('@/lib/firebase/admin', () => ({
  adminDb: () => wired.db,
  // the token is the user's id: who is calling is the only thing these tests vary
  adminAuth: () => ({ verifyIdToken: async (token: string) => ({ uid: token }) }),
}));
vi.mock('@/lib/nasaq/server', () => ({
  NASAQ_SOURCE: 'nasaq-pmo',
  NASAQ_URL: 'http://engine.test',
  nasaqConfigured: () => true,
  nasaqFetch: async (path: string, init?: { method?: string }) => {
    wired.engine.push(`${init?.method || 'GET'} ${path}`);
    return new Response(JSON.stringify({ project_id: 'prj-a', sources: [] }), { status: 200 });
  },
}));

// what goes into the file sent to the engine is tested elsewhere
vi.mock('@/lib/nasaq/brief', () => ({ buildBrief: async () => ({ name: 'p' }), briefHash: () => 'hash-b' }));

import { GET, POST } from '@/app/api/nasaq/projects/[projectId]/route';
import { POST as research } from '@/app/api/nasaq/projects/[projectId]/research/route';
import { GET as listFeedback } from '@/app/api/nasaq/projects/[projectId]/feedback/route';
import { projectInCallersOrg } from '@/lib/nasaq/access';

const PROJECT = 'proj-1';
const LINK = `nasaqLinks/${PROJECT}`;
let mem: MemDb;

const profile = (orgId: string) => ({ orgId, role: 'org_admin', isActive: true });
const project = { name: { ar: 'مشروع', en: 'Project' }, clientId: '', status: 'active' };

beforeEach(() => {
  wired.engine = [];
  mem = memDb({
    'users/alice': profile('org-a'),
    'users/mallory': profile('org-b'),
    [`organizations/org-a/projects/${PROJECT}`]: project,
    // mallory's organisation created a project of its own under the same id
    [`organizations/org-b/projects/${PROJECT}`]: project,
    [LINK]: { orgId: 'org-a', projectId: PROJECT, nasaqProjectId: 'prj-a', briefHash: 'hash-a' },
  });
  wired.db = mem.db;
});

const ctx = { params: { projectId: PROJECT } };
const as = (uid: string, method = 'GET', body?: unknown) => new NextRequest(`http://localhost/api/nasaq/projects/${PROJECT}`, {
  method, headers: { authorization: `Bearer ${uid}` }, body: body ? JSON.stringify(body) : undefined,
});

describe('a link belongs to the organisation that made it', () => {
  it.each([
    ['reading the execution project', () => GET(as('mallory'), ctx)],
    ['opening one', () => POST(as('mallory', 'POST', { name: 'mine now' }), ctx)],
    ['asking for research', () => research(as('mallory', 'POST'), ctx)],
    ['listing deliverables', () => listFeedback(as('mallory'), ctx)],
  ])('refuses another organisation %s, and the engine hears nothing', async (_name, request) => {
    const before = mem.get(LINK);
    const r = await request();
    expect(r.status).toBe(404);
    expect(wired.engine).toEqual([]);
    expect(mem.get(LINK)).toEqual(before);
    expect(mem.writes).toEqual([]);
  });

  it('keeps serving the organisation that holds it', async () => {
    const me = await projectInCallersOrg('alice', PROJECT);
    expect(me).toEqual({ role: 'org_admin', orgId: 'org-a' });
    expect(mem.get(LINK)).toMatchObject({ orgId: 'org-a', nasaqProjectId: 'prj-a', briefHash: 'hash-a' });
  });

  it('gives an unlinked project to the first organisation that opens it, and only to it', async () => {
    mem.docs.delete(LINK);
    expect(await projectInCallersOrg('alice', PROJECT)).toEqual({ role: 'org_admin', orgId: 'org-a' });
    const second = await projectInCallersOrg('mallory', PROJECT);
    expect((second as Response).status).toBe(404);
    expect(mem.get(LINK)).toMatchObject({ orgId: 'org-a' });
  });

  it('links nothing for a project the organisation does not have', async () => {
    mem.docs.delete(LINK);
    mem.docs.delete(`organizations/org-b/projects/${PROJECT}`);
    const r = await projectInCallersOrg('mallory', PROJECT);
    expect((r as Response).status).toBe(404);
    expect(mem.writes).toEqual([]);
  });
});
