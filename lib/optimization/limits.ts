/**
 * What the engine refuses outright, whatever the data says.
 *
 * These mirror the guards in the engine (AI-DOS: backend/optimization/schemas.py
 * and backend/optimization_runs.py). They are not service limits and nobody
 * chose them for the product: they are the point past which the engine answers
 * 422 or 413. A snapshot that would cross one is not built, so "ready" here
 * means the engine will accept it.
 *
 * Change one side and the other must change with it.
 */
export const MAX_CANDIDATES = 1000;
export const MAX_COMMITMENTS = 5000;
/** One weight of the objective. */
export const MAX_WEIGHT = 1_000_000;
/** A project id or a ref, in characters. */
export const MAX_TEXT_LENGTH = 200;
/** The canonical snapshot, in UTF-8 bytes. */
export const MAX_SNAPSHOT_BYTES = 2 * 1024 * 1024;
export const MAX_TIME_LIMIT_S = 300;
