import { describe, expect, it } from 'vitest';
import { fmtBudget, fmtMoney } from '@/components/nq/cn';

// Project.budget is stored in millions. The projects list used to hand it to
// fmtMoney as if it were riyals: 12.5 M SAR was shown as "12.5 SAR".
describe('a budget stored in millions, shown as money', () => {
  it.each([
    [12.5, '12.5M'],
    [181, '181M'],
    [0.3, '300K'],
    [2500.75, '2.5B'],
    [0, '0'],
  ])('%p -> %s', (budget, shown) => {
    expect(fmtBudget(budget, 'en')).toBe(shown);
  });

  it('is in Arabic too', () => {
    expect(fmtBudget(12.5, 'ar')).toBe('12.5 مليون');
    expect(fmtBudget(2500.75, 'ar')).toBe('2.5 مليار');
  });

  it('shows a dash for no budget', () => {
    expect(fmtBudget(undefined, 'en')).toBe('—');
    expect(fmtBudget(null, 'ar')).toBe('—');
    expect(fmtBudget(NaN, 'en')).toBe('—');
  });

  it('is not what the riyal formatter gives for the same number', () => {
    expect(fmtMoney(12.5, 'en')).toBe('12.5');
    expect(fmtBudget(12.5, 'en')).not.toBe(fmtMoney(12.5, 'en'));
  });
});
