/**
 * Events from the engine about an optimization run: what they must look like,
 * and what each one does to a run. Pure — the receiver (eventReceiver.ts) does
 * the reading and writing.
 *
 * Delivery is at least once and in any order. So every event has an id (seen
 * before → nothing happens again) and a per-run sequence number (not newer
 * than the last one applied → nothing happens). An event can only move a run
 * forward, and only along the lifecycle table.
 *
 * The result is never in an event. `optimization.result_ready` carries a hash;
 * the receiver fetches the result from the engine and judges it (result.ts).
 */
import { IN_FLIGHT, canTransition } from './lifecycle';
import type { ResultVerdict } from './result';
import type { RunFailureReason, RunStatus } from './types';

export const RUN_EVENT_NAMES = [
  'optimization.started', 'optimization.progress', 'optimization.validation_failed',
  'optimization.result_ready', 'optimization.approval_needed', 'optimization.completed',
  'optimization.failed', 'optimization.cancelled',
] as const;
export type RunEventName = (typeof RUN_EVENT_NAMES)[number];

export const ENGINE_STAGES = ['Discover', 'Research', 'Synthesize', 'Decide', 'Plan', 'Execute', 'Review', 'Ship'];

const FAILURE_REASONS: readonly RunFailureReason[] =
  ['solver_unavailable', 'verification_failed', 'model_invalid', 'solver_unknown', 'snapshot_rejected', 'result_rejected', 'internal'];

