import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { budgetToMajor } from '@/lib/optimization/money';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type Lang = 'ar' | 'en';
export type LT = { ar: string; en?: string } | string | undefined | null;

/** Picks the right side of a bilingual value, falling back to the other side */
export function tx(v: LT, lang: Lang): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return (lang === 'en' ? v.en || v.ar : v.ar || v.en) ?? '';
}

export function toDate(v: unknown): Date | null {
  if (!v) return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v === 'object' && v && 'toDate' in v) return (v as { toDate: () => Date }).toDate();
  if (typeof v === 'object' && v && 'seconds' in v) return new Date((v as { seconds: number }).seconds * 1000);
  if (typeof v === 'string' || typeof v === 'number') {
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function fmtDate(v: unknown, lang: Lang, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const d = toDate(v);
  if (!d) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', opts);
}

export function fmtNum(n: number | undefined | null, lang: Lang, opts?: Intl.NumberFormatOptions) {
  if (n == null || Number.isNaN(n)) return '—';
  return n.toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', opts);
}

/** 1 250 000 → "1.3M" / "١٫٣ مليون" */
export function fmtMoney(n: number | undefined | null, lang: Lang) {
  if (n == null || Number.isNaN(n)) return '—';
  const abs = Math.abs(n);
  const unit = abs >= 1e9 ? [1e9, 'B', 'مليار'] : abs >= 1e6 ? [1e6, 'M', 'مليون'] : abs >= 1e3 ? [1e3, 'K', 'ألف'] : [1, '', ''];
  const v = (n / (unit[0] as number)).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', { maximumFractionDigits: 1 });
  return lang === 'ar' ? `${v} ${unit[2]}`.trim() : `${v}${unit[1]}`;
}

/**
 * A project's budget or cost, or a sum of them, as money. The field is stored in
 * millions (lib/optimization/money.ts), so it is converted before it is
 * formatted: 4.35 → "4.4M" / "4.4 مليون", not "4.4".
 */
export function fmtBudget(budget: number | undefined | null, lang: Lang) {
  return fmtMoney(budgetToMajor(budget), lang);
}

export function daysUntil(v: unknown): number | null {
  const d = toDate(v);
  if (!d) return null;
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(d); b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function relDays(v: unknown, lang: Lang): string {
  const n = daysUntil(v);
  if (n == null) return '—';
  if (lang === 'ar') {
    if (n === 0) return 'اليوم';
    if (n === 1) return 'غدًا';
    if (n === -1) return 'أمس';
    return n > 0 ? `بعد ${fmtNum(n, lang)} يوم` : `متأخر ${fmtNum(-n, lang)} يوم`;
  }
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? `In ${n} days` : `${-n} days late`;
}
