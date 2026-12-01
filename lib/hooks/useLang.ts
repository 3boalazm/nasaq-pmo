'use client';

import { useAuth } from '@/lib/auth/AuthContext';

export type Lang = 'ar' | 'en';

/**
 * The UI language. The auth context is the single source: it holds the
 * user's pick (saved as `pmo_locale`), else the profile's, else Arabic.
 */
export function useLang(): Lang {
  return useAuth().locale;
}

/** Returns CSS `dir` attribute value for a given language. */
export function getDir(lang: Lang): 'rtl' | 'ltr' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}
