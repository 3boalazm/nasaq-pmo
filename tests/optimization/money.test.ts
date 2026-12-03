import { describe, expect, it } from 'vitest';
import table from '../fixtures/optimization/money-conversion.json';
import {
  MINOR_PER_BUDGET_UNIT, SCORE_SCALE, budgetToMajor, budgetToMinor, scoreToScaled,
} from '@/lib/optimization/money';

describe('budget (millions) to minor units', () => {
  it.each(table.cases)('$budget M -> $minor', ({ budget, minor }) => {
    expect(budgetToMinor(budget)).toEqual({ ok: true, minor });
  });

  it('rounds, because truncating is off by one halala', () => {
    expect(Math.trunc(4.35 * MINOR_PER_BUDGET_UNIT)).toBe(434999999);
    expect(budgetToMinor(4.35)).toEqual({ ok: true, minor: 435000000 });
  });

  it('adds 0.1 and 0.2 to exactly 0.3 M', () => {
    expect(budgetToMinor(0.1 + 0.2)).toEqual({ ok: true, minor: 30000000 });
  });

  it.each([undefined, null, '', '4.35', NaN, Infinity, -Infinity, -0.01, {}, []])(
    'has no value for %p', (bad) => {
      expect(budgetToMinor(bad)).toEqual({ ok: false, reason: 'missing' });
    });

  it('refuses an amount that is not a safe integer in minor units', () => {
    expect(budgetToMinor(Number.MAX_SAFE_INTEGER / MINOR_PER_BUDGET_UNIT + 1)).toEqual({ ok: false, reason: 'overflow' });
    expect(budgetToMinor(1e12)).toEqual({ ok: false, reason: 'overflow' });
  });

  it('gives whole-currency amounts for display from the same conversion', () => {
    expect(budgetToMajor(4.35)).toBe(4350000);
    expect(budgetToMajor(0.1 + 0.2)).toBe(300000);
    expect(budgetToMajor(181)).toBe(181000000);
    expect(budgetToMajor(undefined)).toBeNull();
  });
});

describe('score (0-100) to the snapshot scale', () => {
  it('uses a scale of 100', () => expect(SCORE_SCALE).toBe(100));

  it.each([[0, 0], [100, 10000], [88, 8800], [55.25, 5525], [80.5, 8050], [33.34, 3334], [0.004, 0]])(
    '%p -> %p', (score, scaled) => {
      expect(scoreToScaled(score)).toEqual({ ok: true, scaled });
    });

  it.each([-0.01, 100.01, 101, -5])('%p is out of range', (score) => {
    expect(scoreToScaled(score)).toEqual({ ok: false, reason: 'out_of_range' });
  });

  it.each([undefined, null, '88', NaN, Infinity])('%p is missing, never zero', (score) => {
    expect(scoreToScaled(score)).toEqual({ ok: false, reason: 'missing' });
  });
});
