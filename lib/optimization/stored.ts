/**
 * A run as it is kept in Firestore, and as it is shown — server only.
 *
 * The snapshot, the result and the director's inputs are kept as JSON text.
 * Firestore refuses an array directly inside an array, and the snapshot's
 * exclusion groups are exactly that; and text comes back as the bytes that
 * were hashed.
 */
import type { OptimizationRun, PortfolioSnapshot } from './types';

const TEXT_FIELDS = { snapshot: 'snapshotJson', result: 'resultJson', inputs: 'inputsJson' } as const;
type TextField = keyof typeof TEXT_FIELDS;

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parse(text: unknown): Record<string, unknown> | null {
  if (typeof text !== 'string') return null;
  try {
    const v: unknown = JSON.parse(text);
    return isPlainObject(v) ? v : null;
  } catch {
    return null;
  }
}

/** A patch in the run's own terms, as the fields to write. */
export function toStored(patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;                       // Firestore refuses undefined
    if (Object.prototype.hasOwnProperty.call(TEXT_FIELDS, key)) {
      out[TEXT_FIELDS[key as TextField]] = value === null ? null : JSON.stringify(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** The document, read back. Text that does not parse reads as nothing: no result is ever half of one. */
export function readRun(data: Record<string, unknown>): OptimizationRun {
  const { snapshotJson, resultJson, inputsJson, ...rest } = data;
  return {
    ...rest,
    snapshot: parse(snapshotJson) as PortfolioSnapshot | null,
    result: parse(resultJson),
    inputs: parse(inputsJson),
    blockers: Array.isArray(rest.blockers) ? rest.blockers : [],
    inputErrors: Array.isArray(rest.inputErrors) ? rest.inputErrors : [],
    lastEventSeq: typeof rest.lastEventSeq === 'number' ? rest.lastEventSeq : 0,
  } as unknown as OptimizationRun;
}

/** Milliseconds of a stored time — a Firestore Timestamp, a Date, or nothing. */
export function millisOf(stamp: unknown): number | null {
  if (stamp instanceof Date) return stamp.getTime();
  const t = stamp as { toMillis?: () => number } | null | undefined;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : null;
}

/** For the browser: times as ISO text, everything else as it is. A time still to be written by the server is null. */
export function toClient(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  const ms = millisOf(value);
  if (ms !== null) return new Date(ms).toISOString();
  if (Array.isArray(value)) return value.map(toClient);
  if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return null;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, toClient(v)]));
}
