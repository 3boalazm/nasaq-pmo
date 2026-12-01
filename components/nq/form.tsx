'use client';

import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X, ChevronDown } from 'lucide-react';
import { cn } from './cn';
import { motion, AnimatePresence, EASE } from './motion';

/* ═══ Inputs ═══════════════════════════════════════════════════════════ */

const field = cn(
  'w-full rounded-2xl bg-surface border border-line-strong px-4 text-[13.5px] text-ink placeholder:text-ink-3',
  'outline-none transition-[border,box-shadow] duration-200 focus:border-brand focus:ring-4 focus:ring-brand/10',
  'disabled:bg-surface-2 disabled:text-ink-3',
);

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ className, invalid, ...rest }, ref) {
    return <input ref={ref} className={cn(field, 'h-11', invalid && 'border-bad focus:border-bad focus:ring-bad/10', className)} {...rest} />;
  },
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function Textarea({ className, invalid, rows = 3, ...rest }, ref) {
    return <textarea ref={ref} rows={rows} className={cn(field, 'py-3 leading-relaxed resize-y min-h-[88px]', invalid && 'border-bad', className)} {...rest} />;
  },
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  function Select({ className, invalid, children, ...rest }, ref) {
    return (
      <div className="relative">
        <select ref={ref} className={cn(field, 'h-11 appearance-none pe-10 cursor-pointer', invalid && 'border-bad', className)} {...rest}>{children}</select>
        <ChevronDown className="absolute end-3.5 top-1/2 -translate-y-1/2 size-4 text-ink-3 pointer-events-none" />
      </div>
    );
  },
);

export function Field({
  label, hint, error, required, children, className, htmlFor, action,
}: { label: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; required?: boolean; children: React.ReactNode; className?: string; htmlFor?: string; action?: React.ReactNode }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-ink-2">
          {label}{required && <span className="text-bad ms-0.5">*</span>}
        </label>
        {action}
      </div>
      {children}
      <AnimatePresence>
        {error ? (
          <motion.p initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-[11.5px] text-bad mt-1.5">{error}</motion.p>
        ) : hint ? <p className="text-[11.5px] text-ink-3 mt-1.5">{hint}</p> : null}
      </AnimatePresence>
    </div>
  );
}

export function FormGrid({ children, cols = 2, className }: { children: React.ReactNode; cols?: 1 | 2 | 3; className?: string }) {
  return <div className={cn('grid gap-4', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'sm:grid-cols-3', className)}>{children}</div>;
}

export function FormSection({ title, subtitle, children, className, step }: { title: React.ReactNode; subtitle?: React.ReactNode; children: React.ReactNode; className?: string; step?: number }) {
  return (
    <section className={cn('rounded-card bg-surface border border-line/70 p-5 sm:p-6', className)}>
      <div className="flex items-start gap-3 mb-5">
        {step != null && <span className="num grid place-items-center size-8 rounded-full bg-accent text-accent-ink text-[13px] font-semibold shrink-0">{step}</span>}
        <div>
          <h3 className="font-semibold text-[15px]">{title}</h3>
          {subtitle && <p className="text-[12.5px] text-ink-3 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export function FormActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2 pt-5 mt-5 border-t border-line', className)}>{children}</div>;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode }) {
  return (
    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-[13px]">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-11 rounded-full transition-colors duration-300', checked ? 'bg-brand' : 'bg-surface-3 border border-line-strong')}>
        <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 34 }}
          className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow', checked ? 'end-0.5' : 'start-0.5')} />
      </button>
      {label}
    </label>
  );
}

export function Alert({ tone = 'info', children, className, icon }: { tone?: 'info' | 'ok' | 'warn' | 'bad'; children: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  const t = { info: 'bg-info/8 border-info/20 text-info', ok: 'bg-ok/8 border-ok/20 text-ok', warn: 'bg-warn/10 border-warn/25 text-warn', bad: 'bg-bad/8 border-bad/20 text-bad' }[tone];
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}
      role="status" className={cn('flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-[12.5px]', t, className)}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="flex-1 min-w-0 text-ink-2 [&_strong]:text-current">{children}</div>
    </motion.div>
  );
}

/* ═══ Modal + side sheet (Radix dialog, animated) ═══════════════════════ */

export function Modal({
  open, onOpenChange, title, subtitle, children, footer, size = 'md', side = false,
}: {
  open: boolean; onOpenChange: (v: boolean) => void; title: React.ReactNode; subtitle?: React.ReactNode;
  children: React.ReactNode; footer?: React.ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; side?: boolean;
}) {
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-[80] bg-night/40 backdrop-blur-[2px]"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                className={cn(
                  'fixed z-[81] bg-surface shadow-pop flex flex-col outline-none',
                  side
                    ? 'inset-y-2 end-2 w-[min(560px,calc(100vw-16px))] rounded-card'
                    : cn('left-1/2 top-1/2 w-[calc(100vw-24px)] max-h-[calc(100vh-40px)] rounded-card', w),
                )}
                style={side ? undefined : { x: '-50%', y: '-50%' }}
                initial={side ? { opacity: 0, x: 40 } : { opacity: 0, scale: 0.96, x: '-50%', y: '-48%' }}
                animate={side ? { opacity: 1, x: 0 } : { opacity: 1, scale: 1, x: '-50%', y: '-50%' }}
                exit={side ? { opacity: 0, x: 40 } : { opacity: 0, scale: 0.97, x: '-50%', y: '-48%' }}
                transition={{ duration: 0.32, ease: EASE }}
              >
                <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line">
                  <div className="min-w-0">
                    <Dialog.Title className="text-[17px] font-semibold">{title}</Dialog.Title>
                    {subtitle && <p className="text-[12.5px] text-ink-3 mt-0.5">{subtitle}</p>}
                  </div>
                  <Dialog.Close className="grid place-items-center size-9 rounded-full hover:bg-surface-3 text-ink-3 hover:text-ink transition-colors shrink-0" aria-label="close">
                    <X className="size-4" />
                  </Dialog.Close>
                </div>
                <div className="px-6 py-5 overflow-y-auto flex-1">{children}</div>
                {footer && <div className="px-6 py-4 border-t border-line flex flex-wrap items-center gap-2">{footer}</div>}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