export interface RunEvent {
  v: 2;
  eventId: string;
  /** a known name, or whatever the engine sent — an unknown one is acknowledged and ignored */
  event: string;
  runId: string;
  orgId: string;
  aidosRunId: string | null;
  seq: number;
  snapshotHash: string;
  data: Record<string, unknown>;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const HASH = /^sha256:[0-9a-f]{64}$/;
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Envelope v2, read strictly. `error` names the first field that is wrong. */
export function parseRunEvent(raw: unknown): { ok: true; event: RunEvent } | { ok: false; error: string } {
  const bad = (field: string) => ({ ok: false as const, error: field });
  if (!isPlainObject(raw)) return bad('envelope');
  if (raw.v !== 2) return bad('v');
  if (raw.target_type !== 'optimization_run') return bad('target_type');
  // Ids end up in document paths: letters, digits and a few separators, nothing that can change a path.
  if (typeof raw.event_id !== 'string' || !ID.test(raw.event_id)) return bad('event_id');
  if (typeof raw.external_id !== 'string' || !ID.test(raw.external_id)) return bad('external_id');
  if (typeof raw.org_id !== 'string' || !raw.org_id || raw.org_id.length > 128 || raw.org_id.includes('/')) return bad('org_id');
  if (typeof raw.event !== 'string' || !raw.event || raw.event.length > 80) return bad('event');
  if (typeof raw.seq !== 'number' || !Number.isSafeInteger(raw.seq) || raw.seq < 1) return bad('seq');
  if (typeof raw.snapshot_hash !== 'string' || !HASH.test(raw.snapshot_hash)) return bad('snapshot_hash');
  if (raw.data !== undefined && !isPlainObject(raw.data)) return bad('data');
  const aidos = typeof raw.aidos_run_id === 'string' && ID.test(raw.aidos_run_id) ? raw.aidos_run_id : null;
  return {
    ok: true,
    event: {
      v: 2, eventId: raw.event_id, event: raw.event, runId: raw.external_id, orgId: raw.org_id,
      aidosRunId: aidos, seq: raw.seq, snapshotHash: raw.snapshot_hash, data: raw.data ?? {},
    },
  };
}

export const isKnownRunEvent = (name: string): name is RunEventName =>
  (RUN_EVENT_NAMES as readonly string[]).includes(name);

/** What the receiver needs to know about a run to place an event. */
export interface RunState {
  status: RunStatus;
  lastEventSeq: number;
}

export interface Step { from: RunStatus; to: RunStatus }

export type EventPlan =
  /** older than, or the same as, the last event applied: recorded as seen, nothing else */
  | { kind: 'stale' }
  /** the result has to be fetched and judged before this event can be placed */
  | { kind: 'needs_result' }
  /** newer, but it changes no state: the sequence moves on, and `patch` (if any) is display data */
  | { kind: 'noted'; patch: Record<string, unknown> }
  /** the run moves: one audit entry per step, and `patch` is written with the last one */
  | { kind: 'moved'; steps: Step[]; patch: Record<string, unknown> };

const text = (v: unknown, max: number) => (typeof v === 'string' ? v : '').slice(0, max);

function move(from: RunStatus, path: RunStatus[], patch: Record<string, unknown> = {}): EventPlan {
  const steps: Step[] = [];
  let at = from;
  for (const to of path) {
    if (!canTransition(at, to)) return { kind: 'noted', patch: {} };          // refused, not coerced
    steps.push({ from: at, to });
    at = to;
  }
  return { kind: 'moved', steps, patch };
}

/**
 * What a known event does to a run in this state. `verdict` is the judged
 * result; it is needed only for result_ready on a run that is still in flight.
 *
 * A run is stored before it is sent, and the engine sends its first events while
 * that request is still being answered. A run still 'validating' that hears from
 * the engine was therefore accepted: it is queued, and the event is applied to it.
 */
export function planRunEvent(run: RunState, event: RunEvent & { event: RunEventName }, verdict?: ResultVerdict): EventPlan {
  if (event.seq <= run.lastEventSeq) return { kind: 'stale' };
  if (run.status !== 'validating') return place(run, event, verdict);
  const next = place({ ...run, status: 'queued' }, event, verdict);
  if (next.kind === 'needs_result' || next.kind === 'stale') return next;
  const accepted: Step = { from: 'validating', to: 'queued' };
  return { kind: 'moved', steps: [accepted, ...(next.kind === 'moved' ? next.steps : [])], patch: next.patch };
}

function place(run: RunState, event: RunEvent & { event: RunEventName }, verdict?: ResultVerdict): EventPlan {
  const inFlight = IN_FLIGHT.includes(run.status);
  const nothing: EventPlan = { kind: 'noted', patch: {} };

  switch (event.event) {
    case 'optimization.started':
      return run.status === 'queued' ? move(run.status, ['running']) : nothing;

    case 'optimization.progress': {
      const stage = text(event.data.stage, 40);
      return inFlight && ENGINE_STAGES.includes(stage) ? { kind: 'noted', patch: { engineStage: stage } } : nothing;
    }

    case 'optimization.validation_failed': {
      if (!inFlight) return nothing;
      const errors = (Array.isArray(event.data.errors) ? event.data.errors : []).slice(0, 25)
        .map(e => (isPlainObject(e) ? { code: text(e.code, 80), path: text(e.path, 200) } : null))
        .filter((e): e is { code: string; path: string } => e !== null);
      return move(run.status, ['failed'], { reason: 'snapshot_rejected', failure: { reason: text(event.data.reason, 80), errors } });
    }

    case 'optimization.failed': {
      // What the engine reports as failed is never applied, so a run that is waiting
      // for a decision, or approved and not applied, fails too.
      if (!inFlight && run.status !== 'awaiting_approval' && run.status !== 'approved') return nothing;
      const given = text(event.data.reason, 80);
      const reason = (FAILURE_REASONS as readonly string[]).includes(given) ? given : 'internal';
      return move(run.status, ['failed'], { reason, failure: { reason: given, errors: [] }, ...(inFlight ? {} : { pendingDecision: null }) });
    }

    case 'optimization.cancelled':
      // A cancel can cross a result on its way: the engine holds the run as cancelled either way.
      if (inFlight) return move(run.status, ['cancelled']);
      return run.status === 'awaiting_approval' ? move(run.status, ['cancelled'], { pendingDecision: null }) : nothing;

    case 'optimization.result_ready': {
      if (!inFlight) return nothing;                              // a late result for a run that already ended
      if (!verdict) return { kind: 'needs_result' };
      if (!verdict.accepted) {
        return move(run.status, ['failed'], { reason: 'result_rejected', failure: { reason: verdict.why, errors: [] } });
      }
      if (verdict.outcome === 'failed') {
        return move(run.status, ['failed'], { reason: verdict.reason, solverStatus: verdict.solverStatus });
      }
      // The caller adds the result itself, and expiresAt, to the patch.
      if (verdict.outcome === 'infeasible') {
        return move(run.status, ['infeasible'], { solverStatus: verdict.solverStatus, resultHash: verdict.resultHash });
      }
      return move(run.status, ['solved', 'awaiting_approval'], { solverStatus: verdict.solverStatus, resultHash: verdict.resultHash });
    }

    // The gate is this app's own Approval Center, and the decision is recorded here first:
    // these two confirm what is already known and create nothing.
    case 'optimization.approval_needed':
    case 'optimization.completed':
      return nothing;
  }
}
