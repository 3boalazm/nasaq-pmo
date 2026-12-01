'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ArrowRight, ArrowLeft, Search, SlidersHorizontal, X, CalendarDays } from 'lucide-react';
import { cn, type Lang } from './cn';
import { motion, LayoutGroup, Rise, Stagger, CountUp, SPRING } from './motion';
import { Card, CornerArrow, IconTile, type CardTone, type Tone, Chip } from './primitives';

/* ═══ Page header — title, subtitle, actions (refs 1, 4, 12) ═══ */

export function PageHeader({
  title, subtitle, actions, back, crumbs, meta, className,
}: {
  title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode;
  back?: string; crumbs?: { label: string; href?: string }[]; meta?: React.ReactNode; className?: string;
}) {
  return (
    <Rise className={cn('flex flex-wrap items-end justify-between gap-4 mb-6', className)}>
      <div className="min-w-0">
        {crumbs && crumbs.length > 0 && <Breadcrumbs items={crumbs} className="mb-2" />}
        <div className="flex items-center gap-3">
          {back && (
            <Link href={back} aria-label="back" className="grid place-items-center size-10 rounded-full bg-surface border border-line hover:border-line-strong transition-colors shrink-0">
              <ArrowRight className="size-4 rtl:block ltr:hidden" /><ArrowLeft className="size-4 rtl:hidden ltr:block" />
            </Link>
          )}
          <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-tight leading-[1.15] text-ink truncate">{title}</h1>
          {meta}
        </div>
        {subtitle && <p className="text-ink-3 mt-1.5 text-[13.5px] max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </Rise>
  );
}

export function Breadcrumbs({ items, className }: { items: { label: string; href?: string }[]; className?: string }) {
  return (
    <nav className={cn('flex items-center gap-1.5 text-[12px] text-ink-3', className)} aria-label="breadcrumb">
      {items.map((it, i) => (
        <React.Fragment key={i}>
          {i > 0 && <><ChevronLeft className="size-3.5 rtl:block ltr:hidden" /><ChevronRight className="size-3.5 rtl:hidden ltr:block" /></>}
          {it.href ? <Link href={it.href} className="hover:text-ink transition-colors">{it.label}</Link> : <span className="text-ink-2">{it.label}</span>}
        </React.Fragment>
      ))}
    </nav>
  );
}

export function DateChip({ lang, className }: { lang: Lang; className?: string }) {
  const d = new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return <span className={cn('inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-surface border border-line text-[12px] text-ink-2', className)}><CalendarDays className="size-3.5" />{d}</span>;
}

/* ═══ Section title (ref 18 "January report review") ═══ */

export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-3 mt-8 mb-4', className)}>
      <h2 className="text-lg font-semibold text-brand dark:text-brand-strong">{children}</h2>
      {action}
    </div>
  );
}

/* ═══ Grid helper with staggered entrance ═══ */

export function Grid({ children, className, cols = 4 }: { children: React.ReactNode; className?: string; cols?: 1 | 2 | 3 | 4 | 5 | 6 }) {
  const map = { 1: 'grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 xl:grid-cols-4', 5: 'sm:grid-cols-3 xl:grid-cols-5', 6: 'sm:grid-cols-3 xl:grid-cols-6' };
  return <Stagger className={cn('grid grid-cols-1 gap-4', map[cols], className)}>{children}</Stagger>;
}

/* ═══ KPI card (refs 1, 4, 6, 7, 16, 17, 18) ═══ */

export function KpiCard({
  label, value, format, hint, delta, icon, tone = 'default', href, foot, className, unit,
}: {
  label: string; value: number | null | undefined; format?: (n: number) => string; hint?: React.ReactNode;
  delta?: React.ReactNode; icon?: React.ReactNode; tone?: CardTone; href?: string; foot?: React.ReactNode; className?: string; unit?: string;
}) {
  const dark = tone === 'feature' || tone === 'night';
  return (
    <Rise className="min-w-0">
      <Card tone={tone} href={href} className={cn('h-full flex flex-col', className)}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <IconTile tone={dark ? 'dark' : tone === 'accent' ? 'dark' : 'brand'} size={34} className={dark ? 'bg-white/15 text-white' : ''}>{icon}</IconTile>}
            <span className={cn('text-[13.5px] font-medium truncate', dark ? 'text-white/90' : tone === 'accent' ? 'text-accent-ink' : 'text-ink-2')}>{label}</span>
          </div>
          {href && <CornerArrow dark={dark} />}
        </div>
        <div className={cn('mt-4 flex items-baseline gap-1.5', dark && 'text-white')}>
          <span className="num text-[42px] leading-none font-light tracking-tight">
            {value == null ? '—' : <CountUp value={value} format={format} />}
          </span>
          {unit && <span className={cn('text-sm', dark ? 'text-white/70' : 'text-ink-3')}>{unit}</span>}
        </div>
        {(delta || hint) && (
          <div className={cn('mt-3 text-[11.5px]', dark ? 'text-white/70' : 'text-ink-3')}>{delta ?? hint}</div>
        )}
        {foot && <div className="mt-auto pt-4">{foot}</div>}
      </Card>
    </Rise>
  );
}

