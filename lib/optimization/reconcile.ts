/**
 * Bringing a run up to what the engine holds — server only.
 *
 * Events can be lost: the engine has no background task, and gives up on an
 * event it could not deliver. So the engine's own record of a run, fetched when
 * the run is viewed or acted on, moves it the way the events would have. The
 * same rules apply: only forward, only along the lifecycle table, a result only
 * after it is judged (result.ts), and an older record than what has already been
 * applied changes nothing.
 *
 * The one thing a record never does is decide. An approval or a rejection is
 * adopted only when it is the one a person recorded here and is still waiting to
 * hear about (pendingDecision).
 */
import { Timestamp, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import type { EngineRecord } from './engine';
import { RECONCILABLE } from './lifecycle';
import { judgeResult } from './result';
import { millisOf, readRun } from './stored';
import { expiryFor, writeMove, type Move, type Step } from './transitions';
import type { OptimizationRun, PendingDecision, RunDecision, RunFailureReason, RunStatus } from './types';

/**
 * How long a decision that was sent and not answered is left alone. Longer than
 * the longest the call to the engine is allowed to take (engine.ts).
 */
export const DECISION_SETTLE_MS = 120_000;

const FAILURE_REASONS: readonly RunFailureReason[] =
  ['solver_unavailable', 'verification_failed', 'model_invalid', 'solver_unknown', 'snapshot_rejected', 'internal'];

export interface ReconcileOptions {
  approvalWindowDays: number | null;
  now: Date;
}

/** Whether the engine's record carries the very decision that is waiting. */
export function confirms(record: EngineRecord, pending: PendingDecision): boolean {
  const d = record.decision;
  return d !== null && d.outcome === pending.outcome && d.resultHash === pending.resultHash && d.approverUid === pending.by;
}

const decisionOf = ({ resultHash: _hash, ...decision }: PendingDecision): RunDecision => decision;

/** What records a waiting decision once the engine is known to hold it: the step it is, and what is written with it. */
export function adopted(pending: PendingDecision): { step: Step; patch: Record<string, unknown> } {
  return {
    step: { from: 'awaiting_approval', to: pending.outcome, actor: pending.by, action: `decision.${pending.outcome}` },
    patch: { decision: decisionOf(pending), pendingDecision: null },
  };
}

/** What the engine's record does to this run, or null when it changes nothing. */
export function planRecord(run: OptimizationRun, record: EngineRecord, options: ReconcileOptions): Move | null {
  if (!RECONCILABLE.includes(run.status)) return null;
  if (record.eventSeq < run.lastEventSeq) return null;               // older than what has been applied

  const steps: Step[] = [];
  const patch: Record<string, unknown> = {};
  let status: RunStatus = run.status;
  const go = (to: RunStatus, by?: { actor: string; action: string }) => { steps.push({ from: status, to, ...by }); status = to; };
  const done = (action = `reconcile.${record.status}`, detail?: Record<string, unknown>): Move | null => {
    if (!steps.length && !Object.keys(patch).length) return null;
    patch.lastEventSeq = record.eventSeq;
    if (!run.aidosRunId && record.aidosRunId) patch.aidosRunId = record.aidosRunId;
    return { steps, patch, actor: 'aidos', action, ...(detail ? { detail } : {}) };
  };

  // The engine holds the run: it was accepted, whatever became of the answer that said so.
  if (status === 'validating') go('queued');

  const pending = status === 'awaiting_approval' ? run.pendingDecision ?? null : null;
  if (pending && confirms(record, pending)) {
    const decided = adopted(pending);
    steps.push(decided.step);
    status = pending.outcome;
    Object.assign(patch, decided.patch);
  }

  if (record.status === 'failed') {
    if (status === 'rejected') return done();
    const given = record.reason ?? '';
    const reason = (FAILURE_REASONS as readonly string[]).includes(given) ? given : 'internal';
    go('failed');
    Object.assign(patch, { reason, failure: { reason: given.slice(0, 80), errors: [] }, pendingDecision: null });
    return done();
  }

  if (record.status === 'cancelled') {
    if (status === 'queued' || status === 'running' || status === 'awaiting_approval') {
      go('cancelled');
      patch.pendingDecision = null;
    }
    return done();
  }

  if (status === 'queued' || status === 'running') {
    if (record.status === 'received') return done();
    if (record.status === 'running') { if (status === 'queued') go('running'); return done(); }

    // Every other status stands on a result: it is judged here exactly as one announced by an event.
    const verdict = judgeResult(
      { id: run.id, orgId: run.orgId, snapshotHash: run.snapshotHash, snapshot: run.snapshot },
      record.result, { resultHash: record.resultHash ?? undefined, solverStatus: record.solverStatus ?? undefined });
    if (!verdict.accepted) {
      go('failed');
      Object.assign(patch, { reason: 'result_rejected', failure: { reason: verdict.why, errors: [] } });
    } else if (verdict.outcome === 'failed') {
      go('failed');
      Object.assign(patch, { reason: verdict.reason, solverStatus: verdict.solverStatus });
    } else if (verdict.outcome === 'infeasible') {
      go('infeasible');
      Object.assign(patch, { solverStatus: verdict.solverStatus, resultHash: verdict.resultHash, result: record.result });
    } else {
      go('solved');
      go('awaiting_approval');
      Object.assign(patch, {
        solverStatus: verdict.solverStatus, resultHash: verdict.resultHash, result: record.result,
        expiresAt: expiryFor(options.approvalWindowDays, options.now),
      });
    }
    return done();
  }

  // A decision is still waiting and this record does not carry it.
  if (pending && !patch.decision) {
    if (record.decision) {
      patch.pendingDecision = null;
      return done('decision.conflict', { engineOutcome: record.decision.outcome.slice(0, 20) });
    }
    const since = millisOf(pending.at);
    if (since !== null && options.now.getTime() - since > DECISION_SETTLE_MS) {
      patch.pendingDecision = null;
      return done('decision.reverted', { outcome: pending.outcome, by: pending.by });
    }
  }
  return done();
}

/** Applies the record to the run as it is now, in one transaction; returns the run afterwards. */
export async function applyRecord(db: Firestore, ref: DocumentReference, record: EngineRecord,
                                  options: ReconcileOptions): Promise<OptimizationRun | null> {
  await db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) return;
    const run = readRun(doc.data() as Record<string, unknown>);
    const move = planRecord(run, record, options);
    if (move) writeMove(tx, ref, run, move);
  });
  const after = await ref.get();
  return after.exists ? readRun(after.data() as Record<string, unknown>) : null;
}

/** A time written by this app, for a decision that is about to be sent. */
export const stampOf = (now: Date) => Timestamp.fromMillis(now.getTime());
