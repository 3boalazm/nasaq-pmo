'use client';

/**
 * Composite widgets taken from specific references (see docs/ui-v2/references.md).
 */

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Plus, Sparkles, ArrowUp, Eye, EyeOff, ChevronsLeftRight, Circle, CheckCircle2 } from 'lucide-react';
import { cn, type Lang } from './cn';
import { motion, AnimatePresence, EASE, SPRING, Rise, useReducedMotion, CountUp } from './motion';
import { Card, Chip, Avatar, AvatarStack, CornerArrow, Button, type Tone } from './primitives';
import { Ring } from './charts';

/* ═══ Hero banner with highlighted word (ref 3) ═══ */

export function HeroBanner({ title, highlight, body, action, art, className }: { title: string; highlight?: string; body?: React.ReactNode; action?: React.ReactNode; art?: React.ReactNode; className?: string }) {
  const parts = highlight ? title.split(highlight) : [title];
  return (
    <Rise className={className}>
      <section className="relative overflow-hidden rounded-card bg-gradient-to-l from-accent/70 via-accent/35 to-brand-soft rtl:bg-gradient-to-r p-6 sm:p-7 min-h-[150px]">
        <div className="relative z-10 max-w-xl">
          <h2 className="text-[26px] sm:text-[30px] font-semibold leading-tight text-accent-ink dark:text-ink">
            {parts[0]}
            {highlight && <mark className="bg-accent text-accent-ink rounded-lg px-1.5 mx-0.5">{highlight}</mark>}
            {parts[1]}
          </h2>
          {body && <p className="text-[13px] text-ink-2 mt-2">{body}</p>}
          {action && <div className="mt-4">{action}</div>}
        </div>
        <div className="absolute inset-y-0 end-0 w-1/2 pointer-events-none hidden sm:block">{art ?? <HeroArt />}</div>
      </section>
    </Rise>
  );
}

