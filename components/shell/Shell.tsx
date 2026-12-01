'use client';

/**
 * UI v2 app shell. Same props as the old AppShell so pages only change their
 * import: <AppShell pageTitle={{ ar, en }} requiredRoles={[…]}>…</AppShell>
 */

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import type { UserRole } from '@/lib/types';
import { cn, motion, EASE } from '@/components/nq';
import { SideNav } from './SideNav';
import { TopBar } from './TopBar';
import { CommandPalette } from './CommandPalette';
import { useShellCounts } from './useShellData';

export function ProtectedRoute({ children, requiredRoles }: { children: React.ReactNode; requiredRoles?: UserRole[] }) {
  const { user, profile, isLoading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!isLoading && !user) router.replace('/login');
    if (!isLoading && user && profile && requiredRoles?.length && !requiredRoles.includes(profile.role)) router.replace('/dashboard');
  }, [user, profile, isLoading, requiredRoles, router]);
  if (isLoading) return <BootScreen />;
  if (!user) return null;
  return <>{children}</>;
}

export function AppShell({ children, pageTitle, requiredRoles, wide }: {
  children: React.ReactNode; pageTitle: { ar: string; en: string }; requiredRoles?: UserRole[]; wide?: boolean;
}) {
  const { profile, locale } = useAuth();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const counts = useShellCounts(profile?.orgId);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem('nq_nav_rail') === '1'); } catch { /* ignore */ }
  }, []);
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    document.title = `${locale === 'ar' ? pageTitle.ar : pageTitle.en} | ${locale === 'ar' ? 'نسق PMO' : 'Nasaq PMO'}`;
  }, [pageTitle.ar, pageTitle.en, locale]);

  const toggle = () => setCollapsed(c => {
    try { localStorage.setItem('nq_nav_rail', c ? '0' : '1'); } catch { /* ignore */ }
    return !c;
  });

  return (
    <ProtectedRoute requiredRoles={requiredRoles}>
      <div className="min-h-screen" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
        <SideNav collapsed={collapsed} onToggle={toggle} counts={counts} mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
        <div className={cn('transition-[padding] duration-300 ease-out', collapsed ? 'lg:ps-[calc(var(--nav-w-rail)+12px)]' : 'lg:ps-[calc(var(--nav-w)+12px)]')}>
          <TopBar onMenu={() => setMobileOpen(true)} counts={counts} />
          <motion.main
            key={pathname}
            data-shell-main
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}
            className={cn('px-4 sm:px-6 pb-16 pt-2 mx-auto', wide ? 'max-w-none' : 'max-w-[1480px]')}
          >
            {children}
          </motion.main>
        </div>
        <CommandPalette />
      </div>
    </ProtectedRoute>
  );
}

export function BootScreen() {
  return (
    <div className="min-h-screen grid place-items-center">
      <div className="flex flex-col items-center gap-4">
        <motion.svg viewBox="0 0 40 40" width={52} height={52} animate={{ rotate: [0, 60, 60, 120], scale: [1, 0.92, 1, 1] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', times: [0, 0.35, 0.6, 1] }}>
          <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="rgb(var(--brand))" />
          <polygon points="20,9 30,15 30,25 20,31 10,25 10,15" fill="rgb(var(--accent))" />
        </motion.svg>
        <div className="h-1 w-28 rounded-full bg-surface-3 overflow-hidden">
          <motion.div className="h-full w-1/2 rounded-full bg-brand" animate={{ x: ['-100%', '200%'] }} transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }} />
        </div>
      </div>
    </div>
  );
}
