/**
 * Receives one engine event about an optimization run — server only.
 *
 * Called after the signature has been verified (api/nasaq/events). In order:
 *   1. the envelope is read strictly                         → 400 if it is not one
 *   2. the run is loaded                                     → 404 if there is none
 *   3. the organization and the snapshot must be the run's   → 409, audited, nothing changed
 *   4. an event this version does not know                   → 200 { ignored: true }
 *   5. for a result: it is fetched from the engine and judged (result.ts);
 *      the engine not answering                              → 503, so the event is sent again
 *      for a failure reported while a decision waits, the engine's record is
 *      fetched too: a decision it holds is recorded before the run fails
 *      (unreadable                                           → 503)
 *   6. in one transaction: the event is recorded as seen; if it was seen
 *      before, or is not newer than the last one applied, nothing else
 *      happens; otherwise the run takes the step the lifecycle allows, with
 *      one audit entry per step.
 *
 * 2xx tells the engine not to send the event again. So does 4xx: retrying
 * cannot help. Only 503 asks for a retry.
 *
 * Nothing here writes outside optimizationRuns/{runId} and its events and
 * audit subcollections. In particular it never creates a document in the
 * organization's `decisions`, which client roles can read.
 */
import { FieldValue, type DocumentReference, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { parseEngineRecord, type EngineRecord } from './engine';
import { IN_FLIGHT } from './lifecycle';
import { isKnownRunEvent, parseRunEvent, planRunEvent, type RunEvent, type RunEventName } from './events';
import { adopted, confirms } from './reconcile';
import { judgeResult, type ResultVerdict } from './result';
import { readRun, toStored } from './stored';
import { expiryFor, writeMove } from './transitions';
import { OPTIMIZATION_RUNS, RUN_AUDIT, RUN_EVENTS, type OptimizationRun } from './types';

export interface ReceiverDeps {
  /** GET the run from the engine. Resolves with the HTTP status and the parsed body; rejects when it cannot be reached. */
  fetchRun(runId: string, orgId: string): Promise<{ status: number; body: unknown }>;
  /** How long an approval stays open, in days; null for no time limit. */
  approvalWindowDays: number | null;
  now?: () => Date;
}

export interface ReceiverResponse { status: number; body: Record<string, unknown> }

const reply = (status: number, body: Record<string, unknown>): ReceiverResponse => ({ status, body });
const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The approval window from configuration: a positive whole number of days, or none. */
export function approvalWindowDays(env: Record<string, string | undefined> = process.env): number | null {
  const raw = (env.OPTIMIZATION_APPROVAL_WINDOW_DAYS || '').trim();
  if (!/^[0-9]{1,4}$/.test(raw)) return null;
  const days = Number(raw);
  return days >= 1 ? days : null;
}

type Fetched = { verdict: ResultVerdict; result: Record<string, unknown> | null } | 'unavailable';

async function fetchAndJudge(run: OptimizationRun, event: RunEvent, deps: ReceiverDeps): Promise<Fetched> {
  let got: { status: number; body: unknown };
  try {
    got = await deps.fetchRun(run.id, run.orgId);
  } catch {
    return 'unavailable';
  }
  if (got.status >= 500 || got.status === 408 || got.status === 429) return 'unavailable';
  const rejected = (why: string): Fetched => ({ verdict: { accepted: false, why }, result: null });
  if (got.status !== 200 || !isPlainObject(got.body)) return rejected(`engine_answered_${got.status}`);
  const body = got.body;
  if (body.run_id !== run.id || body.org_id !== run.orgId) return rejected('engine_run_identity');
  if (!isPlainObject(body.result)) return rejected('engine_has_no_result');
  // The event and the engine's own record of the run must both agree with the result.
  if (body.result_hash !== event.data.result_hash) return rejected('result_hash_announced');
  const verdict = judgeResult(
    { id: run.id, orgId: run.orgId, snapshotHash: run.snapshotHash, snapshot: run.snapshot },
    body.result, { resultHash: event.data.result_hash, solverStatus: event.data.solver_status });
  return { verdict, result: body.result as Record<string, unknown> };
}

/** The engine's own record of the run, or null when it cannot be read just now. */
async function fetchRecord(run: OptimizationRun, deps: ReceiverDeps): Promise<EngineRecord | null> {
  try {
    const got = await deps.fetchRun(run.id, run.orgId);
    return got.status === 200 ? parseEngineRecord(got.body, run) : null;
  } catch {
    return null;
  }
}

/** An event that moves nothing: the sequence, and any display data, with no audit step. */
function writeNote(tx: Transaction, ref: DocumentReference, patch: Record<string, unknown>) {
  tx.update(ref, toStored({ ...patch, updatedAt: FieldValue.serverTimestamp() }));
}

export async function receiveRunEvent(db: Firestore, raw: unknown, deps: ReceiverDeps): Promise<ReceiverResponse> {
  const parsed = parseRunEvent(raw);
  if (!parsed.ok) return reply(400, { error: 'bad_event', field: parsed.error });
  const event = parsed.event;
  const now = deps.now ?? (() => new Date());

  const runRef = db.collection(OPTIMIZATION_RUNS).doc(event.runId);
  const markerRef = runRef.collection(RUN_EVENTS).doc(event.eventId);
  const first = await runRef.get();
  if (!first.exists) return reply(404, { error: 'unknown_run' });
  const seen = readRun(first.data() as Record<string, unknown>);

  const mismatch = seen.orgId !== event.orgId ? 'org_mismatch' : seen.snapshotHash !== event.snapshotHash ? 'snapshot_mismatch' : null;
  if (mismatch) {
    await runRef.collection(RUN_AUDIT).doc().set({
      at: FieldValue.serverTimestamp(), actor: 'aidos', action: `event.${mismatch}`,
      from: seen.status, to: seen.status, snapshotHash: seen.snapshotHash ?? null, resultHash: seen.resultHash ?? null,
      detail: { eventId: event.eventId, event: event.event.slice(0, 80), seq: event.seq },
    });
    return reply(409, { error: mismatch });
  }

  if (!isKnownRunEvent(event.event)) return reply(200, { ok: true, ignored: true });
  const known = event as RunEvent & { event: RunEventName };

  // The result is fetched before the transaction, and only when it could matter.
  let fetched: Fetched | null = null;
  if (known.event === 'optimization.result_ready' && (seen.status === 'validating' || IN_FLIGHT.includes(seen.status))
      && known.seq > seen.lastEventSeq && !(await markerRef.get()).exists) {
    fetched = await fetchAndJudge({ ...seen, id: event.runId }, known, deps);
    if (fetched === 'unavailable') return reply(503, { error: 'engine_unavailable' });
  }

  // A failure reported while a decision waits: the engine may have recorded that decision first.
  let record: EngineRecord | null = null;
  if (known.event === 'optimization.failed' && seen.status === 'awaiting_approval' && seen.pendingDecision
      && known.seq > seen.lastEventSeq && !(await markerRef.get()).exists) {
    record = await fetchRecord({ ...seen, id: event.runId }, deps);
    if (!record) return reply(503, { error: 'engine_unavailable' });
  }

  return db.runTransaction(async (tx) => {
    const [runDoc, marker] = await Promise.all([tx.get(runRef), tx.get(markerRef)]);
    if (!runDoc.exists) return reply(404, { error: 'unknown_run' });
    if (marker.exists) return reply(200, { ok: true, duplicate: true });
    const run = readRun(runDoc.data() as Record<string, unknown>);
    if (run.orgId !== event.orgId || run.snapshotHash !== event.snapshotHash) return reply(409, { error: 'run_changed' });

    let plan = planRunEvent({ status: run.status, lastEventSeq: run.lastEventSeq }, known, fetched ? fetched.verdict : undefined);
    // The run was not in flight a moment ago and is now: let the engine send the event again.
    if (plan.kind === 'needs_result') return reply(503, { error: 'retry' });

    // A failure must not erase who decided: a waiting decision the engine holds is recorded, then the run fails.
    const waiting = known.event === 'optimization.failed' && plan.kind === 'moved' && run.status === 'awaiting_approval'
      ? run.pendingDecision ?? null : null;
    if (waiting && !record) return reply(503, { error: 'retry' });     // it began waiting a moment ago
    if (waiting && record && confirms(record, waiting)) {
      const decided = adopted(waiting);
      const rest = planRunEvent({ status: waiting.outcome, lastEventSeq: run.lastEventSeq }, known);
      plan = {
        kind: 'moved',
        steps: [decided.step, ...(rest.kind === 'moved' ? rest.steps : [])],
        patch: { ...(rest.kind === 'moved' ? rest.patch : {}), ...decided.patch },
      };
    }

    tx.create(markerRef, { event: known.event, seq: known.seq, receivedAt: FieldValue.serverTimestamp(), applied: plan.kind });
    if (plan.kind === 'stale') return reply(200, { ok: true, stale: true });

    const patch: Record<string, unknown> = { ...plan.patch, lastEventSeq: known.seq };
    if (!run.aidosRunId && known.aidosRunId) patch.aidosRunId = known.aidosRunId;
    if (plan.kind === 'noted') {
      writeNote(tx, runRef, patch);
      return reply(200, { ok: true, status: run.status, applied: false });
    }

    const last = plan.steps[plan.steps.length - 1].to;
    if (fetched && fetched.verdict.accepted && fetched.verdict.outcome !== 'failed') patch.result = fetched.result;
    if (last === 'awaiting_approval') patch.expiresAt = expiryFor(deps.approvalWindowDays, now());
    const status = writeMove(tx, runRef, run, {
      steps: plan.steps, patch, actor: 'aidos', action: known.event,
      detail: { eventId: known.eventId, seq: known.seq, ...(typeof patch.reason === 'string' ? { reason: patch.reason } : {}) },
    });
    return reply(200, { ok: true, status, applied: true });
  });
}
