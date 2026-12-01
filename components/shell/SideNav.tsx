'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, PanelRightClose, PanelLeftClose, LogOut, Bell, LifeBuoy, Settings2, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { cn, motion, AnimatePresence, LayoutGroup, SPRING, Avatar, ROLE, LiveDot } from '@/components/nq';
import { visibleNav, isActive, type NavSection } from './nav';
import type { ShellCounts } from './useShellData';

function Logo({ small }: { small?: boolean }) {
  return (
    <svg viewBox="0 0 40 40" width={small ? 30 : 34} height={small ? 30 : 34} aria-hidden>
      <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="rgb(var(--brand))" />
      <polygon points="20,9 30,15 30,25 20,31 10,25 10,15" fill="rgb(var(--accent))" />
      <path d="M15.5 20.5l3 3 6-7" stroke="rgb(var(--brand-strong))" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function SideNav({
  collapsed, onToggle, counts, mobileOpen, onMobileClose,
}: { collapsed: boolean; onToggle: () => void; counts: ShellCounts | null; mobileOpen: boolean; onMobileClose: () => void }) {
  const pathname = usePathname() ?? '';
  const { profile, locale, logout } = useAuth();
  const isAr = locale === 'ar';
  const sections = visibleNav(profile?.role);
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try { setClosed(JSON.parse(localStorage.getItem('nq_nav_closed') || '{}')); } catch { /* ignore */ }
  }, []);
  const toggleSection = (id: string) => setClosed(c => {
    const n = { ...c, [id]: !c[id] };
    try { localStorage.setItem('nq_nav_closed', JSON.stringify(n)); } catch { /* ignore */ }
    return n;
  });

  const rail = collapsed && !mobileOpen;
  const total = counts ? counts.requests + counts.deliverables + counts.decisions : 0;

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div key="scrim" className="fixed inset-0 z-[60] bg-night/40 backdrop-blur-[2px] lg:hidden"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onMobileClose} />
        )}
      </AnimatePresence>

      <aside
        data-shell-nav
        className={cn(
          'fixed z-[61] top-3 bottom-3 start-3 flex flex-col rounded-card transition-[width,transform,background] duration-300 ease-out',
          rail ? 'w-[var(--nav-w-rail)] texture-night text-white' : 'w-[var(--nav-w)] bg-surface border border-line/70 shadow-card',
          'max-lg:w-[var(--nav-w)] max-lg:bg-surface max-lg:text-ink max-lg:[background-image:none]',
          mobileOpen ? 'max-lg:translate-x-0' : 'max-lg:ltr:-translate-x-[110%] max-lg:rtl:translate-x-[110%]',
        )}
      >
        {/* brand */}
        <div className={cn('flex items-center gap-2.5 h-16 shrink-0', rail ? 'justify-center px-0' : 'px-4')}>
          <Logo small={rail} />
          {!rail && (
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[15px] leading-tight">{isAr ? 'نسق PMO' : 'Nasaq PMO'}</div>
              <div className="text-[10.5px] text-ink-3">{isAr ? 'من الهدف إلى الأثر' : 'Strategy to impact'}</div>
            </div>
          )}
          {!rail && (
            <button type="button" onClick={onToggle} className="hidden lg:grid place-items-center size-8 rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink transition-colors" aria-label={isAr ? 'طي القائمة' : 'Collapse'}>
              {isAr ? <PanelRightClose className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>
          )}
        </div>

        {rail && (
          <button type="button" onClick={onToggle} className="mx-auto mb-2 grid place-items-center size-9 rounded-full bg-white/10 hover:bg-white/20 transition-colors" aria-label={isAr ? 'فتح القائمة' : 'Expand'}>
            {isAr ? <PanelLeftClose className="size-4" /> : <PanelRightClose className="size-4" />}
          </button>
        )}

        {/* org switcher (ref 11) */}
        {!rail && profile && (
          <div className="mx-3 mb-3 flex items-center gap-2.5 rounded-2xl bg-surface-2 border border-line/70 p-2">
            <span className="grid place-items-center size-9 rounded-xl bg-night text-accent text-[13px] font-semibold uppercase">{(profile.orgId || 'N').slice(0, 1)}</span>
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold truncate">{profile.orgId === 'nasaq' ? (isAr ? 'منظمة نسق' : 'Nasaq org') : profile.orgId}</div>
              <div className="text-[10.5px] text-ink-3 truncate">{ROLE[profile.role]?.[isAr ? 'ar' : 'en'] ?? profile.role}</div>
            </div>
          </div>
        )}

        {/* sections */}
        <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden pb-3', rail ? 'px-2' : 'px-3')}>
          <LayoutGroup id="sidenav">
            {sections.map(s => (
              <Section key={s.id} s={s} rail={rail} isAr={isAr} pathname={pathname} counts={counts}
                closed={!!closed[s.id]} onToggle={() => toggleSection(s.id)} onNavigate={onMobileClose} />
            ))}
          </LayoutGroup>
        </nav>

        {/* promo (refs 1, 14) */}
        {!rail && (
          <div className="mx-3 mb-3 rounded-2xl texture-night text-white p-4 relative overflow-hidden">
            <motion.div aria-hidden className="absolute -top-10 -end-10 size-28 rounded-full bg-accent/30 blur-2xl"
              animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }} />
            <div className="relative flex items-center gap-2 text-[12px] text-white/80"><Sparkles className="size-3.5 text-accent" />{isAr ? 'محرك تنفيذ نسق' : 'Nasaq execution engine'}</div>
            <div className="relative text-[14px] font-semibold leading-snug mt-2">{isAr ? 'وكلاء نسق ينفّذون المشاريع المرتبطة' : 'Nasaq agents run linked projects'}</div>
            <Link href="/projects" onClick={onMobileClose} className="relative mt-3 flex items-center justify-center gap-2 h-9 rounded-full bg-accent text-accent-ink text-[12.5px] font-medium hover:brightness-95 transition">
              <LiveDot />{isAr ? 'عرض المشاريع' : 'Open projects'}
            </Link>
          </div>
        )}

        {/* footer (ref 13) */}
        <div className={cn('shrink-0 border-t', rail ? 'border-white/10 p-2 space-y-1' : 'border-line p-3')}>
          {!rail && (
            <div className="flex items-center justify-between mb-2.5 px-1">
              <FooterIcon href="/decisions" label={isAr ? 'المعلّق' : 'Pending'} badge={total}><Bell className="size-4" /></FooterIcon>
              <FooterIcon href="/settings" label={isAr ? 'الإعدادات' : 'Settings'}><Settings2 className="size-4" /></FooterIcon>
              <FooterIcon href="/governance" label={isAr ? 'الحوكمة' : 'Governance'}><LifeBuoy className="size-4" /></FooterIcon>
              <button type="button" onClick={() => logout()} title={isAr ? 'خروج' : 'Sign out'} aria-label={isAr ? 'خروج' : 'Sign out'}
                className="grid place-items-center size-9 rounded-full text-ink-3 hover:bg-bad/10 hover:text-bad transition-colors"><LogOut className="size-4" /></button>
            </div>
          )}
          {profile && (
            <div className={cn('flex items-center gap-2.5', rail && 'justify-center')}>
              <Avatar name={profile.displayName || profile.email} size={rail ? 36 : 34} />
              {!rail && (
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold truncate">{profile.displayName}</div>
                  <div className="text-[10.5px] text-ink-3 truncate" dir="ltr">{profile.email}</div>
                </div>
              )}
            </div>
          )}
          {rail && (
            <button type="button" onClick={() => logout()} aria-label={isAr ? 'خروج' : 'Sign out'} title={isAr ? 'خروج' : 'Sign out'}
              className="mx-auto mt-1 grid place-items-center size-9 rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors"><LogOut className="size-4" /></button>
          )}
        </div>
      </aside>
    </>
  );
}

