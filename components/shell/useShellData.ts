'use client';

/**
 * Live counters for the nav badges and the bell, plus the theme switch.
 * Counts use single-field status queries (no composite index) and are cached
 * for a minute across page changes, since every page mounts its own shell.
 */

import { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';

export interface ShellCounts { requests: number; deliverables: number; decisions: number }

let cache: { orgId: string; at: number; counts: ShellCounts } | null = null;

async function countWhere(path: string, status: string[]): Promise<number> {
  const snap = await getDocs(query(collection(db, path), where('status', 'in', status)));
  return snap.docs.filter(d => d.data().isDeleted !== true).length;
}

export function useShellCounts(orgId: string | undefined): ShellCounts | null {
  const [counts, setCounts] = useState<ShellCounts | null>(cache && cache.orgId === orgId ? cache.counts : null);
  useEffect(() => {
    if (!orgId) return;
    if (cache && cache.orgId === orgId && Date.now() - cache.at < 60_000) { setCounts(cache.counts); return; }
    let alive = true;
    Promise.allSettled([
      countWhere(COLLECTIONS.projectRequests(orgId), ['submitted', 'under_review']),
      countWhere(COLLECTIONS.deliverables(orgId), ['ready_for_review', 'under_client_review']),
      countWhere(COLLECTIONS.decisions(orgId), ['pending']),
    ]).then(([r, d, c]) => {
      const v = (x: PromiseSettledResult<number>) => (x.status === 'fulfilled' ? x.value : 0);
      const next = { requests: v(r), deliverables: v(d), decisions: v(c) };
      cache = { orgId, at: Date.now(), counts: next };
      if (alive) setCounts(next);
    });
    return () => { alive = false; };
  }, [orgId]);
  return counts;
}

export type Theme = 'light' | 'dark';

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>('light');
  useEffect(() => {
    setThemeState(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  }, []);
  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('nq_theme', t); } catch { /* storage blocked */ }
  }, []);
  return [theme, setTheme];
}

/** Opens the command palette from anywhere (e.g. the dashboard's ask bar) */
export function openPalette(q = '') {
  window.dispatchEvent(new CustomEvent('nq:palette', { detail: q }));
}
