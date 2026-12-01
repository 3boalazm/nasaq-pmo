'use client';

/**
 * Charts for UI v2 — plain SVG/CSS + framer-motion, no chart library.
 * Each one maps to a reference in docs/ui-v2/references.md.
 */

import React, { useId, useMemo, useState } from 'react';
import { cn } from './cn';
import { motion, AnimatePresence, EASE, useReducedMotion } from './motion';

export const C = {
  brand:  'rgb(var(--brand))',
  strong: 'rgb(var(--brand-strong))',
  mid:    'rgb(var(--brand-mid))',
  soft:   'rgb(var(--brand-soft))',
  accent: 'rgb(var(--accent))',
  night:  'rgb(var(--night))',
  ok:     'rgb(var(--ok))',
  warn:   'rgb(var(--warn))',
  bad:    'rgb(var(--bad))',
  info:   'rgb(var(--info))',
  violet: 'rgb(var(--violet))',
  line:   'rgb(var(--line))',
  ink3:   'rgb(var(--ink-3))',
  track:  'rgb(var(--surface-3))',
} as const;

/** SVG hatch pattern; pass its id as fill="url(#id)" */
function HatchDef({ id, color = 'rgb(var(--ink-3) / .45)' }: { id: string; color?: string }) {
  return (
    <defs>
      <pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="7" fill="rgb(var(--surface))" />
        <line x1="0" y1="0" x2="0" y2="7" stroke={color} strokeWidth="2.4" />
      </pattern>
    </defs>
  );
}

function Bubble({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 4, scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className={cn('pointer-events-none whitespace-nowrap rounded-lg bg-night text-white text-[11px] px-2 py-1 shadow-pop num', className)}
    >
      {children}
    </motion.div>
  );
}

/* ═══ PillBars — rounded columns, future = hatch, one highlighted (refs 1, 12, 18) ═══ */

export interface BarDatum { label: string; value: number; future?: boolean; tip?: string }