function FooterIcon({ href, label, badge, children }: { href: string; label: string; badge?: number; children: React.ReactNode }) {
  return (
    <Link href={href} title={label} aria-label={label} className="relative grid place-items-center size-9 rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink transition-colors">
      {children}
      {!!badge && <span className="absolute -top-0.5 -end-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-bad text-white text-[9.5px] num grid place-items-center">{badge > 99 ? '99+' : badge}</span>}
    </Link>
  );
}

function Section({
  s, rail, isAr, pathname, counts, closed, onToggle, onNavigate,
}: { s: NavSection; rail: boolean; isAr: boolean; pathname: string; counts: ShellCounts | null; closed: boolean; onToggle: () => void; onNavigate: () => void }) {
  const label = isAr ? s.ar : s.en;
  const hasActive = s.items.some(i => isActive(pathname, i));
  const open = rail || !label || !closed || hasActive;
  return (
    <div className={cn(label && !rail && 'mt-4')}>
      {label && !rail && (
        <button type="button" onClick={onToggle} className="w-full flex items-center justify-between px-3 mb-1 text-[11px] font-medium text-ink-3 hover:text-ink-2 transition-colors">
          {label}
          <ChevronDown className={cn('size-3.5 transition-transform duration-300', !open && (isAr ? 'rotate-90' : '-rotate-90'))} />
        </button>
      )}
      {rail && label && <div className="h-px bg-white/10 my-2 mx-2" />}
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden space-y-0.5">
            {s.items.map(item => {
              const on = isActive(pathname, item);
              const Icon = item.icon;
              const n = item.count && counts ? counts[item.count] : 0;
              const text = isAr ? item.ar : item.en;
              return (
                <li key={item.href}>
                  <Link href={item.href} onClick={onNavigate} title={rail ? text : undefined}
                    className={cn('relative flex items-center gap-3 rounded-2xl transition-colors',
                      rail ? 'justify-center size-12 mx-auto' : 'h-10 px-3',
                      on ? (rail ? 'text-accent-ink' : 'text-white dark:text-accent-ink') : (rail ? 'text-white/60 hover:text-white hover:bg-white/10' : 'text-ink-2 hover:text-ink hover:bg-surface-2'))}>
                    {on && (
                      <motion.span layoutId="nav-active" transition={SPRING}
                        className={cn('absolute inset-0 rounded-2xl', rail ? 'bg-accent' : 'bg-brand dark:bg-accent shadow-[0_8px_20px_-10px_rgb(var(--brand))]')} />
                    )}
                    {on && !rail && <motion.span layoutId="nav-bar" transition={SPRING} className="absolute -start-3 top-2 bottom-2 w-1 rounded-e-full bg-brand dark:bg-accent" />}
                    <Icon className="relative size-[18px] shrink-0" strokeWidth={on ? 2.2 : 1.8} />
                    {!rail && <span className="relative flex-1 truncate text-[13.5px]">{text}</span>}
                    {n > 0 && !rail && (
                      <span className={cn('relative num min-w-[22px] h-[20px] px-1.5 rounded-md grid place-items-center text-[10.5px] font-semibold',
                        on ? 'bg-accent text-accent-ink' : 'bg-night text-white')}>{n > 99 ? '99+' : n}</span>
                    )}
                    {n > 0 && rail && <span className="absolute top-2 end-2 size-2 rounded-full bg-accent ring-2 ring-night" />}
                  </Link>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
