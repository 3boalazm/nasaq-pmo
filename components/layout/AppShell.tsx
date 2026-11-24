'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import type { Locale, UserRole } from '@/lib/types';

// ─── Protected Route HOC ────────────────────────────
interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: UserRole[];
}

export function ProtectedRoute({ children, requiredRoles }: ProtectedRouteProps) {
  const { user, profile, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
    if (!isLoading && user && profile && requiredRoles?.length) {
      if (!requiredRoles.includes(profile.role)) {
        router.replace('/dashboard');
      }
    }
  }, [user, profile, isLoading, requiredRoles, router]);

  if (isLoading) return <PageLoading />;
  if (!user) return null;

  return <>{children}</>;
}

// ─── App Shell ──────────────────────────────────────
interface AppShellProps {
  children: React.ReactNode;
  pageTitle: { ar: string; en: string };
  requiredRoles?: UserRole[];
}

export function AppShell({ children, pageTitle, requiredRoles }: AppShellProps) {
  const [locale, setLocale] = useState<Locale>('ar');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Persist locale
  useEffect(() => {
    const saved = localStorage.getItem('pmo_locale') as Locale;
    if (saved) setLocale(saved);
  }, []);

  const handleLocaleChange = (l: Locale) => {
    setLocale(l);
    localStorage.setItem('pmo_locale', l);
    document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = l;
  };

  useEffect(() => {
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <ProtectedRoute requiredRoles={requiredRoles}>
      <div className={`app-shell ${collapsed ? 'collapsed' : ''}`}>
        {/* Mobile overlay */}
        {mobileOpen && (
          <div
            onClick={() => setMobileOpen(false)}
            style={{
              position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)',
              zIndex: 45, display: 'none',
            }}
          />
        )}

        <Sidebar
          locale={locale}
          collapsed={collapsed}
          onCollapse={() => setCollapsed(c => !c)}
        />

        <TopBar
          locale={locale}
          onLocaleChange={handleLocaleChange}
          pageTitle={pageTitle}
          onMenuToggle={() => setMobileOpen(o => !o)}
        />

        <main className="main-content animate-fade-in">
          {children}
        </main>
      </div>
    </ProtectedRoute>
  );
}

// ─── Loading States ──────────────────────────────────
export function PageLoading() {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: 'var(--color-bg)',
      flexDirection: 'column', gap: 16,
    }}>
      <div style={{
        width: 48, height: 48, borderRadius: 12,
        background: 'linear-gradient(135deg, #c9983a, #e8b84c)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'pulseSoft 1.5s ease-in-out infinite',
      }}>
        <svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2}>
          <path d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      </div>
      <div style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>
        جاري التحميل...
      </div>
    </div>
  );
}

// ─── Skeleton Card ───────────────────────────────────
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="card" style={{ padding: 20 }}>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton" style={{
          height: i === 0 ? 20 : 14,
          marginBottom: 10,
          width: i === 0 ? '60%' : `${40 + Math.random() * 50}%`,
        }} />
      ))}
    </div>
  );
}