export function PillBars({
  data, height = 150, highlight, className, tone = 'brand',
}: { data: BarDatum[]; height?: number; highlight?: number; className?: string; tone?: 'brand' | 'accent' }) {
  const max = Math.max(1, ...data.map(d => d.value));
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const active = hover ?? highlight ?? null;
  return (
    <div className={cn('flex items-end justify-between gap-2', className)} style={{ height }}>
      {data.map((d, i) => {
        const h = d.future ? 0.55 : Math.max(0.14, d.value / max);
        const isHi = i === highlight;
        return (
          <div key={i} className="flex-1 flex flex-col items-center gap-2 h-full justify-end min-w-0"
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="relative w-full flex justify-center" style={{ height: `calc(100% - 22px)` }}>
              <AnimatePresence>
                {active === i && !d.future && (
                  <div className="absolute z-10 left-1/2 -translate-x-1/2" style={{ bottom: `calc(${h * 100}% + 6px)` }}>
                    <Bubble>{d.tip ?? d.value}</Bubble>
                  </div>
                )}
              </AnimatePresence>
              <motion.div
                initial={reduce ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.7, ease: EASE, delay: i * 0.05 }}
                style={{ height: `${h * 100}%`, transformOrigin: 'bottom' }}
                className={cn(
                  'absolute bottom-0 w-full max-w-[46px] rounded-full transition-colors duration-300',
                  d.future ? 'hatch border border-line-strong/70 bg-surface'
                    : isHi ? (tone === 'accent' ? 'bg-accent' : 'bg-brand-strong')
                    : active === i ? 'bg-brand' : 'bg-brand-mid/80',
                )}
              />
            </div>
            <span className={cn('text-[11px] text-ink-3 truncate', isHi && 'text-ink font-semibold')}>{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ═══ Gauge — semi circle with rounded segments (refs 1, 14, 18) ═══ */

export interface Segment { value: number; color?: string; hatch?: boolean; label?: string }

export function Gauge({
  segments, size = 240, stroke = 30, children, className,
}: { segments: Segment[]; size?: number; stroke?: number; children?: React.ReactNode; className?: string }) {
  const id = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  const total = Math.max(1, segments.reduce((s, x) => s + x.value, 0));
  const r = (size - stroke) / 2;
  const cx = size / 2, cy = size / 2;
  const path = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const gap = segments.filter(s => s.value > 0).length > 1 ? 0.012 : 0;
  let acc = 0;
  return (
    <div className={cn('relative mx-auto', className)} style={{ width: size, height: size / 2 + stroke / 2 }} dir="ltr">
      <svg width={size} height={size / 2 + stroke / 2} viewBox={`0 0 ${size} ${size / 2 + stroke / 2}`}>
        <HatchDef id={`h${id}`} />
        <path d={path} fill="none" stroke={C.track} strokeWidth={stroke} strokeLinecap="round" />
        {segments.map((s, i) => {
          if (s.value <= 0) return null;
          const len = s.value / total;
          const start = acc; acc += len;
          const a = start + (i ? gap / 2 : 0), b = acc - gap / 2;
          return (
            <motion.path
              key={i} d={path} fill="none"
              stroke={s.hatch ? `url(#h${id})` : s.color ?? C.brand}
              strokeWidth={stroke} strokeLinecap="round" pathLength={1}
              initial={reduce ? false : { pathLength: 0, pathOffset: a }}
              animate={{ pathLength: Math.max(0.001, b - a), pathOffset: a }}
              transition={{ duration: 1.1, ease: EASE, delay: 0.15 + i * 0.12 }}
            />
          );
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">{children}</div>
    </div>
  );
}

/* ═══ Ring — circular progress (refs 7, 14) ═══ */

export function Ring({
  value, size = 72, stroke = 8, color = C.brand, track = C.track, children, className,
}: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2;
  const v = Math.max(0, Math.min(100, value)) / 100;
  return (
    <div className={cn('relative shrink-0', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          pathLength={1} initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: Math.max(0.001, v) }}
          transition={{ duration: 1.1, ease: EASE, delay: 0.1 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/* ═══ Sparkline / Area (refs 4, 8, 9) ═══ */

function linePath(pts: [number, number][], smooth = true) {
  if (pts.length < 2) return '';
  if (!smooth) return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return d;
}

export function Sparkline({
  data, width = 120, height = 36, color = C.brand, area = true, className,
}: { data: number[]; width?: number; height?: number; color?: string; area?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  if (data.length < 2) return <div style={{ width, height }} />;
  const max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / (max - min || 1)) * (height - 6)] as [number, number]);
  const d = linePath(pts);
  return (
    <svg width={width} height={height} className={className}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {area && <motion.path d={`${d} L${width},${height} L0,${height} Z`} fill={`url(#g${id})`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.4 }} />}
      <motion.path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round"
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: EASE }} />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={3} fill={color} />
    </svg>
  );
}

/* ═══ LineChart — axis, hover bubble, dashed comparison (refs 8, 12, 17) ═══ */

export interface Series { data: number[]; color?: string; dashed?: boolean; label?: string; area?: boolean }

export function LineChart({
  series, labels, height = 200, className, format = (n: number) => String(n),
}: { series: Series[]; labels: string[]; height?: number; className?: string; format?: (n: number) => string }) {
  const id = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const W = 600, H = height, padB = 26, padT = 14;
  const all = series.flatMap(s => s.data);
  const max = Math.max(1, ...all) * 1.1;
  const n = labels.length;
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * (W - 20) + 10);
  const y = (v: number) => padT + (1 - v / max) * (H - padB - padT);
  const ticks = [0, 0.5, 1].map(t => Math.round(max * t));
  return (
    <div className={cn('relative w-full', className)} dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" style={{ height }} preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
        onMouseMove={e => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          setHover(Math.max(0, Math.min(n - 1, Math.round(((px - 10) / (W - 20)) * (n - 1)))));
        }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={`a${id}${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={s.color ?? C.brand} stopOpacity=".22" />
              <stop offset="1" stopColor={s.color ?? C.brand} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t, i) => (
          <line key={i} x1={0} x2={W} y1={y(t)} y2={y(t)} stroke={C.line} strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke={C.ink3} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
        {series.map((s, si) => {
          const pts = s.data.map((v, i) => [x(i), y(v)] as [number, number]);
          const d = linePath(pts);
          return (
            <g key={si}>
              {s.area && <motion.path d={`${d} L${x(n - 1)},${H - padB} L${x(0)},${H - padB} Z`} fill={`url(#a${id}${si})`}
                initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }} />}
              <motion.path d={d} fill="none" stroke={s.color ?? C.brand} strokeWidth={2.5} strokeLinecap="round"
                strokeDasharray={s.dashed ? '6 6' : undefined} vectorEffect="non-scaling-stroke"
                initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: EASE, delay: si * 0.15 }} />
            </g>
          );
        })}
      </svg>
      {hover != null && series.map((s, si) => s.data[hover] != null && (
        <span key={si} className="absolute size-3 rounded-full border-2 border-surface pointer-events-none -translate-x-1/2 -translate-y-1/2 shadow"
          style={{ left: `${(x(hover) / W) * 100}%`, top: y(s.data[hover]), background: s.color ?? C.brand }} />
      ))}
      <AnimatePresence>
        {hover != null && (
          <div className="absolute -translate-x-1/2 -translate-y-full z-10" style={{ left: `${(x(hover) / W) * 100}%`, top: y(Math.max(...series.map(s => s.data[hover] ?? 0))) - 10 }}>
            <Bubble>
              <div className="text-white/60 text-[10px]">{labels[hover]}</div>
              {series.map((s, si) => <div key={si} className="flex items-center gap-1.5"><span className="size-1.5 rounded-full" style={{ background: s.color ?? C.brand }} />{s.label && <span className="text-white/70">{s.label}</span>}{format(s.data[hover] ?? 0)}</div>)}
            </Bubble>
          </div>
        )}
      </AnimatePresence>
      <div className="flex justify-between text-[11px] text-ink-3 mt-1 px-1">
        {labels.map((l, i) => <span key={i} className={cn(hover === i && 'text-ink font-medium')}>{l}</span>)}
      </div>
    </div>
  );
}

