/**
 * The run lifecycle: which state may follow which.
 *
 *   draft ─► validating ─► queued ─► running ─► solved ─► awaiting_approval ─► approved ─► applied
 *     ▲          │            │         │                        │                 │
 *     └ blocked ─┘            │         ├─► infeasible           ├─► rejected      └─► expired
 *                             │         ├─► failed               └─► expired
 *                             └─────────┴─► cancelled
 *
 * A transition that is not in this table is refused, never coerced. Events are
 * delivered at least once and in any order, so a queued run may be told its
 * result (or its failure) before it is told it started: those moves are in the
 * table too. Nothing moves a run backward, and nothing leaves a terminal state.
 */
import { RUN_STATUSES, type RunStatus } from './types';

export const RUN_TRANSITIONS: Record<RunStatus, readonly RunStatus[]> = {
  draft: ['validating'],
  validating: ['blocked', 'queued'],
  blocked: ['draft'],
  queued: ['running', 'solved', 'infeasible', 'failed', 'cancelled'],
  running: ['solved', 'infeasible', 'failed', 'cancelled'],
  solved: ['awaiting_approval'],
  awaiting_approval: ['approved', 'rejected', 'expired'],
  approved: ['applied', 'expired'],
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
