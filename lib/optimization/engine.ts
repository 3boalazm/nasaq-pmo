/**
 * The engine's run API, as this app calls it — server only.
 *
 * Four calls (AI-DOS: /api/pmo/optimization-runs), all made with the PMO's key
 * from the server. A call resolves with the HTTP status and the parsed body, or
 * rejects when the engine could not be reached in time. What an answer means is
 * decided by the caller.
 */
import { nasaqConfigured, nasaqFetch } from '@/lib/nasaq/server';
import type { PortfolioSnapshot } from './types';

export interface EngineReply { status: number; body: unknown }

export interface CreateRequest {
  org_id: string;
  run_id: string;
  snapshot_hash: string;
  snapshot: PortfolioSnapshot;
  explain: boolean;
}

export interface DecisionRequest {
  org_id: string;
  outcome: 'approved' | 'rejected';
  approver: { uid: string; name: string };
  result_hash: string;
  acknowledged_not_optimal: boolean;
}

export interface Engine {
  /** An address and a key. Without both, nothing is sent anywhere. */
  configured(): boolean;
  create(request: CreateRequest): Promise<EngineReply>;
  fetchRun(runId: string, orgId: string): Promise<EngineReply>;
  decide(runId: string, request: DecisionRequest): Promise<EngineReply>;
  cancel(runId: string, orgId: string): Promise<EngineReply>;
}

/** Creating or reading a run can solve it inside the request; the routes allow 60 s. */
const SOLVE_TIMEOUT_MS = 55_000;
const SHORT_TIMEOUT_MS = 20_000;

const RUNS = '/api/pmo/optimization-runs';
const runPath = (runId: string) => `${RUNS}/${encodeURIComponent(runId)}`;

async function call(path: string, timeoutMs: number, body?: unknown): Promise<EngineReply> {
  const r = await nasaqFetch(path, {
    signal: AbortSignal.timeout(timeoutMs),
    ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}

export const nasaqEngine: Engine = {
  configured: () => nasaqConfigured(),
  create: request => call(RUNS, SOLVE_TIMEOUT_MS, request),
  fetchRun: (runId, orgId) => call(`${runPath(runId)}?org_id=${encodeURIComponent(orgId)}`, SOLVE_TIMEOUT_MS),
  decide: (runId, request) => call(`${runPath(runId)}/decision`, SOLVE_TIMEOUT_MS, request),
  cancel: (runId, orgId) => call(`${runPath(runId)}/cancel`, SHORT_TIMEOUT_MS, { org_id: orgId }),
};

// ── the engine's record of a run ─────────────────────────────────────────────

export const ENGINE_RUN_STATUSES = [
  'received', 'running', 'awaiting_decision', 'approved', 'completed', 'rejected', 'infeasible', 'failed', 'cancelled',
] as const;
export type EngineRunStatus = (typeof ENGINE_RUN_STATUSES)[number];

export interface EngineRecord {
  status: EngineRunStatus;
  solverStatus: string | null;
  reason: string | null;
  resultHash: string | null;
  result: Record<string, unknown> | null;
  decision: { outcome: string; approverUid: string; resultHash: string } | null;
  eventSeq: number;
  aidosRunId: string | null;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const AIDOS_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;

/**
 * The engine's answer about one run, or null when it is not about this run, this
 * organization and this snapshot, or does not read as a record at all.
 */
export function parseEngineRecord(body: unknown, run: { id: string; orgId: string; snapshotHash: string | null }): EngineRecord | null {
  if (!isPlainObject(body)) return null;
  if (body.run_id !== run.id || body.org_id !== run.orgId) return null;
  if (!run.snapshotHash || body.snapshot_hash !== run.snapshotHash) return null;
  if (typeof body.status !== 'string' || !(ENGINE_RUN_STATUSES as readonly string[]).includes(body.status)) return null;
  const seq = body.event_seq;
  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0) return null;
  const d = body.decision;
  const decision = isPlainObject(d) && isPlainObject(d.approver)
    ? { outcome: String(d.outcome), approverUid: String(d.approver.uid), resultHash: String(d.result_hash) }
    : null;
  const aidos = text(body.aidos_run_id);
  return {
    status: body.status as EngineRunStatus,
    solverStatus: text(body.solver_status),
    reason: text(body.reason),
    resultHash: text(body.result_hash),
    result: isPlainObject(body.result) ? body.result : null,
    decision,
    eventSeq: seq,
    aidosRunId: aidos && AIDOS_ID.test(aidos) ? aidos : null,
  };
}
