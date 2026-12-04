import { describe, expect, it } from 'vitest';
import { OPTIMIZATION_ROLES, authorize, type OptimizationAction } from '@/lib/optimization/access';

const ROLES = ['platform_admin', 'org_admin', 'pmo_director', 'consultant', 'project_manager', 'team_member',
  'client_executive', 'client_stakeholder'];
const ACTIONS: OptimizationAction[] = ['view', 'run', 'decide', 'apply', 'edit_profiles'];
const profile = (role: string, patch: Record<string, unknown> = {}) => ({ orgId: 'org-1', role, isActive: true, ...patch });

describe('who may do what with optimization runs', () => {
  // The matrix in 05-security-and-tenancy.md, spelled out so a change to the code shows here.
  const MAY: Record<OptimizationAction, string[]> = {
    view: ['org_admin', 'pmo_director', 'platform_admin'],
    run: ['org_admin', 'pmo_director'],
    decide: ['org_admin', 'pmo_director'],
    apply: ['org_admin', 'pmo_director'],
    edit_profiles: ['org_admin', 'pmo_director'],
  };

  it.each(ACTIONS.flatMap(action => ROLES.map(role => [action, role] as const)))('%s as %s', (action, role) => {
    const r = authorize(profile(role), action);
    expect(r.ok).toBe(MAY[action].includes(role));
    if (r.ok) expect(r).toEqual({ ok: true, orgId: 'org-1', role });
  });

  it('is the matrix the code holds', () => {
    ACTIONS.forEach(action => expect([...OPTIMIZATION_ROLES[action]].sort()).toEqual([...MAY[action]].sort()));
    expect(Object.keys(OPTIMIZATION_ROLES).sort()).toEqual([...ACTIONS].sort());
  });

  it('gives a platform admin nothing beyond viewing their own organization', () => {
    expect(authorize(profile('platform_admin', { orgId: 'org-9' }), 'view')).toEqual({ ok: true, orgId: 'org-9', role: 'platform_admin' });
    ACTIONS.filter(a => a !== 'view').forEach(a => expect(authorize(profile('platform_admin'), a).ok).toBe(false));
  });

  it.each([
    ['no profile', undefined],
    ['a profile that is not an object', 'pmo_director'],
    ['an inactive user', profile('pmo_director', { isActive: false })],
    ['isActive that is not exactly true', profile('pmo_director', { isActive: 'true' })],
    ['no organization', profile('pmo_director', { orgId: '' })],
    ['an organization that is not text', profile('pmo_director', { orgId: 7 })],
    ['an organization that is a path', profile('pmo_director', { orgId: 'org-1/projects' })],
    ['no role', profile('pmo_director', { role: undefined })],
    ['a role that is a list', profile('pmo_director', { role: ['pmo_director'] })],
    ['an unknown role', profile('superuser')],
  ])('refuses %s', (_name, p) => {
    ACTIONS.forEach(a => expect(authorize(p, a)).toEqual({ ok: false }));
  });

  it('refuses an action it does not know', () => {
    expect(authorize(profile('org_admin'), 'delete_everything' as OptimizationAction)).toEqual({ ok: false });
    expect(authorize(profile('org_admin'), 'constructor' as OptimizationAction)).toEqual({ ok: false });
  });
});
