'use client';

import { useState, useEffect } from 'react';

/* ─── Type ───────────────────────────────────────────────────────── */
export type Lang = 'ar' | 'en';

/* ─── Hook ───────────────────────────────────────────────────────── */
/**
 * Reads `pmo_locale` from localStorage (set by AppShell)
 * and reacts to cross-tab storage events.
 * Default: 'ar'
 */
export function useLang(): Lang {
  const [lang, setLang] = useState<Lang>('ar');

  useEffect(() => {
    const saved = localStorage.getItem('pmo_locale') as Lang | null;
    if (saved === 'en') setLang('en');

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'pmo_locale') {
        setLang(e.newValue === 'en' ? 'en' : 'ar');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return lang;
}

/* ─── Utility ────────────────────────────────────────────────────── */
/** Returns CSS `dir` attribute value for a given language. */
export function getDir(lang: Lang): 'rtl' | 'ltr' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}