/** Small stat tile with a menu dot (ref 2) */
export function MiniStat({ label, value, unit, className, tone }: { label: string; value: React.ReactNode; unit?: string; className?: string; tone?: Tone }) {
  return (
    <div className={cn('rounded-inner bg-surface-2 border border-line/70 p-3.5', className)}>
      <div className="flex items-center justify-between text-[11.5px] text-ink-3">
        <span className="truncate">{label}</span>
        {tone && <span className="size-1.5 rounded-full" style={{ background: `rgb(var(--${tone === 'neutral' ? 'ink-3' : tone === 'dark' ? 'night' : tone}))` }} />}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="num text-2xl font-normal">{value}</span>
        {unit && <span className="text-[11.5px] text-ink-3">{unit}</span>}
      </div>
    </div>
  );
}

/** Row of inline stats inside a card (refs 8, 12) */
export function StatStrip({ items, className, onDark }: { items: { label: string; value: React.ReactNode }[]; className?: string; onDark?: boolean }) {
  return (
    <div className={cn('grid rounded-inner p-3', onDark ? 'bg-white/10' : 'bg-surface-2', className)} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0,1fr))` }}>
      {items.map((it, i) => (
        <div key={i} className={cn('px-2 min-w-0', i > 0 && (onDark ? 'border-s border-white/15' : 'border-s border-line'))}>
          <div className={cn('text-[11px] truncate', onDark ? 'text-white/60' : 'text-ink-3')}>{it.label}</div>
          <div className={cn('num text-[15px] font-medium mt-0.5 truncate', onDark && 'text-white')}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}

/** Big headline numbers beside the greeting (ref 7) */
export function HeadlineStats({ items }: { items: { label: string; value: number; badge?: React.ReactNode }[] }) {
  return (
    <div className="flex items-end gap-6 sm:gap-8">
      {items.map((it, i) => (
        <div key={i} className="text-center">
          <div className="flex items-start gap-1">
            <span className="num text-[44px] leading-none font-light"><CountUp value={it.value} /></span>
            {it.badge}
          </div>
          <div className="text-[12px] text-ink-3 mt-1">{it.label}</div>
        </div>
      ))}
    </div>
  );
}

/* ═══ Pill tabs with a sliding indicator (refs 4, 7, 16) ═══ */

export interface TabItem<K extends string = string> { key: K; label: React.ReactNode; count?: number; href?: string; icon?: React.ReactNode }

export function PillTabs<K extends string>({
  items, value, onChange, tone = 'light', className, size = 'md', layoutKey,
}: { items: TabItem<K>[]; value: K; onChange?: (k: K) => void; tone?: 'light' | 'dark' | 'plain'; className?: string; size?: 'sm' | 'md'; layoutKey?: string }) {
  const id = React.useId();
  return (
    <LayoutGroup id={layoutKey ?? id}>
      <div className={cn(
        'inline-flex items-center gap-1 rounded-full p-1 max-w-full overflow-x-auto',
        tone === 'dark' ? 'bg-night text-white/70' : tone === 'plain' ? '' : 'bg-surface border border-line text-ink-2',
        className,
      )} role="tablist">
        {items.map(it => {
          const on = it.key === value;
          const inner = (
            <>
              {on && (
                <motion.span layoutId="pill" transition={SPRING}
                  className={cn('absolute inset-0 rounded-full', tone === 'dark' ? 'bg-accent' : 'bg-night dark:bg-accent')} />
              )}
              <span className={cn('relative z-10 inline-flex items-center gap-1.5', on && (tone === 'dark' ? 'text-accent-ink' : 'text-white dark:text-accent-ink'))}>
                {it.icon}{it.label}
                {it.count != null && (
                  <span className={cn('num min-w-[20px] h-5 px-1.5 rounded-full grid place-items-center text-[10.5px]',
                    on ? 'bg-white text-night' : tone === 'dark' ? 'bg-white/10' : 'bg-surface-3 text-ink-2')}>{it.count}</span>
                )}
              </span>
            </>
          );
          const cls = cn('relative whitespace-nowrap rounded-full transition-colors', size === 'sm' ? 'h-8 px-3 text-[12px]' : 'h-9 px-4 text-[13px]', !on && (tone === 'dark' ? 'hover:text-white' : 'hover:text-ink'));
          return it.href
            ? <Link key={it.key} href={it.href} className={cn(cls, 'inline-flex items-center')} role="tab" aria-selected={on}>{inner}</Link>
            : <button key={it.key} type="button" className={cls} role="tab" aria-selected={on} onClick={() => onChange?.(it.key)}>{inner}</button>;
        })}
      </div>
    </LayoutGroup>
  );
}

/* ═══ Filter bar (ref 4 "Active filters (2)") ═══ */

export function FilterBar({
  search, onSearch, placeholder, children, active = 0, onClear, lang, className, right,
}: {
  search?: string; onSearch?: (v: string) => void; placeholder?: string; children?: React.ReactNode;
  active?: number; onClear?: () => void; lang: Lang; className?: string; right?: React.ReactNode;
}) {
  return (
    <Rise className={cn('flex flex-wrap items-center gap-2 mb-4', className)}>
      <span className="inline-flex items-center gap-2 h-10 px-3 text-[13px] text-ink-2">
        <SlidersHorizontal className="size-4" />
        {lang === 'ar' ? 'الفلاتر' : 'Filters'}
        {active > 0 && <span className="num grid place-items-center size-5 rounded-full bg-night text-white text-[10.5px]">{active}</span>}
      </span>
      {children}
      {active > 0 && onClear && (
        <button type="button" onClick={onClear} className="inline-flex items-center gap-1 h-8 px-3 rounded-full text-[12px] text-ink-3 hover:text-bad hover:bg-bad/10 transition-colors">
          <X className="size-3.5" />{lang === 'ar' ? 'مسح' : 'Clear'}
        </button>
      )}
      <div className="flex-1" />
      {onSearch && (
        <label className="relative flex items-center">
          <Search className="absolute start-3 size-4 text-ink-3 pointer-events-none" />
          <input
            value={search ?? ''} onChange={e => onSearch(e.target.value)} placeholder={placeholder ?? (lang === 'ar' ? 'بحث…' : 'Search…')}
            className="h-10 w-56 sm:w-64 rounded-full bg-surface border border-line ps-9 pe-4 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 transition"
          />
        </label>
      )}
      {right}
    </Rise>
  );
}

/** Dropdown styled as a pill — native select for accessibility */
export function SelectPill<V extends string>({
  value, onChange, options, label, className,
}: { value: V; onChange: (v: V) => void; options: { value: V; label: string }[]; label?: string; className?: string }) {
  return (
    <label className={cn('relative inline-flex items-center', className)}>
      <select
        aria-label={label} value={value} onChange={e => onChange(e.target.value as V)}
        className={cn('appearance-none h-10 rounded-full border ps-4 pe-9 text-[13px] outline-none transition cursor-pointer',
          'bg-surface border-line hover:border-line-strong focus:border-brand focus:ring-4 focus:ring-brand/10')}
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronLeft className="absolute end-3 size-4 -rotate-90 text-ink-3 pointer-events-none" />
    </label>
  );
}

/* ═══ Entity hero — textured header with chips and tabs (ref 8) ═══ */

export function EntityHero({
  eyebrow, title, chips, actions, tabs, children, className,
}: { eyebrow?: React.ReactNode; title: React.ReactNode; chips?: React.ReactNode; actions?: React.ReactNode; tabs?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <Rise>
      <section className={cn('relative overflow-hidden rounded-card texture-night text-white px-6 pt-6 pb-4 mb-5 shadow-lift', className)}>
        <motion.div aria-hidden className="absolute -top-24 -end-24 size-72 rounded-full bg-accent/20 blur-3xl"
          animate={{ scale: [1, 1.12, 1], opacity: [0.5, 0.8, 0.5] }} transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }} />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            {eyebrow && <div className="text-[12px] text-white/60 mb-2">{eyebrow}</div>}
            <h1 className="text-[30px] sm:text-[36px] font-semibold leading-tight tracking-tight">{title}</h1>
            {chips && <div className="flex flex-wrap items-center gap-2 mt-3">{chips}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {children && <div className="relative mt-5">{children}</div>}
        {tabs && <div className="relative mt-5 -mx-1">{tabs}</div>}
      </section>
    </Rise>
  );
}

/** Dark-glass chip for heroes: "Stable 1.21%" (ref 8) */
export function HeroChip({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-black/35 backdrop-blur text-[12px] text-white/90 border border-white/10">{icon}{children}</span>;
}

/* ═══ Profile card (refs 11, 13) ═══ */

export function ProfileCard({
  name, sub, tags, idLabel, actions, avatar, children, tone = 'brand', className,
}: { name: React.ReactNode; sub?: React.ReactNode; tags?: React.ReactNode; idLabel?: string; actions?: React.ReactNode; avatar?: React.ReactNode; children?: React.ReactNode; tone?: 'brand' | 'violet' | 'accent'; className?: string }) {
  const bg = tone === 'violet' ? 'bg-violet/15' : tone === 'accent' ? 'bg-accent/60' : 'bg-brand-soft';
  return (
    <Rise className={cn('min-w-0', className)}>
      <div className={cn('relative rounded-card p-5 h-full overflow-hidden', bg)}>
        <div className="flex items-start gap-4">
          {avatar}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {tags}
              {idLabel && <Chip tone="dark" size="xs">{idLabel}</Chip>}
            </div>
            <h2 className="text-[28px] font-semibold leading-tight">{name}</h2>
            {sub && <div className="text-[12.5px] text-ink-2 mt-1">{sub}</div>}
            {actions && <div className="flex flex-wrap items-center gap-2 mt-4">{actions}</div>}
          </div>
        </div>
        {children}
      </div>
    </Rise>
  );
}

export { Stagger, Rise };