/* ═══ BarChart — hatched bars, one solid highlighted, tooltip (refs 16, 17) ═══ */

export function BarChart({
  data, height = 200, highlight, className, format = (n: number) => String(n), color = C.brand,
}: { data: BarDatum[]; height?: number; highlight?: number; className?: string; format?: (n: number) => string; color?: string }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map(d => d.value));
  const active = hover ?? highlight;
  return (
    <div className={cn('w-full', className)}>
      <div className="relative flex items-end gap-[3%]" style={{ height }}>
        {data.map((d, i) => {
          const h = Math.max(0.04, d.value / max);
          const on = active === i;
          return (
            <div key={i} className="relative flex-1 h-full flex items-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <AnimatePresence>
                {on && (
                  <div className="absolute z-10 left-1/2 -translate-x-1/2" style={{ bottom: `calc(${h * 100}% + 8px)` }}>
                    <Bubble>{d.tip ?? format(d.value)}</Bubble>
                  </div>
                )}
              </AnimatePresence>
              <motion.div
                initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }}
                transition={{ duration: 0.7, ease: EASE, delay: i * 0.04 }}
                style={{ height: `${h * 100}%`, transformOrigin: 'bottom', background: on ? color : undefined }}
                className={cn('w-full rounded-t-xl rounded-b-md transition-[background] duration-300', !on && 'hatch bg-surface-2 border border-line')}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-[3%] mt-2">
        {data.map((d, i) => <span key={i} className={cn('flex-1 text-center text-[11px] text-ink-3 truncate', active === i && 'text-ink font-medium')}>{d.label}</span>)}
      </div>
    </div>
  );
}

/* ═══ MicroBars — tiny trend bars (refs 8, 14) ═══ */

export function MicroBars({ data, color = C.brand, className, height = 32 }: { data: number[]; color?: string; className?: string; height?: number }) {
  const max = Math.max(1, ...data);
  const reduce = useReducedMotion();
  return (
    <div className={cn('flex items-end gap-[3px]', className)} style={{ height }} dir="ltr">
      {data.map((v, i) => (
        <motion.span key={i}
          initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }}
          transition={{ duration: 0.5, ease: EASE, delay: 0.2 + i * 0.03 }}
          className="w-[5px] rounded-full"
          style={{ height: `${Math.max(10, (v / max) * 100)}%`, background: color, opacity: 0.35 + 0.65 * (i / Math.max(1, data.length - 1)), transformOrigin: 'bottom' }} />
      ))}
    </div>
  );
}

