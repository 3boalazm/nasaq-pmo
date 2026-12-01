'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpLeft, ArrowUpRight, Loader2, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { cn } from './cn';
import { motion, Rise, SPRING } from './motion';

/* ═══ Card ═══════════════════════════════════════════════════════════════
   tone: default (white) · feature (brand texture, ref 1) · night (dark, refs 1/5/9)
         accent (lime, ref 6) · soft (inner tile) · outline
   ═════════════════════════════════════════════════════════════════════ */

export type CardTone = 'default' | 'feature' | 'night' | 'accent' | 'soft' | 'outline';

const toneClass: Record<CardTone, string> = {
  default: 'bg-surface border border-line/70 shadow-card',
  feature: 'texture-brand text-white shadow-lift',
  night:   'texture-night text-white shadow-lift',
  accent:  'bg-accent text-accent-ink shadow-card',
  soft:    'bg-surface-2 border border-line/60',
  outline: 'bg-transparent border border-dashed border-line-strong',
};

export function Card({
  tone = 'default', className, children, href, onClick, interactive, as, pad = true, ...rest
}: {
  tone?: CardTone; className?: string; children: React.ReactNode; href?: string;
  onClick?: () => void; interactive?: boolean; as?: 'section' | 'div' | 'article'; pad?: boolean;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'onClick'>) {
  const lift = interactive || href || onClick;
  const cls = cn(
    'relative rounded-card overflow-hidden',
    pad && 'p-5',
    toneClass[tone],
    lift && 'group transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-lift cursor-pointer',
    className,
  );
  if (href) return <Link href={href} className={cn(cls, 'block')}>{children}</Link>;
  const Comp = as ?? 'div';
  return <Comp className={cls} onClick={onClick} {...rest}>{children}</Comp>;
}

/** Card inside a <Stagger>, so it rises with its siblings */
export function RCard(props: React.ComponentProps<typeof Card>) {
  return <Rise className={cn('min-w-0', props.style ? '' : '')}><Card {...props} /></Rise>;
}

export function CardHead({
  title, subtitle, action, className, icon,
}: { title: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 mb-4', className)}>
      <div className="min-w-0 flex items-start gap-2.5">
        {icon && <span className="mt-0.5 shrink-0 opacity-80">{icon}</span>}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-tight truncate">{title}</h3>
          {subtitle && <p className="text-xs mt-1 opacity-60 leading-snug">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
}

/** Round ↗ button on the corner of a card (refs 1, 6, 12) */
export function CornerArrow({ dark, className }: { dark?: boolean; className?: string }) {
  return (
    <span className={cn(
      'grid place-items-center size-8 rounded-full border transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:rotate-[-8deg]',
      dark ? 'border-white/30 bg-white/10 text-white' : 'border-line-strong bg-surface text-ink',
      className,
    )}>
      <ArrowUpLeft className="size-4 rtl:block ltr:hidden" />
      <ArrowUpRight className="size-4 rtl:hidden ltr:block" />
    </span>
  );
}

/* ═══ Button ═════════════════════════════════════════════════════════════ */

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'dark' | 'accent' | 'danger' | 'dashed';
type BtnSize = 'sm' | 'md' | 'lg';

const btnVariant: Record<BtnVariant, string> = {
  primary:   'bg-brand text-white hover:bg-brand-strong shadow-[0_6px_16px_-8px_rgb(var(--brand)/.8)] dark:text-ink-inverse',
  secondary: 'bg-surface text-ink border border-line-strong hover:border-brand/50 hover:bg-surface-2',
  ghost:     'bg-transparent text-ink-2 hover:bg-surface-3 hover:text-ink',
  dark:      'bg-night text-white hover:bg-night-2',
  accent:    'bg-accent text-accent-ink hover:brightness-95',
  danger:    'bg-bad/10 text-bad hover:bg-bad/15',
  dashed:    'bg-transparent text-ink-2 border border-dashed border-line-strong hover:border-brand hover:text-brand',
};
const btnSize: Record<BtnSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-[13px] gap-2',
  lg: 'h-12 px-6 text-sm gap-2',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant; size?: BtnSize; icon?: React.ReactNode; loading?: boolean; href?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, loading, className, children, href, disabled, ...rest }, ref,
) {
  const cls = cn(
    'inline-flex items-center justify-center rounded-full font-medium whitespace-nowrap select-none',
    'transition-[background,color,border,transform,box-shadow,filter] duration-200 active:scale-[.97]',
    'disabled:opacity-50 disabled:pointer-events-none',
    btnVariant[variant], btnSize[size], className,
  );
  const inner = (
    <>
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </>
  );
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  return <button ref={ref} className={cls} disabled={disabled || loading} {...rest}>{inner}</button>;
});

