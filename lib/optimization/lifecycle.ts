/**
 * The run lifecycle: which state may follow which.
 *
 *   draft ─► validating ─► queued ─► running ─► solved ─► awaiting_approval ─► approved ─► applied
 *     ▲          │            │         │                        │                 │
 *     └ blocked ─┘            │         ├─► infeasible           ├─► rejected      └─► expired
 *                             │         ├─► failed               └─► expired
 *                             └─────────┴─► cancelled
 *
 * Not drawn: a run that was sent and not accepted fails or is cancelled from
 * 'validating'; and what the engine reports as failed or cancelled is never
 * applied, so a run waiting for a decision, or approved, can still end that way.
 *
 * A transition that is not in this table is refused, never coerced. Events are
 * delivered at least once and in any order, so a queued run may be told its
 * result (or its failure) before it is told it started: those moves are in the
 * table too. Nothing moves a run backward, and nothing leaves a terminal state.
 */
import { RUN_STATUSES, type RunStatus } from './types';

export const RUN_TRANSITIONS: Record<RunStatus, readonly RunStatus[]> = {
  draft: ['validating'],
  validating: ['blocked', 'queued', 'failed', 'cancelled'],
  blocked: ['draft'],
  queued: ['running', 'solved', 'infeasible', 'failed', 'cancelled'],
  running: ['solved', 'infeasible', 'failed', 'cancelled'],
  solved: ['awaiting_approval'],
  awaiting_approval: ['approved', 'rejected', 'expired', 'failed', 'cancelled'],
  approved: ['applied', 'expired', 'failed'],
  applied: [],
  infeasible: [],
  failed: [],
  cancelled: [],
  rejected: [],
  expired: [],
};

export function isRunStatus(value: unknown): value is RunStatus {
  return typeof value === 'string' && (RUN_STATUSES as readonly string[]).includes(value);
}

export function canTransition(from: unknown, to: unknown): boolean {
  return isRunStatus(from) && isRunStatus(to) && RUN_TRANSITIONS[from].includes(to);
}

/** The states in which the engine is still expected to say something. */
export const IN_FLIGHT: readonly RunStatus[] = ['queued', 'running'];

/**
 * The states in which this app still asks the engine what it holds: sent and not
 * yet accepted, running, waiting for a decision it must hear about, or approved
 * and not yet applied.
 */
export const RECONCILABLE: readonly RunStatus[] = ['validating', 'queued', 'running', 'awaiting_approval', 'approved'];
