/**
 * Moving a run — server only.
 *
 * Every change of state goes through here, inside the caller's transaction: the
 * run is updated and each step gets its audit entry in the same write. A step
 * the lifecycle table does not hold is not written; it throws, and the whole
 * transaction is dropped with it.
 */
import { FieldValue, Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import { canTransition } from './lifecycle';
import { toStored } from './stored';
import { RUN_AUDIT, type OptimizationRun, type RunStatus } from './types';

export interface Step {
  from: RunStatus;
  to: RunStatus;
  /** who and what, when a step differs from the rest of the move */
  actor?: string;
  action?: string;
}

export interface Move {
  /** none: the run's fields change and its state does not */
  steps: Step[];
  /** in the run's own terms; stored.ts turns it into fields */
  patch: Record<string, unknown>;
  /** a user id, or 'aidos' */
  actor: string;
  action: string;
  detail?: Record<string, unknown>;
}

export function writeMove(tx: Transaction, ref: DocumentReference, run: OptimizationRun, move: Move): RunStatus {
  const at = FieldValue.serverTimestamp();
  let status = run.status;
  for (const step of move.steps) {
    if (step.from !== status || !canTransition(step.from, step.to)) {
      throw new Error(`run ${run.id}: refused transition ${status} -> ${step.to}`);
    }
    status = step.to;
  }
  const patch = toStored({ ...move.patch, ...(move.steps.length ? { status } : {}), updatedAt: at });
  tx.update(ref, patch);

  const snapshotHash = (move.patch.snapshotHash as string | undefined) ?? run.snapshotHash ?? null;
  const resultHash = (move.patch.resultHash as string | undefined) ?? run.resultHash ?? null;
  // A move that changes no state is still recorded, as a step from the state to itself.
  const steps: Step[] = move.steps.length ? move.steps : [{ from: run.status, to: run.status }];
  steps.forEach((step) => {
    tx.create(ref.collection(RUN_AUDIT).doc(), {
      at, actor: step.actor ?? move.actor, action: step.action ?? move.action, from: step.from, to: step.to,
      snapshotHash, resultHash, ...(move.detail ? { detail: move.detail } : {}),
    });
  });
  return status;
}

/** When a run that is opening for a decision stops being open; null when no window is configured. */
export function expiryFor(windowDays: number | null, now: Date): Timestamp | null {
  return windowDays === null ? null : Timestamp.fromMillis(now.getTime() + windowDays * 86_400_000);
}