export function IconButton({
  label, children, className, dot, href, variant = 'secondary', ...rest
}: { label: string; children: React.ReactNode; dot?: boolean | number; href?: string; variant?: 'secondary' | 'ghost' | 'dark' }
  & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls = cn(
    'relative grid place-items-center size-10 rounded-full transition-colors duration-200 shrink-0',
    variant === 'secondary' && 'bg-surface border border-line text-ink-2 hover:text-ink hover:border-line-strong',
    variant === 'ghost' && 'text-ink-2 hover:bg-surface-3 hover:text-ink',
    variant === 'dark' && 'bg-white/10 text-white hover:bg-white/20',
    className,
  );
  const badge = dot ? (
    typeof dot === 'number'
      ? <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-bad text-white text-[10px] font-semibold grid place-items-center num">{dot > 99 ? '99+' : dot}</span>
      : <span className="absolute top-2 end-2.5 size-2 rounded-full bg-bad ring-2 ring-surface" />
  ) : null;
  if (href) return <Link href={href} aria-label={label} title={label} className={cls}>{children}{badge}</Link>;
  return <button type="button" aria-label={label} title={label} className={cls} {...rest}>{children}{badge}</button>;
}

/* ═══ Chip / status ═══════════════════════════════════════════════════════ */

export type Tone = 'neutral' | 'brand' | 'ok' | 'warn' | 'bad' | 'info' | 'violet' | 'accent' | 'dark';

const chipTone: Record<Tone, string> = {
  neutral: 'bg-surface-3 text-ink-2',
  brand:   'bg-brand-soft text-brand dark:text-brand-strong',
  ok:      'bg-ok/12 text-ok',
  warn:    'bg-warn/14 text-warn',
  bad:     'bg-bad/12 text-bad',
  info:    'bg-info/12 text-info',
  violet:  'bg-violet/12 text-violet',
  accent:  'bg-accent text-accent-ink',
  dark:    'bg-night text-white',
};

export function Chip({
  tone = 'neutral', children, className, dot, size = 'sm', icon,
}: { tone?: Tone; children: React.ReactNode; className?: string; dot?: boolean; size?: 'xs' | 'sm'; icon?: React.ReactNode }) {
  return (
    <span className={cn(
      'inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap',
      size === 'xs' ? 'h-5 px-2 text-[10.5px]' : 'h-6 px-2.5 text-[11.5px]',
      chipTone[tone], className,
    )}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {icon}
      {children}
    </span>
  );
}

/** "+12% from last month" (refs 1, 7, 10) */
export function Delta({ value, suffix, invert, className, onDark }: { value: number; suffix?: React.ReactNode; invert?: boolean; className?: string; onDark?: boolean }) {
  const good = invert ? value < 0 : value > 0;
  const flat = value === 0;
  const Icon = flat ? Minus : value > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[11.5px]', onDark ? 'text-white/75' : 'text-ink-3', className)}>
      <span className={cn(
        'inline-flex items-center gap-0.5 h-5 px-1.5 rounded-md num font-medium',
        flat ? (onDark ? 'bg-white/15 text-white' : 'bg-surface-3 text-ink-2')
          : good ? (onDark ? 'bg-accent text-accent-ink' : 'bg-ok/12 text-ok')
          : (onDark ? 'bg-white/15 text-white' : 'bg-bad/12 text-bad'),
      )}>
        <Icon className="size-3" />{Math.abs(value)}%
      </span>
      {suffix}
    </span>
  );
}

/* ═══ Avatar ═════════════════════════════════════════════════════════════ */

const avatarHues = ['#1C5B3E', '#3A70D6', '#7C5CDC', '#D6922A', '#D64438', '#1F965C', '#0F1F18'];
function hueFor(s: string) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return avatarHues[h % avatarHues.length]; }

export function Avatar({ name, size = 32, className, ring }: { name?: string; size?: number; className?: string; ring?: boolean }) {
  const n = (name || '?').trim();
  const initials = n.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  return (
    <span
      title={n}
      className={cn('inline-grid place-items-center rounded-full text-white font-semibold shrink-0 select-none', ring && 'ring-2 ring-surface', className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(140deg, ${hueFor(n)}, ${hueFor(n + 'x')})` }}
    >
      {initials}
    </span>
  );
}

/** Overlapping avatars + "+6" (ref 12) */
export function AvatarStack({ names, max = 4, size = 30 }: { names: string[]; max?: number; size?: number }) {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return (
    <div className="flex items-center -space-x-2 rtl:space-x-reverse">
      {shown.map((n, i) => <Avatar key={n + i} name={n} size={size} ring />)}
      {rest > 0 && (
        <span className="inline-grid place-items-center rounded-full bg-night text-white text-[11px] font-semibold ring-2 ring-surface num" style={{ width: size, height: size }}>
          +{rest}
        </span>
      )}
    </div>
  );
}

/* ═══ Misc ═══════════════════════════════════════════════════════════════ */

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-line my-4', className)} />;
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn('inline-flex items-center h-5 px-1.5 rounded-md border border-line-strong bg-surface-2 text-[10.5px] text-ink-3 font-num', className)}>{children}</kbd>;
}

/** Small colored square with an icon (ref 17) */
export function IconTile({ children, tone = 'brand', className, size = 40 }: { children: React.ReactNode; tone?: Tone; className?: string; size?: number }) {
  return (
    <span className={cn('grid place-items-center rounded-2xl shrink-0', chipTone[tone], className)} style={{ width: size, height: size }}>
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-5 animate-spin text-ink-3', className)} />;
}

export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn('relative inline-flex size-2', className)}>
      <motion.span
        className="absolute inset-0 rounded-full bg-ok"
        animate={{ scale: [1, 2.2], opacity: [0.6, 0] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
      />
      <span className="relative size-2 rounded-full bg-ok" />
    </span>
  );
}

export { SPRING };