function HeroArt() {
  return (
    <svg viewBox="0 0 300 160" className="absolute end-0 h-full w-auto opacity-90" aria-hidden>
      <motion.g animate={{ y: [0, -6, 0] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}>
        <polygon points="210,20 262,50 262,110 210,140 158,110 158,50" fill="rgb(var(--brand))" opacity=".9" />
        <polygon points="210,42 243,61 243,99 210,118 177,99 177,61" fill="rgb(var(--accent))" />
        <path d="M196 80l10 10 20-24" stroke="rgb(var(--brand-strong))" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </motion.g>
      <motion.circle cx="120" cy="40" r="10" fill="rgb(var(--brand-mid))" animate={{ y: [0, 8, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.rect x="100" y="110" width="34" height="34" rx="10" fill="rgb(var(--night))" opacity=".85" animate={{ rotate: [0, 8, 0] }} transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }} />
    </svg>
  );
}

/* ═══ Brief card — "three things need you today" (ref 15) ═══ */

export function BriefCard({
  lang, lines, chips, onAsk, title,
}: { lang: Lang; lines: React.ReactNode; chips?: { label: string; href?: string; onClick?: () => void }[]; onAsk?: () => void; title?: string }) {
  return (
    <Rise className="h-full">
      <Card className="h-full flex flex-col">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <motion.span className="grid place-items-center size-9 rounded-full bg-gradient-to-br from-accent to-brand-mid text-accent-ink"
              animate={{ rotate: [0, 8, -6, 0] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}>
              <Sparkles className="size-4" />
            </motion.span>
            <div>
              <div className="text-[13px] font-semibold">{title ?? (lang === 'ar' ? 'موجز نسق' : 'Nasaq brief')}</div>
              <div className="text-[11px] text-ink-3">{new Date().toLocaleTimeString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
          </div>
          {onAsk && <Button variant="secondary" size="sm" onClick={onAsk}>{lang === 'ar' ? 'اسأل نسق' : 'Ask Nasaq'}</Button>}
        </div>
        <div className="text-[19px] sm:text-[21px] leading-[1.55] font-medium text-ink flex-1">{lines}</div>
        {chips && chips.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-5">
            {chips.map(c => c.href
              ? <Link key={c.label} href={c.href} className="h-8 px-3 rounded-full border border-line text-[12px] text-ink-2 hover:border-brand hover:text-brand transition-colors inline-flex items-center">{c.label}</Link>
              : <button key={c.label} type="button" onClick={c.onClick} className="h-8 px-3 rounded-full border border-line text-[12px] text-ink-2 hover:border-brand hover:text-brand transition-colors">{c.label}</button>)}
          </div>
        )}
      </Card>
    </Rise>
  );
}

/* ═══ Approval card — "Needs your approval" (ref 15) ═══ */

export function ApprovalCard({
  lang, items, total, href,
}: { lang: Lang; items: { id: string; title: string; meta?: string; href: string; tag?: string }[]; total: number; href?: string }) {
  const first = items[0];
  return (
    <Rise className="h-full">
      <Card className="h-full flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold">
            {lang === 'ar' ? 'بانتظار موافقتك' : 'Needs your approval'}
            <span className="num grid place-items-center min-w-6 h-6 px-1.5 rounded-full bg-accent text-accent-ink text-[11px]">{total}</span>
          </div>
          {href && <Link href={href} className="text-[12px] text-ink-3 hover:text-ink">{lang === 'ar' ? 'الكل' : 'View all'}</Link>}
        </div>
        {first ? (
          <>
            <div className="rounded-inner bg-surface-2 p-4 flex-1">
              <div className="flex items-start gap-3">
                <span className="grid place-items-center size-9 rounded-xl bg-violet/12 text-violet shrink-0"><CheckCircle2 className="size-4" /></span>
                <div className="min-w-0">
                  <div className="font-medium truncate">{first.title}</div>
                  {first.meta && <div className="text-[11.5px] text-ink-3 mt-0.5">{first.meta}</div>}
                </div>
              </div>
              {first.tag && <div className="mt-3"><Chip tone="violet" size="xs">{first.tag}</Chip></div>}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <Button variant="dark" href={first.href}>{lang === 'ar' ? 'مراجعة' : 'Review'}</Button>
              <Button variant="secondary" href={href ?? first.href}>{lang === 'ar' ? 'فتح القائمة' : 'Open list'}</Button>
            </div>
            {items.length > 1 && <div className="text-[11.5px] text-ink-3 mt-3 truncate">+{items.length - 1} · {items.slice(1, 3).map(i => i.title).join(' · ')}</div>}
          </>
        ) : (
          <div className="flex-1 grid place-items-center text-center text-[13px] text-ink-3 py-6">
            <div><CheckCircle2 className="size-7 mx-auto mb-2 text-ok" />{lang === 'ar' ? 'لا شيء بانتظارك' : 'All caught up'}</div>
          </div>
        )}
      </Card>
    </Rise>
  );
}

/* ═══ Glow tile — gradient KPI with dot-matrix number (ref 15) ═══ */

export function GlowTile({ label, value, suffix, status, tone = 'green', href }: { label: string; value: number; suffix?: string; status?: string; tone?: 'green' | 'orange'; href?: string }) {
  const bg = tone === 'green'
    ? 'bg-[radial-gradient(120%_100%_at_0%_100%,rgb(var(--accent)),rgb(var(--brand-mid))_55%,rgb(var(--brand))_100%)]'
    : 'bg-[radial-gradient(120%_100%_at_0%_100%,#ffd6a8,#f39b4b_55%,#e2622c_100%)]';
  return (
    <Rise className="h-full">
      <Card href={href} pad={false} className={cn('h-full p-5 text-white border-0 flex flex-col', bg)}>
        <div className="flex items-center justify-between">
          <span className="h-6 px-2.5 rounded-full bg-white/25 backdrop-blur text-[11.5px] inline-flex items-center">{label}</span>
          {href && <CornerArrow dark />}
        </div>
        <div className="flex-1 grid place-items-center py-4">
          <span className="num text-[64px] leading-none font-semibold tracking-tight [text-shadow:0_2px_12px_rgb(0_0_0/.15)]" style={{ WebkitTextStroke: '0' }}>
            <CountUp value={value} />{suffix && <span className="text-3xl opacity-80">{suffix}</span>}
          </span>
        </div>
        {status && <div className="flex items-center justify-between text-[11.5px]"><span className="h-6 px-2.5 rounded-full bg-white text-night inline-flex items-center">{status}</span></div>}
        <div className="mt-3 flex gap-[3px] h-3 items-end opacity-70">{Array.from({ length: 36 }).map((_, i) => <span key={i} className={cn('flex-1 bg-white rounded-full', i % 4 === 0 ? 'h-3' : 'h-1.5')} />)}</div>
      </Card>
    </Rise>
  );
}

/* ═══ Agenda — today's schedule with colored bar, current = lime (ref 10) ═══ */

export interface AgendaItem { id: string; time: string; sub?: string; title: string; meta?: string; color?: string; current?: boolean; href?: string; right?: React.ReactNode }

export function Agenda({ items, lang }: { items: AgendaItem[]; lang: Lang }) {
  if (!items.length) return <div className="text-[13px] text-ink-3 py-6 text-center">{lang === 'ar' ? 'لا توجد استحقاقات قريبة' : 'Nothing due soon'}</div>;
  return (
    <ul className="space-y-2">
      {items.map((it, i) => {
        const inner = (
          <motion.div
            initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, ease: EASE, delay: i * 0.05 }}
            className={cn('flex items-center gap-3 rounded-2xl px-3.5 py-3 transition-colors',
              it.current ? 'bg-accent text-accent-ink' : 'bg-surface-2 hover:bg-surface-3')}>
            <div className="w-16 shrink-0">
              <div className="num text-[12.5px] font-medium">{it.time}</div>
              {it.sub && <div className={cn('text-[10.5px]', it.current ? 'text-accent-ink/70' : 'text-ink-3')}>{it.sub}</div>}
            </div>
            <span className="w-1 self-stretch rounded-full" style={{ background: it.current ? 'rgb(var(--accent-ink))' : it.color ?? 'rgb(var(--brand))' }} />
            <div className="min-w-0 flex-1">
              <div className="font-medium text-[13px] truncate">{it.title}</div>
              {it.meta && <div className={cn('text-[11.5px] truncate', it.current ? 'text-accent-ink/70' : 'text-ink-3')}>{it.meta}</div>}
            </div>
            {it.right}
          </motion.div>
        );
        return <li key={it.id}>{it.href ? <Link href={it.href}>{inner}</Link> : inner}</li>;
      })}
    </ul>
  );
}

/* ═══ Checklist / action items (refs 5, 7, 10, 15, 18) ═══ */

export interface CheckItem { id: string; title: string; done?: boolean; meta?: string; chip?: React.ReactNode; avatar?: string; href?: string; action?: React.ReactNode }

export function Checklist({ items, onToggle, dark, lang }: { items: CheckItem[]; onToggle?: (id: string, done: boolean) => void; dark?: boolean; lang: Lang }) {
  if (!items.length) return <div className={cn('text-[13px] py-6 text-center', dark ? 'text-white/60' : 'text-ink-3')}>{lang === 'ar' ? 'القائمة فارغة' : 'Nothing on the list'}</div>;
  return (
    <ul className="space-y-1">
      {items.map((it, i) => (
        <motion.li key={it.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE, delay: i * 0.04 }}
          className={cn('flex items-center gap-3 rounded-xl px-2 py-2', dark ? 'hover:bg-white/5' : 'hover:bg-surface-2')}>
          <button type="button" disabled={!onToggle} onClick={() => onToggle?.(it.id, !it.done)} aria-pressed={!!it.done}
            className={cn('grid place-items-center size-[22px] rounded-full border-2 shrink-0 transition-colors',
              it.done ? (dark ? 'bg-accent border-accent text-accent-ink' : 'bg-night border-night text-white') : (dark ? 'border-white/40' : 'border-line-strong'),
              onToggle && 'hover:border-brand')}>
            <AnimatePresence>{it.done && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={SPRING}><Check className="size-3" strokeWidth={3} /></motion.span>}</AnimatePresence>
          </button>
          <div className="min-w-0 flex-1">
            {it.href
              ? <Link href={it.href} className={cn('block text-[13px] truncate hover:underline', it.done && 'line-through opacity-50')}>{it.title}</Link>
              : <div className={cn('text-[13px] truncate', it.done && 'line-through opacity-50')}>{it.title}</div>}
            {it.meta && <div className={cn('text-[11px] truncate', dark ? 'text-white/50' : 'text-ink-3')}>{it.meta}</div>}
          </div>
          {it.chip}
          {it.avatar && <Avatar name={it.avatar} size={24} />}
          {it.action}
        </motion.li>
      ))}
    </ul>
  );
}

