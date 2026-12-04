import { describe, expect, it } from 'vitest';
import input from '../fixtures/optimization/portfolio-01.input.json';
import golden from '../fixtures/optimization/portfolio-01.snapshot.json';
import { SNAPSHOT_PROJECT_FIELDS, loadOrgProjects } from '@/lib/optimization/projects';
import { assessReadiness } from '@/lib/optimization/readiness';
import { fakeDb } from './_fakeDb';

const stored = (extra: Record<string, unknown> = {}) =>
  Object.fromEntries(input.projects.map(({ id, ...rest }) => [id, { ...rest, ...extra }]));

describe('loading an organization\'s projects', () => {
  it('reads that organization\'s projects, once, and only the fields a snapshot is built from', async () => {
    const { db, reads } = fakeDb({ projects: { 'org-1': stored(), 'org-2': { other: { status: 'planned', budget: 1 } } } });
    const projects = await loadOrgProjects(db, 'org-1');
    expect(reads).toEqual([`collection organizations/org-1/projects select ${SNAPSHOT_PROJECT_FIELDS.join(',')}`]);
    expect(projects.map(p => p.id).sort()).toEqual(input.projects.map(p => p.id).sort());
    expect(projects.some(p => p.id === 'other')).toBe(false);
  });

  it('asks for no name, description, client or person', () => {
    expect([...SNAPSHOT_PROJECT_FIELDS].sort()).toEqual(
      ['budget', 'budgetCurrency', 'dependencies', 'isDeleted', 'isTemplate', 'ref', 'status', 'strategicScore']);
  });

  it('returns nothing beyond those fields, even if more comes back', async () => {
    const { db } = fakeDb({ projects: { 'org-1': stored({ name: { en: 'SECRET-NAME' }, clientName: 'SECRET-CLIENT', managerId: 'SECRET-PERSON' }) } });
    // a store that ignores select() and returns whole documents
    const leaky = { collection: (path: string) => ({ select: () => ({ get: async () => ({
      docs: Object.entries(stored({ name: { en: 'SECRET-NAME' }, managerId: 'SECRET-PERSON' })).map(([id, d]) => ({ id, data: () => d })),
    }) }) }) } as never;
    expect(JSON.stringify(await loadOrgProjects(db, 'org-1'))).not.toContain('SECRET');
    expect(JSON.stringify(await loadOrgProjects(leaky, 'org-1'))).not.toContain('SECRET');
  });

  it('takes the id from the document, not from a field inside it', async () => {
    const { db } = fakeDb({ projects: { 'org-1': { real: { id: 'forged', status: 'planned', budget: 1 } } } });
    expect((await loadOrgProjects(db, 'org-1')).map(p => p.id)).toEqual(['real']);
  });

  it('includes deleted projects and templates, for the builder to tell dependencies apart', async () => {
    const { db } = fakeDb({ projects: { 'org-1': stored() } });
    const projects = await loadOrgProjects(db, 'org-1');
    expect(projects.find(p => p.id === 'p_del')?.isDeleted).toBe(true);
    expect(projects.find(p => p.id === 'p_tpl')?.isTemplate).toBe(true);
  });

  it('gives the builder what it needs for the golden snapshot', async () => {
    const { db } = fakeDb({ projects: { 'org-1': stored() } });
    const r = assessReadiness(await loadOrgProjects(db, 'org-1'), input.inputs);
    expect(r.status).toBe('ready');
    expect(r.report.snapshotHash).toBe(golden.snapshot_hash);
  });

  it.each(['', 'a/b', undefined, 5])('refuses an organization id of %j', async (orgId) => {
    const { db, reads } = fakeDb({});
    await expect(loadOrgProjects(db, orgId as string)).rejects.toThrow('invalid orgId');
    expect(reads).toEqual([]);
  });
});
