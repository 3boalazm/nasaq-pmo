'use client';

/**
 * ⌘K / Ctrl+K palette: pages from the nav plus the org's projects and clients.
 * Data is loaded the first time it opens.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { Search, FolderKanban, Building2, CornerDownLeft, ArrowUpDown } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { fetchProjects } from '@/lib/services/pmoServices';
import { getClients } from '@/lib/services/clientService';
import { cn, motion, AnimatePresence, EASE, Kbd, tx } from '@/components/nq';
import { visibleNav } from './nav';

interface Row { id: string; group: string; label: string; sub?: string; href: string; icon: React.ReactNode; hay: string }

const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

export function CommandPalette() {
  const router = useRouter();
  const { profile, locale } = useAuth();
  const isAr = locale === 'ar';
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const [data, setData] = useState<Row[] | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(o => !o); }
    };
    const onOpen = (e: Event) => { setQ((e as CustomEvent<string>).detail || ''); setOpen(true); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('nq:palette', onOpen);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('nq:palette', onOpen); };
  }, []);

  useEffect(() => {
    if (!open || data || !profile?.orgId) return;
    const orgId = profile.orgId;
    Promise.allSettled([fetchProjects(orgId), getClients(orgId)]).then(([p, c]) => {
      const rows: Row[] = [];
      if (p.status === 'fulfilled') for (const x of p.value) {
        const label = tx(x.name, locale);
        rows.push({ id: 'p' + x.id, group: 'projects', label, sub: x.ref, href: `/projects/${x.id}`, icon: <FolderKanban className="size-4" />, hay: norm(`${x.name?.ar} ${x.name?.en} ${x.ref}`) });
      }
      if (c.status === 'fulfilled') for (const x of c.value) {
        rows.push({ id: 'c' + x.id, group: 'clients', label: tx(x.name, locale), href: `/clients/${x.id}`, icon: <Building2 className="size-4" />, hay: norm(`${x.name?.ar} ${x.name?.en}`) });
      }
      setData(rows);
    });
  }, [open, data, profile?.orgId, locale]);

  const pages: Row[] = useMemo(() => visibleNav(profile?.role).flatMap(s => s.items.map(i => ({
    id: 'n' + i.href, group: 'pages', label: isAr ? i.ar : i.en, sub: isAr ? s.ar : s.en, href: i.href,
    icon: <i.icon className="size-4" />, hay: norm(`${i.ar} ${i.en} ${i.keywords ?? ''} ${s.ar} ${s.en}`),
  }))), [profile?.role, isAr]);

  const results = useMemo(() => {
    const n = norm(q.trim());
    const all = [...pages, ...(data ?? [])];
    const hit = n ? all.filter(r => n.split(/\s+/).every(t => r.hay.includes(t))) : pages;
    return hit.slice(0, 40);
  }, [q, pages, data]);

  useEffect(() => { setIdx(0); }, [q, open]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${idx}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [idx]);

  const go = (r?: Row) => { if (!r) return; setOpen(false); router.push(r.href); };
  const groups: Record<string, string> = isAr
    ? { pages: 'الصفحات', projects: 'المشاريع', clients: 'العملاء' }
    : { pages: 'Pages', projects: 'Projects', clients: 'Clients' };

  let lastGroup = '';
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-[90] bg-night/40 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div
                initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.98 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="fixed z-[91] top-[12vh] inset-x-3 mx-auto max-w-[620px] rounded-card bg-surface border border-line shadow-pop overflow-hidden outline-none">
                <Dialog.Title className="sr-only">{isAr ? 'بحث' : 'Search'}</Dialog.Title>
                <div className="flex items-center gap-3 px-5 h-16 border-b border-line">
                  <Search className="size-5 text-ink-3" />
                  <input autoFocus value={q} onChange={e => setQ(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(results.length - 1, i + 1)); }
                      if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(0, i - 1)); }
                      if (e.key === 'Enter') { e.preventDefault(); go(results[idx]); }
                    }}
                    placeholder={isAr ? 'اكتب اسم مشروع أو عميل أو صفحة…' : 'Type a project, client or page…'}
                    className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-ink-3" />
                  <Kbd>Esc</Kbd>
                </div>
                <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
                  {results.length === 0 && <div className="py-10 text-center text-[13px] text-ink-3">{data ? (isAr ? 'لا توجد نتائج' : 'No results') : (isAr ? 'جارٍ التحميل…' : 'Loading…')}</div>}
                  {results.map((r, i) => {
                    const head = r.group !== lastGroup ? groups[r.group] : null;
                    lastGroup = r.group;
                    return (
                      <React.Fragment key={r.id}>
                        {head && <div className="px-3 pt-3 pb-1.5 text-[11px] text-ink-3">{head}</div>}
                        <button type="button" data-i={i} onMouseMove={() => setIdx(i)} onClick={() => go(r)}
                          className={cn('relative w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-start transition-colors', i === idx ? 'text-ink' : 'text-ink-2')}>
                          {i === idx && <motion.span layoutId="pal-hi" transition={{ type: 'spring', stiffness: 500, damping: 38 }} className="absolute inset-0 rounded-2xl bg-surface-2 border border-line" />}
                          <span className={cn('relative grid place-items-center size-9 rounded-xl', i === idx ? 'bg-accent text-accent-ink' : 'bg-surface-2')}>{r.icon}</span>
                          <span className="relative flex-1 min-w-0">
                            <span className="block text-[13.5px] truncate">{r.label}</span>
                            {r.sub && <span className="block text-[11px] text-ink-3 truncate">{r.sub}</span>}
                          </span>
                          {i === idx && <CornerDownLeft className="relative size-4 text-ink-3" />}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="flex items-center gap-4 px-5 h-10 border-t border-line text-[11px] text-ink-3">
                  <span className="inline-flex items-center gap-1.5"><ArrowUpDown className="size-3.5" />{isAr ? 'تنقّل' : 'Navigate'}</span>
                  <span className="inline-flex items-center gap-1.5"><CornerDownLeft className="size-3.5" />{isAr ? 'فتح' : 'Open'}</span>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