/* ═══ Feed — timeline with date column (ref 13) ═══ */

export interface FeedItem { id: string; when: string; whenSub?: string; icon?: React.ReactNode; title: React.ReactNode; body?: React.ReactNode; tags?: React.ReactNode; tone?: Tone }

export function Feed({ items, lang }: { items: FeedItem[]; lang: Lang }) {
  if (!items.length) return <div className="text-[13px] text-ink-3 py-6 text-center">{lang === 'ar' ? 'لا يوجد نشاط بعد' : 'No activity yet'}</div>;
  return (
    <ol className="relative">
      {items.map((it, i) => (
        <motion.li key={it.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE, delay: i * 0.04 }}
          className="relative flex gap-3 pb-4 last:pb-0">
          <div className="w-14 shrink-0 text-[11px] text-ink-3 pt-1 text-end num leading-tight">{it.when}{it.whenSub && <div>{it.whenSub}</div>}</div>
          <div className="relative flex flex-col items-center">
            <span className="grid place-items-center size-8 rounded-full bg-surface border border-line text-ink-2 z-10">{it.icon ?? <Circle className="size-3" />}</span>
            {i < items.length - 1 && <span className="flex-1 w-px bg-line mt-1" />}
          </div>
          <div className="min-w-0 flex-1 rounded-2xl bg-surface-2 px-3.5 py-2.5">
            <div className="text-[13px] font-medium">{it.title}</div>
            {it.body && <div className="text-[12px] text-ink-3 mt-0.5">{it.body}</div>}
            {it.tags && <div className="flex flex-wrap gap-1.5 mt-2">{it.tags}</div>}
          </div>
        </motion.li>
      ))}
    </ol>
  );
}