/* ═══ Donut with callouts (ref 2) ═══ */

export function Donut({
  segments, size = 180, stroke = 26, children, className,
}: { segments: Segment[]; size?: number; stroke?: number; children?: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const total = Math.max(1, segments.reduce((s, x) => s + x.value, 0));
  const r = (size - stroke) / 2;
  let acc = 0;
  const gap = segments.filter(s => s.value > 0).length > 1 ? 0.01 : 0;
  return (
    <div className={cn('relative shrink-0', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.track} strokeWidth={stroke} />
        {segments.map((s, i) => {
          if (s.value <= 0) return null;
          const a = acc / total; acc += s.value; const b = acc / total;
          return (
            <motion.circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color ?? C.brand} strokeWidth={stroke}
              pathLength={1} strokeLinecap="butt"
              initial={reduce ? false : { pathLength: 0, pathOffset: a }}
              animate={{ pathLength: Math.max(0.001, b - a - gap), pathOffset: a }}
              transition={{ duration: 1, ease: EASE, delay: 0.1 + i * 0.12 }} />
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/* ═══ BubbleDonut — overlapping circles sized by share (ref 12) ═══ */

export function BubbleDonut({ items, size = 190 }: { items: { value: number; label: string; color: string }[]; size?: number }) {
  const total = Math.max(1, items.reduce((s, x) => s + x.value, 0));
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const pos = [[0.42, 0.52], [0.8, 0.26], [0.8, 0.8], [0.18, 0.18]];
  return (
    <div className="relative" style={{ width: size, height: size }}>
      {sorted.map((it, i) => {
        const share = it.value / total;
        const d = size * (0.28 + 0.5 * Math.sqrt(share));
        const [px, py] = pos[i] ?? [0.5, 0.5];
        return (
          <motion.div key={it.label}
            initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 18, delay: 0.15 + i * 0.12 }}
            className="absolute rounded-full grid place-items-center text-center border-[3px] border-surface shadow-card"
            style={{ width: d, height: d, left: px * size - d / 2, top: py * size - d / 2, background: it.color, zIndex: 10 - i }}>
            <div>
              <div className={cn('num font-medium leading-none', i === 0 ? 'text-3xl' : 'text-sm')} style={{ color: i === 0 ? 'white' : 'rgb(var(--ink))' }}>
                {Math.round(share * 100)}%
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

/* ═══ StackedBar — chunky segments with % on top (refs 5, 7) ═══ */

export function StackedBar({ segments, height = 44, showPct = true, className }: { segments: Segment[]; height?: number; showPct?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const total = Math.max(1, segments.reduce((s, x) => s + x.value, 0));
  return (
    <div className={className}>
      {showPct && (
        <div className="flex gap-1.5 mb-2">
          {segments.map((s, i) => s.value > 0 && (
            <div key={i} className="num text-[13px] font-medium" style={{ flexGrow: s.value, flexBasis: 0 }}>{Math.round((s.value / total) * 100)}%</div>
          ))}
        </div>
      )}
      <div className="flex gap-1.5" style={{ height }}>
        {segments.map((s, i) => s.value > 0 && (
          <motion.div key={i}
            initial={reduce ? false : { scaleX: 0, opacity: 0 }} animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: EASE, delay: i * 0.1 }}
            title={s.label}
            className={cn('rounded-xl', s.hatch && 'hatch border border-line-strong')}
            style={{ flexGrow: s.value, flexBasis: 0, background: s.hatch ? undefined : s.color ?? C.brand, transformOrigin: 'var(--grow-origin)' }}
          />
        ))}
      </div>
    </div>
  );
}

/* ═══ SplitProgress — "Completed 10 | Pending 12" toggle bar (ref 2) ═══ */

export function SplitProgress({ a, b, className }: { a: { label: string; value: number }; b: { label: string; value: number }; className?: string }) {
  const total = Math.max(1, a.value + b.value);
  const pa = Math.max(28, (a.value / total) * 100);
  const reduce = useReducedMotion();
  return (
    <div className={cn('relative flex h-11 rounded-full bg-surface-2 border border-line p-1 overflow-hidden', className)}>
      <motion.div
        initial={reduce ? false : { width: '0%' }} animate={{ width: `${Math.min(72, pa)}%` }}
        transition={{ duration: 0.9, ease: EASE }}
        className="h-full rounded-full texture-brand text-white flex items-center justify-between px-4 text-[12.5px] shrink-0"
      >
        <span className="truncate">{a.label}</span><span className="num font-medium">{a.value}</span>
      </motion.div>
      <div className="flex-1 hatch rounded-full flex items-center justify-between px-4 text-[12.5px] text-ink-2 ms-1">
        <span className="truncate bg-surface-2/90 rounded px-1">{b.label}</span><span className="num font-medium bg-surface-2/90 rounded px-1">{b.value}</span>
      </div>
    </div>
  );
}

/* ═══ RulerBar — actual vs target on a tick ruler (ref 2) ═══ */

export function RulerBar({ label, value, target, max = 100, right, onDark }: { label: string; value: number; target?: number; max?: number; right?: React.ReactNode; onDark?: boolean }) {
  const reduce = useReducedMotion();
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const tpct = target != null ? Math.max(0, Math.min(100, (target / max) * 100)) : null;
  return (
    <div>
      <div className="relative h-7">
        <motion.div
          initial={reduce ? false : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: EASE }}
          className={cn('absolute inset-y-0 start-0 rounded-md', 'bg-gradient-to-l rtl:bg-gradient-to-r', onDark ? 'from-white to-white/10' : 'from-brand to-brand/10')}
        />
        <motion.div
          initial={reduce ? false : { insetInlineStart: 0 }} animate={{ insetInlineStart: `${pct}%` }} transition={{ duration: 0.9, ease: EASE }}
          className={cn('absolute -top-1 -bottom-1 w-[3px] rounded-full', onDark ? 'bg-night' : 'bg-ink')}
        />
        {tpct != null && <div className={cn('absolute -top-1.5 -bottom-1.5 w-px border-s-2 border-dashed', onDark ? 'border-accent' : 'border-warn')} style={{ insetInlineStart: `${tpct}%` }} />}
      </div>
      <div className={cn('flex gap-[3px] mt-1.5 h-2 items-end', onDark ? 'opacity-60' : 'opacity-40')}>
        {Array.from({ length: 40 }).map((_, i) => <span key={i} className={cn('flex-1 rounded-full', onDark ? 'bg-white' : 'bg-ink-3', i % 5 === 0 ? 'h-2' : 'h-1')} />)}
      </div>
      <div className={cn('flex justify-between text-[12px] mt-1.5', onDark ? 'text-white/85' : 'text-ink-2')}>
        <span>{label}</span><span className="num font-medium">{right ?? `${Math.round(value)}%`}</span>
      </div>
    </div>
  );
}

/* ═══ ProgressRow — label, bar, % and count (ref 17) ═══ */

export function ProgressRow({ label, value, max = 100, count, color = C.brand, className }: { label: string; value: number; max?: number; count?: React.ReactNode; color?: string; className?: string }) {
  const reduce = useReducedMotion();
  const pct = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={className}>
      <div className="flex items-center justify-between text-[12.5px] mb-1.5 gap-2">
        <span className="text-ink-2 truncate">{label}</span>
        <span className="flex items-center gap-2 num shrink-0"><span className="text-ink-3">{Math.round(pct)}%</span>{count != null && <span className="font-medium text-ink min-w-[1.5rem] text-end">{count}</span>}</span>
      </div>
      <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
        <motion.div initial={reduce ? false : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: EASE }}
          className="h-full rounded-full" style={{ background: color }} />
      </div>
    </div>
  );
}

/* ═══ HeatGrid — categories × periods (refs 5, 9) ═══ */

export function HeatGrid({
  rows, cols, scale = [C.track, 'rgb(var(--brand) / .25)', 'rgb(var(--brand) / .5)', 'rgb(var(--brand) / .75)', C.strong], className, cellTitle,
}: { rows: { label: string; values: number[] }[]; cols: string[]; scale?: string[]; className?: string; cellTitle?: (r: number, c: number, v: number) => string }) {
  const max = Math.max(1, ...rows.flatMap(r => r.values));
  const reduce = useReducedMotion();
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full border-separate" style={{ borderSpacing: 4 }}>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>
              <th className="text-start text-[12px] font-normal text-ink-2 pe-2 whitespace-nowrap">{r.label}</th>
              {r.values.map((v, ci) => {
                const lvl = v <= 0 ? 0 : Math.min(scale.length - 1, Math.ceil((v / max) * (scale.length - 1)));
                return (
                  <td key={ci} className="p-0">
                    <motion.div
                      initial={reduce ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.35, ease: EASE, delay: (ri * r.values.length + ci) * 0.008 }}
                      title={cellTitle ? cellTitle(ri, ci, v) : String(v)}
                      className="h-7 min-w-[22px] rounded-md grid place-items-center text-[10px] num"
                      style={{ background: scale[lvl], color: lvl >= 3 ? 'white' : 'rgb(var(--ink-2))' }}>
                      {v > 0 ? v : ''}
                    </motion.div>
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <td />
            {cols.map((c, i) => <td key={i} className="text-center text-[10.5px] text-ink-3 pt-1">{c}</td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/* ═══ DotMatrix — progress as dots (refs 7, 15) ═══ */

export function DotMatrix({ total = 60, filled, cols = 15, color = C.brand, className }: { total?: number; filled: number; cols?: number; color?: string; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={cn('grid gap-1.5', className)} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }} dir="ltr">
      {Array.from({ length: total }).map((_, i) => (
        <motion.span key={i}
          initial={reduce ? false : { opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25, delay: i * 0.008 }}
          className="aspect-square rounded-full"
          style={{ background: i < filled ? color : 'rgb(var(--line-strong))' }} />
      ))}
    </div>
  );
}

/* ═══ MarkerBar — progress with a floating value marker (ref 8) ═══ */

export function MarkerBar({ value, max, label, className }: { value: number; max: number; label: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={cn('relative pt-1 pb-10', className)}>
      <div className="flex h-5 rounded-md overflow-hidden">
        <motion.div initial={reduce ? false : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1, ease: EASE }} className="bg-brand-mid" />
        <div className="flex-1 hatch bg-surface-2" />
      </div>
      <div className="flex justify-between mt-1 text-[10px] text-ink-3 num" dir="ltr">
        {[0, 0.25, 0.5, 0.75, 1].map(t => <span key={t}>|</span>)}
      </div>
      <motion.div
        initial={reduce ? false : { insetInlineStart: '0%' }} animate={{ insetInlineStart: `${pct}%` }} transition={{ duration: 1, ease: EASE }}
        className="absolute top-0 bottom-3 w-px bg-ink flex items-end justify-center"
      >
        <span className="absolute -bottom-3 translate-y-full whitespace-nowrap rounded-full bg-surface border border-line shadow-card px-2.5 py-1 text-[11.5px] num">{label}</span>
      </motion.div>
    </div>
  );
}

/* ═══ PillDots — milestone pills (ref 3) ═══ */

export function PillDots({ total, done, className }: { total: number; done: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={cn('flex gap-1', className)}>
      {Array.from({ length: total }).map((_, i) => (
        <motion.span key={i}
          initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
          className={cn('h-4 flex-1 rounded-full', i < done ? 'bg-accent' : 'bg-surface-3')} />
      ))}
    </div>
  );
}

/* ═══ Legend ═══ */

export function Legend({ items, className }: { items: { label: string; color?: string; hatch?: boolean; value?: React.ReactNode }[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-ink-2', className)}>
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-full', it.hatch && 'hatch border border-line-strong')} style={{ background: it.hatch ? undefined : it.color }} />
          {it.label}{it.value != null && <span className="num text-ink font-medium">{it.value}</span>}
        </span>
      ))}
    </div>
  );
}

export function useSeries<T>(items: T[], key: (t: T) => Date | null, buckets: 'week' | 'month' = 'month', count = 6) {
  return useMemo(() => {
    const now = new Date();
    const out: { label: Date; value: number }[] = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now);
      if (buckets === 'month') { d.setDate(1); d.setMonth(d.getMonth() - i); }
      else d.setDate(d.getDate() - i * 7);
      out.push({ label: d, value: 0 });
    }
    for (const it of items) {
      const d = key(it); if (!d) continue;
      for (let i = out.length - 1; i >= 0; i--) {
        if (d >= out[i].label) { out[i].value++; break; }
      }
    }
    return out;
  }, [items, key, buckets, count]);
}
