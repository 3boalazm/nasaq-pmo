/**
 * The unit of Project.budget, in one place.
 *
 * `Project.budget` and `Project.actualCost` are decimals in MILLIONS of the
 * currency's major unit: the form says "Budget (M SAR)" and the project page
 * prints "M SAR". Nothing on the field says so, and screens that passed it to a
 * formatter expecting riyals showed 4.35 M SAR as "4.4". Every conversion —
 * to halalas for the optimization snapshot, to riyals for display — goes
 * through this file.
 *
 * The snapshot holds integers only. A budget is converted by rounding, never
 * by truncating: 4.35 * 1e8 is 434999999.99999994 in floating point.
 */

/** Currencies a snapshot may be in, with the number of decimals of their minor unit. */
export const CURRENCY_DECIMALS: Record<string, number> = { SAR: 2, USD: 2 };

/** One unit of Project.budget is this many of the major unit (riyals). */
export const MAJOR_PER_BUDGET_UNIT = 1_000_000;
/** Minor units (halalas) in one major unit, for the currencies above. */
export const MINOR_PER_MAJOR = 100;
/** One unit of Project.budget in minor units: 1 M SAR = 100 000 000 halalas. */
export const MINOR_PER_BUDGET_UNIT = MAJOR_PER_BUDGET_UNIT * MINOR_PER_MAJOR;

/** Scores are 0-100 with decimals; the snapshot stores them times this. */
export const SCORE_SCALE = 100;
export const SCORE_MAX = 100;

export type BudgetMinor = { ok: true; minor: number } | { ok: false; reason: 'missing' | 'overflow' };
export type ScoreScaled = { ok: true; scaled: number } | { ok: false; reason: 'missing' | 'out_of_range' };

/**
 * Project.budget -> minor units. `missing` for anything that is not a finite,
 * non-negative number — there is no default. `overflow` when the amount is not
 * a JSON-safe integer.
 */
export function budgetToMinor(budget: unknown): BudgetMinor {
  if (typeof budget !== 'number' || !Number.isFinite(budget) || budget < 0) return { ok: false, reason: 'missing' };
  const minor = Math.round(budget * MINOR_PER_BUDGET_UNIT);
  if (!Number.isSafeInteger(minor)) return { ok: false, reason: 'overflow' };
  return { ok: true, minor: minor === 0 ? 0 : minor };
}

/** Project.budget -> the major unit (riyals), for display. null when there is no budget. */
export function budgetToMajor(budget: unknown): number | null {
  const r = budgetToMinor(budget);
  return r.ok ? r.minor / MINOR_PER_MAJOR : null;
}

/** A 0-100 score -> an integer on the snapshot scale. A missing score is missing, not zero. */
export function scoreToScaled(score: unknown): ScoreScaled {
  if (typeof score !== 'number' || !Number.isFinite(score)) return { ok: false, reason: 'missing' };
  if (score < 0 || score > SCORE_MAX) return { ok: false, reason: 'out_of_range' };
  return { ok: true, scaled: Math.round(score * SCORE_SCALE) };
}
