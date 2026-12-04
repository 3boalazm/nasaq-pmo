'use client';

/**
 * Pieces every Decision Intelligence page shares. The rules they present are in
 * lib/optimization/view.ts; these only draw them.
 */
import React, { useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye } from 'lucide-react';
import type { Project, UserRole } from '@/lib/types';
import type { OptimizationRun, PortfolioSnapshot } from '@/lib/optimization/types';
import { LIST_LIMIT } from '@/lib/optimization/client';
import { amountText, errorSentence, readResult, SECTION_ROLES, VIEW_ONLY_REASON } from '@/lib/optimization/view';
import {
  Alert, DataTable, StatusChip, OPTIMIZATION_RUN_STATUS, SOLVER_STATUS, fmtDate, fmtNum, relDays, tx,
  type Column, type Lang,
} from '@/components/nq';

export const PAGE_ROLES = [...SECTION_ROLES] as UserRole[];

const CURRENCY_LABEL: Record<string, { ar: string; en: string }> = { SAR: { ar: 'ر.س', en: 'SAR' }, USD: { ar: 'دولار', en: 'USD' } };
export const currencyLabel = (currency: string | undefined, lang: Lang) => CURRENCY_LABEL[currency ?? '']?.[lang] ?? currency ?? '';

/** Formats an amount in minor units as money of the run's currency. */
export function moneyIn(currency: string | undefined, lang: Lang) {
  return (minor: number | null | undefined) =>
    minor === null || minor === undefined ? '—' : `${amountText(minor, lang)} ${currencyLabel(currency, lang)}`.trim();
}

export function Ref({ children }: { children: React.ReactNode }) {
  return <bdi dir="ltr" className="num text-ink-3">{children}</bdi>;
}

export interface ProjectLabel { name: string; ref: string; gone: boolean }

/** Today's name for a project id; a project that is deleted or unknown keeps the ref the snapshot holds. */
export function useProjectLabels(projects: Project[], snapshot: PortfolioSnapshot | null | undefined, lang: Lang) {
  return useCallback((id: string): ProjectLabel => {
    const p = projects.find(x => x.id === id);
    const frozen = snapshot?.candidates.find(c => c.project_id === id) ?? snapshot?.commitments.find(c => c.project_id === id);
    const ref = frozen?.ref || p?.ref || id;
    if (!p || p.isDeleted) return { name: lang === 'ar' ? `${ref} (لم يعد موجودًا)` : `${ref} (no longer exists)`, ref, gone: true };
    return { name: tx(p.name, lang) || ref, ref, gone: false };
  }, [projects, snapshot, lang]);
}

export function ApiAlert({ code, lang, className }: { code: string | null; lang: Lang; className?: string }) {
  if (!code) return null;
  return <Alert tone="bad" className={className}>{errorSentence(code)[lang]}</Alert>;
}

export function ViewOnlyNote({ lang }: { lang: Lang }) {
  return <Alert tone="info" className="mb-4" icon={<Eye className="size-4" />}>{VIEW_ONLY_REASON[lang]}</Alert>;
}

export function EngineNote({ lang }: { lang: Lang }) {
  return <Alert tone="warn" className="mb-4">{errorSentence('nasaq_not_configured')[lang]}</Alert>;
}

/** The list pages read only the newest runs: said wherever an older one could be missed. */
export function LimitNote({ count, lang }: { count: number; lang: Lang }) {
  if (count < LIST_LIMIT) return null;
  return (
    <Alert tone="info" className="mb-4">
      {lang === 'ar' ? `تُقرأ أحدث ${fmtNum(LIST_LIMIT, lang)} تشغيل فقط، وقد لا يظهر هنا تشغيل أقدم منها.`
        : `Only the newest ${LIST_LIMIT} runs are read here, so an older one may be missing.`}
    </Alert>
  );
}

export const runTitle = (run: OptimizationRun, lang: Lang) =>
  run.scenarioLabel || `${lang === 'ar' ? 'تشغيل' : 'Run'} ${fmtDate(run.createdAt, lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;

export const runHref = (id: string) => `/optimization/runs/${encodeURIComponent(id)}`;

/** A list of runs. Rows open the run; nothing is decided from a list. */
export function RunsTable({ rows, lang, empty, expiry }: { rows: OptimizationRun[]; lang: Lang; empty?: React.ReactNode; expiry?: boolean }) {
  const router = useRouter();
  const isAr = lang === 'ar';
  const columns: Column<OptimizationRun>[] = [
    {
      key: 'run', header: isAr ? 'التشغيل' : 'Run', sort: r => runTitle(r, lang),
      cell: r => (
        <Link href={runHref(r.id)} onClick={e => e.stopPropagation()} className="block min-w-[160px]">
          <span className="font-medium line-clamp-1">{runTitle(r, lang)}</span>
          <span className="block text-[11.5px] text-ink-3">{r.requestedByName || '—'}</span>
        </Link>
      ),
    },
    { key: 'status', header: isAr ? 'الحالة' : 'State', sort: r => r.status, cell: r => <StatusChip map={OPTIMIZATION_RUN_STATUS} value={r.status} lang={lang} size="xs" /> },
    { key: 'solver', header: isAr ? 'المحرك' : 'Solver', hideBelow: 'md', sort: r => r.solverStatus ?? '', cell: r => r.solverStatus ? <StatusChip map={SOLVER_STATUS} value={r.solverStatus} lang={lang} size="xs" dot={false} /> : '—' },
    {
      key: 'cap', header: isAr ? 'سقف الميزانية' : 'Budget cap', hideBelow: 'lg', sort: r => r.snapshot?.budget_cap_minor ?? 0,
      cell: r => <span className="num">{moneyIn(r.snapshot?.currency, lang)(r.snapshot?.budget_cap_minor)}</span>,
    },
    {
      key: 'selected', header: isAr ? 'المختارة' : 'Selected', hideBelow: 'lg',
      cell: r => { const x = readResult(r); return <span className="num">{x?.kind === 'solved' ? fmtNum(x.selected.length, lang) : '—'}</span>; },
    },
    { key: 'date', header: isAr ? 'التاريخ' : 'Date', hideBelow: 'sm', sort: r => fmtSort(r.createdAt), cell: r => <span className="num text-ink-2">{fmtDate(r.createdAt, lang)}</span> },
    ...(expiry ? [{
      key: 'expires', header: isAr ? 'تنتهي المهلة' : 'Expires',
      cell: (r: OptimizationRun) => r.expiresAt
        ? <span className="text-ink-2"><span className="num">{fmtDate(r.expiresAt, lang)}</span> · {relDays(r.expiresAt, lang)}</span>
        : <span className="text-ink-3">{isAr ? 'بلا مهلة' : 'No time limit'}</span>,
    } as Column<OptimizationRun>] : []),
  ];
  return <DataTable lang={lang} rows={rows} columns={columns} rowKey={r => r.id} onRowClick={r => router.push(runHref(r.id))} empty={empty} />;
}

const fmtSort = (v: unknown) => {
  const t = v as { toMillis?: () => number } | string | undefined | null;
  if (t && typeof (t as { toMillis?: unknown }).toMillis === 'function') return (t as { toMillis: () => number }).toMillis();
  return t ? new Date(t as string).getTime() : 0;
};
