'use client';

import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ArrowDown, ArrowUp, Inbox, AlertTriangle, RotateCw, Check, Download } from 'lucide-react';
import { cn, type Lang } from './cn';
import { motion, AnimatePresence, EASE, useReducedMotion } from './motion';
import { Button } from './primitives';

/* ═══ DataTable — sortable, row click, optional checkboxes (refs 7, 8, 17, 18) ═══ */

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  sort?: (row: T) => string | number;
  className?: string;
  width?: string;
  hideBelow?: 'sm' | 'md' | 'lg';
}

export function DataTable<T>({
  rows, columns, rowKey, onRowClick, selectable, empty, className, initialSort, lang, exportName, dense,
}: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; onRowClick?: (r: T) => void;
  selectable?: boolean; empty?: React.ReactNode; className?: string;
  initialSort?: { key: string; dir: 'asc' | 'desc' }; lang: Lang; exportName?: string; dense?: boolean;
}) {
  const reduce = useReducedMotion();
  const [sort, setSort] = useState(initialSort ?? null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find(c => c.key === sort.key);
    if (!col?.sort) return rows;
    const get = col.sort;
    return [...rows].sort((a, b) => {
      const va = get(a), vb = get(b);
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), lang);
      return sort.dir === 'asc' ? r : -r;
    });
  }, [rows, sort, columns, lang]);

  const hide = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell' };
  const allOn = selectable && rows.length > 0 && picked.size === rows.length;

  const exportCsv = () => {
    const cols = columns.filter(c => c.sort);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [cols.map(c => esc(typeof c.header === 'string' ? c.header : c.key)).join(',')]
      .concat(sorted.map(r => cols.map(c => esc(c.sort!(r))).join(',')));
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${exportName}.csv`; a.click();
    URL.revokeObjectURL(a.href);
  };

  if (rows.length === 0) return <>{empty ?? <EmptyState lang={lang} />}</>;

  return (
    <div className={cn('w-full', className)}>
      {exportName && (
        <div className="flex justify-end mb-2">
          <Button variant="dark" size="sm" icon={<Download className="size-3.5" />} onClick={exportCsv}>{lang === 'ar' ? 'تصدير CSV' : 'Export CSV'}</Button>
        </div>
      )}
      <div className="overflow-x-auto -mx-1 px-1">
        <table className="w-full text-[13px] border-separate border-spacing-0">
          <thead>
            <tr>
              {selectable && (
                <th className="w-10 bg-surface-2 first:rounded-s-xl py-2.5 ps-3">
                  <Check3 on={!!allOn} onClick={() => setPicked(allOn ? new Set() : new Set(rows.map(rowKey)))} />
                </th>
              )}
              {columns.map((c, i) => {
                const on = sort?.key === c.key;
                return (
                  <th key={c.key} style={{ width: c.width }}
                    className={cn('bg-surface-2 py-2.5 px-3 text-start font-normal text-[12px] text-ink-3 whitespace-nowrap',
                      !selectable && i === 0 && 'rounded-s-xl', i === columns.length - 1 && 'rounded-e-xl', c.hideBelow && hide[c.hideBelow], c.className)}>
                    {c.sort ? (
                      <button type="button" className={cn('inline-flex items-center gap-1 hover:text-ink transition-colors', on && 'text-ink')}
                        onClick={() => setSort(s => s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'asc' })}>
                        {c.header}
                        {on ? (sort!.dir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-50" />}
                      </button>
                    ) : c.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {sorted.map((r, ri) => {
                const k = rowKey(r);
                const on = picked.has(k);
                return (
                  <motion.tr key={k} layout={!reduce}
                    initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    transition={{ duration: 0.3, ease: EASE, delay: Math.min(ri, 12) * 0.02 }}
                    onClick={onRowClick ? () => onRowClick(r) : undefined}
                    className={cn('group', onRowClick && 'cursor-pointer', on && 'bg-brand-soft/50')}>
                    {selectable && (
                      <td className="border-b border-line py-3 ps-3" onClick={e => e.stopPropagation()}>
                        <Check3 on={on} onClick={() => setPicked(p => { const n = new Set(p); n.has(k) ? n.delete(k) : n.add(k); return n; })} />
                      </td>
                    )}
                    {columns.map(c => (
                      <td key={c.key} className={cn('border-b border-line px-3 transition-colors group-hover:bg-surface-2/70', dense ? 'py-2' : 'py-3', c.hideBelow && hide[c.hideBelow], c.className)}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Check3({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn('grid place-items-center size-[18px] rounded-md border transition-colors', on ? 'bg-night border-night text-white' : 'border-line-strong bg-surface hover:border-ink-3')}>
      {on && <Check className="size-3" />}
    </button>
  );
}

/** Stage indicator 1-2-3-4-5 per row (ref 17) */
export function StepDots({ total, current, labels }: { total: number; current: number; labels?: string[] }) {
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} title={labels?.[i]}
          className={cn('grid place-items-center size-5 rounded-md text-[10px] num transition-colors',
            i < current ? 'bg-brand text-white' : i === current ? 'bg-accent text-accent-ink font-semibold' : 'bg-surface-3 text-ink-3')}>
          {i + 1}
        </span>
      ))}
    </div>
  );
}

/* ═══ Empty / error / loading ═══ */

export function EmptyState({
  lang, title, body, action, icon, className, compact,
}: { lang: Lang; title?: React.ReactNode; body?: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode; className?: string; compact?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}
      className={cn('flex flex-col items-center text-center', compact ? 'py-8' : 'py-14', className)}>
      <div className="relative mb-4">
        <div className="absolute inset-0 rounded-full bg-accent/40 blur-xl" />
        <div className="relative grid place-items-center size-14 rounded-2xl bg-surface border border-line text-brand">
          {icon ?? <Inbox className="size-6" />}
        </div>
      </div>
      <div className="font-semibold text-[15px]">{title ?? (lang === 'ar' ? 'لا توجد بيانات بعد' : 'Nothing here yet')}</div>
      {body && <div className="text-[13px] text-ink-3 mt-1 max-w-sm">{body}</div>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export function ErrorState({ lang, message, onRetry }: { lang: Lang; message?: string; onRetry?: () => void }) {
  return (
    <div className="rounded-card border border-bad/25 bg-bad/5 p-5 flex flex-wrap items-center gap-3">
      <span className="grid place-items-center size-10 rounded-2xl bg-bad/12 text-bad"><AlertTriangle className="size-5" /></span>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-bad">{lang === 'ar' ? 'تعذّر تحميل البيانات' : 'Could not load the data'}</div>
        {message && <div className="text-[12px] text-ink-3 mt-0.5 break-words">{message}</div>}
      </div>
      {onRetry && <Button variant="secondary" size="sm" icon={<RotateCw className="size-3.5" />} onClick={onRetry}>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</Button>}
    </div>
  );
}

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={cn('shimmer rounded-xl', className)} style={style} />;
}

/** Page-shaped loading: KPI row + two panels */
export function PageSkeleton({ kpis = 4, panels = 2 }: { kpis?: number; panels?: number }) {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="flex justify-between items-end mb-6"><div className="space-y-2"><Skeleton className="h-9 w-56" /><Skeleton className="h-4 w-80" /></div><Skeleton className="h-10 w-36 rounded-full" /></div>
      {kpis > 0 && <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{Array.from({ length: kpis }).map((_, i) => <Skeleton key={i} className="h-36 rounded-card" />)}</div>}
      <div className="grid lg:grid-cols-2 gap-4">{Array.from({ length: panels }).map((_, i) => <Skeleton key={i} className="h-72 rounded-card" />)}</div>
    </div>
  );
}

/** Generic async loader state used by pages */
export type Load<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: T };

export function useLoad<T>(fn: (() => Promise<T>) | null, deps: React.DependencyList): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  React.useEffect(() => {
    if (!fn) return;
    let alive = true;
    setState(s => (s.status === 'ready' ? s : { status: 'loading' }));
    fn().then(
      data => { if (alive) setState({ status: 'ready', data }); },
      err => { if (alive) setState({ status: 'error', message: err?.message ?? String(err) }); },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, !!fn]);
  return [state, () => setTick(t => t + 1)];
}