/* ═══ Journey stepper — "Stage 5 of 8" (ref 11) ═══ */

export function JourneyStepper({ steps, current, lang, caption }: { steps: { label: string; sub?: string }[]; current: number; lang: Lang; caption?: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        {caption}
        <span className="text-[12px] text-ink-3 num">{lang === 'ar' ? `المرحلة ${current + 1} من ${steps.length}` : `Stage ${current + 1} of ${steps.length}`}</span>
      </div>
      <div className="overflow-x-auto pb-1">
        <ol className="flex min-w-max">
          {steps.map((s, i) => {
            const done = i < current, now = i === current;
            return (
              <li key={i} className="flex-1 min-w-[96px] flex flex-col items-center text-center relative">
                {i > 0 && (
                  <div className="absolute top-[18px] h-0.5 bg-surface-3" style={{ insetInlineEnd: '50%', width: '100%' }}>
                    <motion.div className="h-full bg-brand" initial={reduce ? false : { width: 0 }} animate={{ width: i <= current ? '100%' : '0%' }}
                      transition={{ duration: 0.4, ease: EASE, delay: i * 0.1 }} />
                  </div>
                )}
                <motion.span
                  initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...SPRING, delay: i * 0.08 }}
                  className={cn('relative z-10 grid place-items-center size-9 rounded-full border-2',
                    done ? 'bg-brand-soft border-brand text-brand' : now ? 'bg-night border-night text-white ring-4 ring-accent/60' : 'bg-surface border-line-strong text-ink-3')}>
                  {done ? <Check className="size-4" strokeWidth={3} /> : <span className="num text-[12px]">{i + 1}</span>}
                </motion.span>
                <span className={cn('mt-2 text-[12px] font-medium px-1', !done && !now && 'text-ink-3')}>{s.label}</span>
                {s.sub && <span className="text-[10.5px] text-ink-3 px-1">{s.sub}</span>}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/* ═══ Compare slider — baseline vs current (ref 11 before/after) ═══ */

export function CompareSlider({ before, after, beforeLabel, afterLabel, height = 220 }: { before: React.ReactNode; after: React.ReactNode; beforeLabel: string; afterLabel: string; height?: number }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect(); if (!r) return;
    setPos(Math.max(5, Math.min(95, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div ref={box} dir="ltr" className="relative overflow-hidden rounded-inner select-none touch-none" style={{ height }}
      onPointerDown={e => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); move(e.clientX); }}
      onPointerMove={e => { if (e.buttons) move(e.clientX); }}>
      <div className="absolute inset-0">{after}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>{before}</div>
      <span className="absolute top-3 left-3 h-6 px-2.5 rounded-full bg-night/80 text-white text-[11px] inline-flex items-center">{beforeLabel}</span>
      <span className="absolute top-3 right-3 h-6 px-2.5 rounded-full bg-accent text-accent-ink text-[11px] inline-flex items-center">{afterLabel}</span>
      <div className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgb(0_0_0/.1)]" style={{ left: `${pos}%` }}>
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 grid place-items-center size-9 rounded-full bg-white shadow-lift text-night cursor-ew-resize">
          <ChevronsLeftRight className="size-4" />
        </span>
      </div>
      <input type="range" min={5} max={95} value={pos} onChange={e => setPos(Number(e.target.value))} aria-label="compare" className="absolute inset-0 opacity-0 cursor-ew-resize" />
    </div>
  );
}

/* ═══ Entity map — org units sized by their projects, attention callouts (refs 2, 14, 16) ═══ */

export interface MapNode { id: string; label: string; weight: number; health: 'good' | 'watch' | 'bad' | 'none'; note?: string; href?: string; sub?: string }

export function EntityMap({ nodes, lang, height = 380 }: { nodes: MapNode[]; lang: Lang; height?: number }) {
  const sorted = [...nodes].sort((a, b) => b.weight - a.weight);
  const total = Math.max(1, sorted.reduce((s, n) => s + Math.max(1, n.weight), 0));
  const fill = { good: 'from-brand to-brand-mid', watch: 'from-warn/90 to-warn/60', bad: 'from-bad/90 to-bad/60', none: 'from-surface-3 to-surface-2' };
  if (!nodes.length) return <div className="grid place-items-center text-[13px] text-ink-3" style={{ height }}>{lang === 'ar' ? 'أضف جهات المنظمة لتظهر الخريطة' : 'Add organization units to see the map'}</div>;
  return (
    <div className="relative rounded-inner overflow-hidden bg-surface-2 p-2" style={{ height }}>
      <div className="h-full flex flex-wrap content-stretch gap-2">
        {sorted.map((n, i) => {
          const share = Math.max(1, n.weight) / total;
          const tile = (
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease: EASE, delay: i * 0.04 }}
              whileHover={{ scale: 1.015 }}
              className={cn('relative h-full rounded-2xl bg-gradient-to-br p-3 overflow-hidden', fill[n.health], n.health === 'none' ? 'text-ink-2' : 'text-white')}>
              <div className="absolute inset-0 opacity-30 hatch-light" />
              <div className="relative">
                <div className="text-[12.5px] font-semibold leading-tight line-clamp-2">{n.label}</div>
                {n.sub && <div className="text-[11px] opacity-80 mt-0.5">{n.sub}</div>}
              </div>
              <div className="absolute bottom-2.5 start-3 num text-2xl font-light">{n.weight}</div>
              {n.note && (
                <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.05 }}
                  className="absolute top-2 end-2 max-w-[80%] truncate rounded-full bg-white/85 text-night text-[10.5px] px-2 py-0.5 backdrop-blur shadow">
                  {n.note}
                </motion.span>
              )}
            </motion.div>
          );
          return (
            <div key={n.id} style={{ flexGrow: share * 100, flexBasis: `${Math.max(18, share * 100)}%`, minHeight: 96 }} className="min-w-[120px]">
              {n.href ? <Link href={n.href} className="block h-full">{tile}</Link> : tile}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══ Week strip — dates with the selected one expanded (refs 6, 17) ═══ */

export function WeekStrip({ days, selected, onSelect, lang, renderSelected }: { days: Date[]; selected: number; onSelect: (i: number) => void; lang: Lang; renderSelected?: (d: Date) => React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
      {days.map((d, i) => {
        const on = i === selected;
        return (
          <motion.button key={i} layout type="button" onClick={() => onSelect(i)} transition={SPRING}
            className={cn('relative shrink-0 h-14 rounded-full flex items-center justify-center gap-3 transition-colors',
              on ? 'bg-accent text-accent-ink px-5' : 'bg-surface-2 hover:bg-surface-3 w-14')}>
            <span className="flex flex-col items-center leading-none">
              <span className="num text-[18px] font-medium">{d.getDate()}</span>
              <span className="text-[10px] mt-1 opacity-70">{d.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'short' })}</span>
            </span>
            {on && renderSelected && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[11.5px] text-start">{renderSelected(d)}</motion.span>}
          </motion.button>
        );
      })}
    </div>
  );
}

/* ═══ Master–detail (ref 4) ═══ */

export function MasterDetail({ list, detail, hasSelection }: { list: React.ReactNode; detail: React.ReactNode; hasSelection: boolean }) {
  return (
    <div className="grid lg:grid-cols-[minmax(300px,380px)_1fr] gap-4 items-start">
      <div className={cn(hasSelection && 'hidden lg:block')}>{list}</div>
      <AnimatePresence mode="wait">
        <motion.div key={hasSelection ? 'd' : 'e'} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}
          className={cn(!hasSelection && 'hidden lg:block', 'min-w-0 lg:sticky lg:top-24')}>
          {detail}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Dark selectable list for master-detail (ref 4) */
export function DarkList<T>({ items, selected, onSelect, render, rowKey }: { items: T[]; selected?: string | null; onSelect: (k: string) => void; render: (t: T, on: boolean) => React.ReactNode; rowKey: (t: T) => string }) {
  return (
    <div className="rounded-card bg-night p-2 space-y-1 max-h-[70vh] overflow-y-auto">
      {items.map((t, i) => {
        const k = rowKey(t); const on = k === selected;
        return (
          <motion.button key={k} type="button" onClick={() => onSelect(k)}
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE, delay: Math.min(i, 10) * 0.03 }}
            className={cn('relative w-full text-start rounded-2xl px-3.5 py-3 transition-colors', on ? 'text-white' : 'text-white/75 hover:bg-white/5')}>
            {on && <motion.span layoutId="darklist-on" transition={SPRING} className="absolute inset-0 rounded-2xl bg-gradient-to-l from-violet/80 to-brand/80 rtl:bg-gradient-to-r" />}
            <span className="relative block">{render(t, on)}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

/** Dashed "Add item" tile (ref 4) */
export function AddTile({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick}
      className={cn('group flex flex-col items-center justify-center gap-2 rounded-inner border-2 border-dashed border-line-strong text-ink-3 hover:border-brand hover:text-brand hover:bg-brand-soft/40 transition-colors min-h-[96px] p-4', className)}>
      <span className="grid place-items-center size-9 rounded-full bg-surface border border-line group-hover:border-brand transition-transform group-hover:rotate-90 duration-300"><Plus className="size-4" /></span>
      <span className="text-[12.5px] font-medium">{label}</span>
    </button>
  );
}

/* ═══ Quick actions — round buttons (ref 3) ═══ */

export function QuickActions({ items }: { items: { label: string; icon: React.ReactNode; href?: string; onClick?: () => void; primary?: boolean }[] }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0,1fr))` }}>
      {items.map((it, i) => {
        const inner = (
          <motion.span whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}
            className={cn('flex flex-col items-center gap-1.5 rounded-2xl py-3 text-[11.5px] transition-colors', it.primary ? 'bg-accent text-accent-ink' : 'bg-surface-2 hover:bg-surface-3 text-ink-2')}>
            <span className="grid place-items-center size-9 rounded-full bg-surface/70">{it.icon}</span>
            <span className="truncate max-w-full px-1">{it.label}</span>
          </motion.span>
        );
        return it.href ? <Link key={i} href={it.href}>{inner}</Link> : <button key={i} type="button" onClick={it.onClick}>{inner}</button>;
      })}
    </div>
  );
}

/* ═══ Budget card with hide/show amounts (ref 3) ═══ */

export function BudgetCard({ lang, budget, spent, format, footer }: { lang: Lang; budget: number; spent: number; format: (n: number) => string; footer?: React.ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const pct = budget > 0 ? Math.round((spent / budget) * 100) : 0;
  const mask = '••••••';
  return (
    <Rise className="h-full">
      <Card className="h-full flex flex-col">
        <div className="flex items-center justify-between">
          <Chip tone="neutral">SAR</Chip>
          <span className="flex -space-x-1.5 rtl:space-x-reverse"><span className="size-5 rounded-full bg-brand" /><span className="size-5 rounded-full bg-accent mix-blend-multiply" /></span>
        </div>
        <div className="mt-5 text-[12.5px] text-ink-3">{lang === 'ar' ? 'إجمالي ميزانية المحفظة' : 'Portfolio budget'}</div>
        <div className="flex items-center gap-2 mt-1">
          <span className="num text-[34px] font-light tracking-tight">{hidden ? mask : <CountUp value={budget} format={format} />}</span>
          <button type="button" onClick={() => setHidden(h => !h)} className="grid place-items-center size-8 rounded-full hover:bg-surface-3 text-ink-3" aria-label={hidden ? 'show' : 'hide'}>
            {hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>
        </div>
        <div className="flex justify-between text-[11.5px] mt-auto pt-4">
          <div><div className="text-ink-3">{lang === 'ar' ? 'المصروف' : 'Spent'}</div><div className="num font-medium mt-0.5">{hidden ? mask : format(spent)}</div></div>
          <div className="text-end"><div className="text-ink-3">{lang === 'ar' ? 'نسبة الصرف' : 'Burn'}</div><div className="num font-medium mt-0.5">{pct}%</div></div>
        </div>
        {footer && <div className="mt-4">{footer}</div>}
      </Card>
    </Rise>
  );
}

/* ═══ Next-up card — upcoming meeting/gate (refs 1, 10) ═══ */

export function NextUpCard({ lang, eyebrow, title, when, people, actions }: { lang: Lang; eyebrow: string; title: string; when?: string; people?: string[]; actions?: React.ReactNode }) {
  return (
    <Rise className="h-full">
      <section className="relative h-full overflow-hidden rounded-card p-5 bg-[radial-gradient(130%_120%_at_100%_0%,rgb(var(--accent)/.55),transparent_55%),linear-gradient(135deg,rgb(var(--surface)),rgb(var(--brand-soft)))] border border-line/70 shadow-card flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-surface/80 border border-line text-[11.5px] text-ink-2">
            <span className="size-1.5 rounded-full bg-ok animate-pulse" />{eyebrow}
          </span>
        </div>
        <h3 className="text-[22px] font-semibold leading-snug mt-4">{title}</h3>
        {when && <div className="text-[12.5px] text-ink-2 mt-1 num">{when}</div>}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-auto pt-5">
          {people && people.length > 0 ? <AvatarStack names={people} /> : <span className="text-[11.5px] text-ink-3">{lang === 'ar' ? 'لا يوجد أعضاء مسجّلون' : 'No members listed'}</span>}
          {actions}
        </div>
      </section>
    </Rise>
  );
}

/* ═══ Agent card — Nasaq agents working on projects (ref 15) ═══ */

export function AgentCard({ name, status, sub, tone = 'ok', href }: { name: string; status: string; sub?: string; tone?: 'ok' | 'violet' | 'warn'; href?: string }) {
  const dot = { ok: 'bg-ok', violet: 'bg-violet', warn: 'bg-warn' }[tone];
  const body = (
    <motion.div whileHover={{ y: -2 }} className="rounded-inner bg-surface-2 hover:bg-surface-3 transition-colors p-3.5 h-full">
      <span className="grid place-items-center size-9 rounded-xl bg-gradient-to-br from-brand to-brand-mid text-white mb-6"><Sparkles className="size-4" /></span>
      <span className="inline-flex items-center gap-1.5 h-5 px-2 rounded-full bg-surface text-[10.5px] text-ink-2 border border-line"><span className={cn('size-1.5 rounded-full', dot)} />{status}</span>
      <div className="font-medium text-[13px] mt-2 truncate">{name}</div>
      {sub && <div className="text-[11px] text-ink-3 truncate">{sub}</div>}
    </motion.div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

/* ═══ Summary tile — colored counter tiles (ref 13) ═══ */

export function SummaryTile({ label, value, sub, color, href }: { label: string; value: number; sub?: string; color: string; href?: string }) {
  const body = (
    <motion.div whileHover={{ y: -3 }} transition={SPRING} className="relative rounded-2xl p-4 h-full min-h-[120px] flex flex-col" style={{ background: color }}>
      <div className="text-[13.5px] font-semibold text-night leading-tight pe-8">{label}</div>
      <CornerArrow className="absolute top-3 end-3 size-7 bg-white/60 border-white/40" />
      <div className="mt-auto flex items-end justify-between">
        {sub && <span className="text-[10.5px] text-night/70">{sub}</span>}
        <span className="num grid place-items-center size-10 rounded-full bg-white/60 text-[15px] font-medium text-night"><CountUp value={value} /></span>
      </div>
    </motion.div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

/* ═══ Ring pill — index with a ring inside a pill (ref 14) ═══ */

export function RingPill({ value, title, sub, dark, href }: { value: number; title: string; sub?: string; dark?: boolean; href?: string }) {
  const body = (
    <motion.div whileHover={{ x: -2 }} className={cn('flex items-center gap-3 rounded-full p-2 pe-5 h-full', dark ? 'bg-night text-white' : 'bg-brand-soft')}>
      <Ring value={value} size={52} stroke={6} color={dark ? 'rgb(var(--warn))' : 'rgb(var(--brand))'} track={dark ? 'rgb(255 255 255 / .12)' : 'rgb(var(--surface))'}>
        <span className="num text-[12px] font-medium">{Math.round(value)}</span>
      </Ring>
      <div className="min-w-0">
        <div className="font-semibold text-[13.5px] truncate">{title}</div>
        {sub && <div className={cn('text-[11.5px] truncate', dark ? 'text-white/60' : 'text-ink-3')}>{sub}</div>}
      </div>
    </motion.div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/* ═══ Person progress card (ref 6) ═══ */

export function PersonProgress({ name, role, title, value, right }: { name: string; role?: string; title: string; value: number; right?: React.ReactNode }) {
  return (
    <div className="rounded-card bg-surface border border-line p-4">
      <div className="flex items-center gap-3">
        <Avatar name={name} size={40} />
        <div className="min-w-0 flex-1"><div className="font-semibold text-[13.5px] truncate">{name}</div>{role && <div className="text-[11.5px] text-ink-3">{role}</div>}</div>
        {right}
      </div>
      <div className="flex items-end justify-between mt-4">
        <div className="text-[13px] font-medium truncate">{title}</div>
        <div className="num text-2xl font-light">{Math.round(value)}%</div>
      </div>
      <div className="h-6 mt-2 rounded-full bg-surface-2 border border-line p-0.5 overflow-hidden">
        <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(8, value)}%` }} transition={{ duration: 0.9, ease: EASE }}
          className="h-full rounded-full bg-night text-white text-[10.5px] num grid place-items-center">{Math.round(value)}%</motion.div>
      </div>
    </div>
  );
}

/* ═══ Ask bar — "Ask Nasaq anything" (ref 10) ═══ */

export function AskBar({ lang, suggestions, onAsk }: { lang: Lang; suggestions?: string[]; onAsk: (q: string) => void }) {
  const [q, setQ] = useState('');
  return (
    <div className="rounded-card bg-gradient-to-br from-info/10 via-surface to-accent/20 border border-line/70 p-3">
      {suggestions && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {suggestions.map(s => <button key={s} type="button" onClick={() => onAsk(s)} className="h-7 px-3 rounded-full bg-surface/80 border border-line text-[11.5px] text-ink-2 hover:border-brand hover:text-brand transition-colors">{s}</button>)}
        </div>
      )}
      <form onSubmit={e => { e.preventDefault(); if (q.trim()) onAsk(q.trim()); }} className="flex items-center gap-2 rounded-full bg-surface border border-line ps-4 pe-1.5 h-12">
        <Sparkles className="size-4 text-brand shrink-0" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={lang === 'ar' ? 'اسأل نسق عن أي مشروع أو عميل أو صفحة…' : 'Ask Nasaq about any project, client or page…'}
          className="flex-1 min-w-0 bg-transparent outline-none text-[13px] placeholder:text-ink-3" />
        <button type="submit" className="grid place-items-center size-9 rounded-full bg-accent text-accent-ink hover:brightness-95 transition" aria-label="ask"><ArrowUp className="size-4" /></button>
      </form>
    </div>
  );
}

/* ═══ Card stack — dark checklist with stacked cards behind (ref 5) ═══ */

export function StackCard({ children, title, badge }: { children: React.ReactNode; title: string; badge?: React.ReactNode }) {
  return (
    <div className="relative pt-4">
      <div className="absolute inset-x-6 top-0 h-8 rounded-t-card bg-ink-3/40" />
      <div className="absolute inset-x-3 top-2 h-8 rounded-t-card bg-ink-3/70" />
      <div className="relative rounded-card bg-night text-white p-5 shadow-lift">
        <div className="flex items-center justify-between mb-3"><h3 className="font-semibold">{title}</h3>{badge}</div>
        {children}
      </div>
    </div>
  );
}
