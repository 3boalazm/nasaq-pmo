'use client';

/**
 * How the Decision Intelligence pages reach data — browser only.
 *
 * Lists are read from Firestore with a query on the user's own organization,
 * which the rules allow to the three admin roles. One run is read through the
 * API, because that read also asks the engine what it holds. Every write is an
 * API route: the browser never writes a run, a profile, a decision or a
 * project's portfolioDecision.
 */
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase/config';
import { COLLECTIONS, type Project } from '@/lib/types';
import type { ReadinessReport } from './readiness';
import { readRun } from './stored';
import { OPTIMIZATION_PROFILES, OPTIMIZATION_RUNS, type OptimizationProfile, type OptimizationRun } from './types';

/** The newest runs a list page reads. */
export const LIST_LIMIT = 200;

export class ApiError extends Error {
  constructor(public status: number, public code: string, public body: Record<string, unknown> = {}) {
    super(code);
  }
}

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new ApiError(401, 'unauthorized');
  let r: Response;
  try {
    r = await fetch(path, {
      method, cache: 'no-store',
      headers: { authorization: `Bearer ${await user.getIdToken()}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  const answer = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new ApiError(r.status, typeof answer.error === 'string' ? answer.error : r.status === 401 ? 'unauthorized' : `http_${r.status}`, answer);
  return answer as T;
}

export const errorCode = (e: unknown): string => (e instanceof ApiError ? e.code : 'unknown');

const runPath = (id: string) => `/api/optimization/runs/${encodeURIComponent(id)}`;

export interface RunView { run: OptimizationRun; engine: string }
export interface Settings { explain: boolean; engineConfigured: boolean; approvalWindowDays: number | null }

export const runs = {
  get: (id: string) => api<RunView>('GET', runPath(id)),
  start: (body: Record<string, unknown>) => api<{ run: OptimizationRun }>('POST', '/api/optimization/runs', body),
  decide: (id: string, body: Record<string, unknown>) => api<{ run: OptimizationRun }>('POST', `${runPath(id)}/decision`, body),
  apply: (id: string) => api<{ run: OptimizationRun }>('POST', `${runPath(id)}/apply`),
  cancel: (id: string) => api<{ run: OptimizationRun }>('POST', `${runPath(id)}/cancel`),
  discard: (id: string) => api<{ ok: true }>('DELETE', `${runPath(id)}/draft`),
  staleCheck: (id: string) => api<{ stale: boolean; changes: { projectId: string; change: string }[] }>('POST', `${runPath(id)}/stale-check`),
};

/** Whether these inputs could be run now. Writes nothing and does not contact the engine. */
export const readiness = (inputs: Record<string, unknown>) => api<ReadinessReport>('POST', '/api/optimization/readiness', inputs);

export const settings = {
  get: () => api<Settings>('GET', '/api/optimization/settings'),
  put: (explain: boolean) => api<Settings>('PUT', '/api/optimization/settings', { explain }),
};

export const profiles = {
  create: (body: Record<string, unknown>) => api<{ profile: OptimizationProfile }>('POST', '/api/optimization/profiles', body),
  update: (id: string, body: Record<string, unknown>) => api<{ profile: OptimizationProfile }>('PUT', `/api/optimization/profiles/${encodeURIComponent(id)}`, body),
};

const mine = (name: string, orgId: string) =>
  query(collection(db, name), where('orgId', '==', orgId), orderBy('createdAt', 'desc'), limit(LIST_LIMIT));

export async function listRuns(orgId: string): Promise<OptimizationRun[]> {
  const snap = await getDocs(mine(OPTIMIZATION_RUNS, orgId));
  return snap.docs.map(d => ({ ...readRun(d.data()), id: d.id }));
}

export async function listProfiles(orgId: string): Promise<OptimizationProfile[]> {
  const snap = await getDocs(mine(OPTIMIZATION_PROFILES, orgId));
  return snap.docs.map(d => ({ ...(d.data() as OptimizationProfile), id: d.id }));
}

/** Every project of the organization, deleted ones included, so that names and "no longer exists" can be told apart. */
export async function listAllProjects(orgId: string): Promise<Project[]> {
  const snap = await getDocs(collection(db, COLLECTIONS.projects(orgId)));
  return snap.docs.map(d => ({ ...(d.data() as Project), id: d.id }));
}
