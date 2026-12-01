'use client';

/**
 * Authentication Context — Firebase Auth + Firestore User Profile
 *
 * Provides:
 * - Firebase Auth state (currentUser)
 * - Firestore UserProfile (role, orgId, locale)
 * - RBAC helpers (hasRole, canAccess)
 * - Logout with audit trail
 *
 * Usage:
 *   const { user, profile, hasRole, isLoading } = useAuth();
 */

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import type { UserProfile, UserRole } from '../types';
import { writeAuditLog } from '../firebase/service';

// ─── Types ──────────────────────────────────────────────────────────────────

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  error: string | null;

  // Auth actions
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;

  // RBAC
  hasRole: (role: UserRole) => boolean;
  hasAnyRole: (roles: UserRole[]) => boolean;
  canWrite: () => boolean;
  isAdmin: () => boolean;

  // Locale: the user's pick in this browser, else the profile's, else Arabic
  locale: 'ar' | 'en';
  setLocale: (l: 'ar' | 'en') => void;
}

// ─── Context ─────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── Provider ────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setIsLoading(false);
      }
    });
    return () => unsubAuth();
  }, []);

  // When user changes, subscribe to their Firestore profile
  useEffect(() => {
    if (!user) return;

    const profileRef = doc(db, 'users', user.uid);
    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          setProfile({ id: snap.id, ...snap.data() } as UserProfile);
        } else {
          // New user — profile will be created by Cloud Function on auth create
          setProfile(null);
        }
        setIsLoading(false);
      },
      (err) => {
        console.error('Profile subscription error:', err);
        setIsLoading(false);
      }
    );

    return () => unsubProfile();
  }, [user]);

  // ── Actions ─────────────────────────────────────────────────────────────

  const login = useCallback(async (email: string, password: string) => {
    setError(null);
    try {
      const { user: fbUser } = await signInWithEmailAndPassword(auth, email, password);
      // Audit log written via Cloud Function trigger (onUserLogin)
    } catch (err: any) {
      setError(mapAuthError(err.code));
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    if (user && profile) {
      try {
        await writeAuditLog(
          profile.orgId, user.uid, user.email ?? '',
          'logout', 'user', user.uid
        );
      } catch {/* non-blocking */}
    }
    await signOut(auth);
    setProfile(null);
  }, [user, profile]);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  }, []);

  // ── RBAC Helpers ─────────────────────────────────────────────────────────

  const hasRole = useCallback(
    (role: UserRole) => profile?.role === role,
    [profile]
  );

  const hasAnyRole = useCallback(
    (roles: UserRole[]) => profile ? roles.includes(profile.role) : false,
    [profile]
  );

  const canWrite = useCallback(
    () => hasAnyRole(['platform_admin', 'org_admin', 'pmo_director', 'project_manager']),
    [hasAnyRole]
  );

  const isAdmin = useCallback(
    () => hasAnyRole(['platform_admin', 'org_admin']),
    [hasAnyRole]
  );

  // ── Locale ───────────────────────────────────────────────────────────────

  const [localeOverride, setLocaleOverride] = useState<'ar' | 'en' | null>(null);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('pmo_locale');
      if (saved === 'ar' || saved === 'en') setLocaleOverride(saved);
    } catch { /* storage blocked */ }
  }, []);
  const locale: 'ar' | 'en' = localeOverride ?? profile?.preferredLocale ?? 'ar';
  const setLocale = useCallback((l: 'ar' | 'en') => {
    setLocaleOverride(l);
    try { localStorage.setItem('pmo_locale', l); } catch { /* storage blocked */ }
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  const value: AuthContextValue = {
    user, profile, isLoading, error,
    login, logout, resetPassword,
    hasRole, hasAnyRole, canWrite, isAdmin,
    locale, setLocale,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

// ─── Auth Error Mapping (bilingual) ──────────────────────────────────────────

function mapAuthError(code: string): string {
  const errors: Record<string, string> = {
    'auth/user-not-found': 'البريد الإلكتروني غير مسجل / Email not found',
    'auth/wrong-password': 'كلمة المرور غير صحيحة / Wrong password',
    'auth/invalid-email': 'البريد الإلكتروني غير صالح / Invalid email',
    'auth/user-disabled': 'الحساب معطّل، تواصل مع مسؤول النظام / Account disabled',
    'auth/too-many-requests': 'محاولات كثيرة جداً، انتظر قليلاً / Too many attempts',
    'auth/network-request-failed': 'خطأ في الاتصال بالشبكة / Network error',
  };
  return errors[code] ?? 'خطأ غير متوقع / Unexpected error';
}
