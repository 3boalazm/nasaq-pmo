'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, Menu, Moon, Sun, Bell, Inbox, PackageCheck, Gavel, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { cn, motion, AnimatePresence, EASE, Kbd, IconButton, Avatar } from '@/components/nq';
import { useTheme, openPalette, type ShellCounts } from './useShellData';

export function TopBar({ onMenu, counts }: { onMenu: () => void; counts: ShellCounts | null }) {
  const { profile, locale, setLocale } = useAuth();
  const isAr = locale === 'ar';
  const [theme, setTheme] = useTheme();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const total = counts ? counts.requests + counts.deliverables + counts.decisions : 0;

  return (
    <header data-shell-top className={cn('sticky top-0 z-40 transition-[background,box-shadow,backdrop-filter] duration-300', scrolled && 'bg-bg/75 backdrop-blur-xl shadow-[0_1px_0_rgb(var(--line))]')}>
      <div className="flex items-center gap-2 sm:gap-3 h-[72px] px-4 sm:px-6">
        <IconButton label={isAr ? 'القائمة' : 'Menu'} onClick={onMenu} className="lg:hidden"><Menu className="size-4" /></IconButton>

        {/* search (refs 1, 13, 18) */}
        <button type="button" onClick={() => openPalette()}
          className="group flex items-center gap-2.5 h-11 min-w-0 flex-1 md:flex-none md:w-full max-w-[420px] rounded-full bg-surface border border-line ps-4 pe-2 text-[13px] text-ink-3 hover:border-line-strong transition-colors">
          <Search className="size-4 shrink-0" />
          <span className="flex-1 text-start truncate">{isAr ? 'ابحث عن مشروع، عميل، أو صفحة…' : 'Search projects, clients, pages…'}</span>
          <span className="hidden sm:flex items-center gap-1"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
        </button>

        <div className="hidden md:block flex-1" />

        {/* integration pill (ref 13) */}
        <span className="hidden xl:inline-flex items-center gap-2 h-10 ps-3 pe-4 rounded-full bg-surface border border-line text-[12px] text-ink-2">
          <span className="grid place-items-center size-6 rounded-full bg-night text-accent"><Sparkles className="size-3.5" /></span>
          {isAr ? 'محرك نسق' : 'Nasaq engine'}
        </span>

        <IconButton label={isAr ? 'تغيير اللغة' : 'Switch language'} onClick={() => setLocale(isAr ? 'en' : 'ar')}>
          <span className="text-[11px] font-semibold">{isAr ? 'EN' : 'ع'}</span>
        </IconButton>
        <IconButton label={theme === 'dark' ? (isAr ? 'الوضع الفاتح' : 'Light mode') : (isAr ? 'الوضع الداكن' : 'Dark mode')} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.25 }}>
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </motion.span>
          </AnimatePresence>
        </IconButton>

        <BellMenu isAr={isAr} counts={counts} total={total} />

        {profile && (
          <div className="hidden md:flex items-center gap-2.5 ps-2">
            <Avatar name={profile.displayName || profile.email} size={40} />
            <div className="leading-tight max-w-[180px]">
              <div className="text-[13px] font-semibold truncate">{profile.displayName}</div>
              <div className="text-[11px] text-ink-3 truncate" dir="ltr">{profile.email}</div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

function BellMenu({ isAr, counts, total }: { isAr: boolean; counts: ShellCounts | null; total: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const rows = [
    { href: '/deliverables', icon: PackageCheck, ar: 'تسليمات بانتظار المراجعة', en: 'Deliverables awaiting review', n: counts?.deliverables ?? 0 },
    { href: '/requests', icon: Inbox, ar: 'طلبات بانتظار القرار', en: 'Requests awaiting a decision', n: counts?.requests ?? 0 },
    { href: '/decisions', icon: Gavel, ar: 'قرارات معلقة', en: 'Pending decisions', n: counts?.decisions ?? 0 },
  ];
  return (
    <div ref={ref} className="relative">
      <IconButton label={isAr ? 'المعلّق' : 'Pending'} dot={total || undefined} onClick={() => setOpen(o => !o)}><Bell className="size-4" /></IconButton>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="absolute end-0 top-12 w-[300px] rounded-card bg-surface border border-line shadow-pop p-2 z-50 origin-top">
            <div className="px-3 py-2 text-[12px] text-ink-3">{isAr ? 'بانتظار إجرائك' : 'Waiting on you'}</div>
            {rows.map(r => (
              <Link key={r.href} href={r.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-surface-2 transition-colors">
                <span className="grid place-items-center size-9 rounded-xl bg-surface-2 text-ink-2"><r.icon className="size-4" /></span>
                <span className="flex-1 text-[13px]">{isAr ? r.ar : r.en}</span>
                <span className={cn('num min-w-6 h-6 px-1.5 rounded-full grid place-items-center text-[11px]', r.n ? 'bg-accent text-accent-ink' : 'bg-surface-3 text-ink-3')}>{r.n}</span>
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
