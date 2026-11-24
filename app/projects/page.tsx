'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { getProjects } from '@/lib/services/projectService';
import { getClients } from '@/lib/services/clientService';
import type { Project, ProjectStatus, Client, RAGStatus, ProjectClassification } from '@/lib/types';
import { AppShell } from '@/components/layout/AppShell';
import { getProjectClassification } from '@/lib/utils/projectClassification';
import ProjectClassificationBadge from '@/components/projects/ProjectClassificationBadge';

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_META: Record<string, { ar: string; en: string; bg: string; color: string }> = {
  planned:   { ar: 'مخطط',        en: 'Planned',   bg: '#f1f5f9', color: '#475569' },
  active:    { ar: 'نشط',          en: 'Active',    bg: '#dcfce7', color: '#15803d' },
  on_hold:   { ar: 'في الانتظار', en: 'On Hold',   bg: '#fef3c7', color: '#92400e' },
  delayed:   { ar: 'متأخر',        en: 'Delayed',   bg: '#fee2e2', color: '#dc2626' },
  completed: { ar: 'مكتمل',        en: 'Completed', bg: '#dbeafe', color: '#1d4ed8' },
  cancelled: { ar: 'ملغى',         en: 'Cancelled', bg: '#f1f5f9', color: '#94a3b8' },
};

const RAG_META: Record<RAGStatus, { bg: string; color: string; ar: string; en: string; dot: string }> = {
  green: { bg: '#dcfce7', color: '#15803d', ar: 'جيد',             en: 'Good',     dot: '🟢' },
  amber: { bg: '#fef3c7', color: '#92400e', ar: 'يحتاج انتباهاً', en: 'At Risk',  dot: '🟡' },
  red:   { bg: '#fee2e2', color: '#dc2626', ar: 'حرج',             en: 'Critical', dot: '🔴' },
};

const STATUS_FILTER_OPTIONS: { value: 'all' | ProjectStatus; ar: string; en: string }[] = [
  { value: 'all',       ar: 'كل الحالات',    en: 'All Statuses' },
  { value: 'active',    ar: 'نشط',            en: 'Active'       },
  { value: 'planned',   ar: 'مخطط',           en: 'Planned'      },
  { value: 'delayed',   ar: 'متأخر',           en: 'Delayed'      },
  { value: 'on_hold',   ar: 'في الانتظار',   en: 'On Hold'      },
  { value: 'completed', ar: 'مكتمل',           en: 'Completed'    },
];

const RAG_FILTER_OPTIONS: { value: 'all' | RAGStatus; ar: string; en: string; dot: string }[] = [
  { value: 'all',   ar: 'كل الصحة',         en: 'All Health', dot: '⚪' },
  { value: 'green', ar: 'جيد',               en: 'Good',       dot: '🟢' },
  { value: 'amber', ar: 'يحتاج انتباهاً',  en: 'At Risk',    dot: '🟡' },
  { value: 'red',   ar: 'حرج',               en: 'Critical',   dot: '🔴' },
];

// Sprint 1J — Classification filter options (replaces contextFilter)
// Uses getProjectClassification() which safely handles old + new records
const CLASSIFICATION_FILTER_OPTIONS: { value: 'all' | ProjectClassification; ar: string; en: string; icon: string }[] = [
  { value: 'all',                ar: 'كل الأنواع',      en: 'All Types',          icon: '📂' },
  { value: 'client_engagement',  ar: 'تنفيذ جهة',       en: 'Client Engagement',  icon: '⚙️' },
  { value: 'portfolio_project',  ar: 'محفظة مشاريع',   en: 'Portfolio Projects', icon: '📁' },
  { value: 'internal_initiative',ar: 'مبادرات داخلية',  en: 'Internal Initiatives',icon: '🔧' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getName(v: string | { ar: string; en: string } | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

function formatDate(d: unknown, isAr: boolean): string {
  if (!d) return '—';
  try {
    const date = (d as { toDate?: () => Date }).toDate ? (d as { toDate: () => Date }).toDate() : new Date(d as string);
    return date.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch { return '—'; }
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProjectsPage() {
  const router = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const isAr = locale === 'ar';
  const dir  = isAr ? 'rtl' : 'ltr';

  const [projects, setProjects] = useState<Project[]>([]);
  const [clients,  setClients]  = useState<Client[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');

  // Filters
  const [search,               setSearch]               = useState('');
  const [statusFilter,         setStatusFilter]         = useState<'all' | ProjectStatus>('all');
  const [ragFilter,            setRagFilter]            = useState<'all' | RAGStatus>('all');
  const [clientFilter,         setClientFilter]         = useState<string>('all');
  // Sprint 1J: classificationFilter replaces contextFilter
  // Uses getProjectClassification() → backward-compatible with old projectContext records
  const [classificationFilter, setClassificationFilter] = useState<'all' | ProjectClassification>('all');

  const load = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError('');
    try {
      const [p, c] = await Promise.all([
        getProjects(profile.orgId),
        getClients(profile.orgId),
      ]);
      setProjects(p);
      setClients(c);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (!isLoading && user && profile) load();
  }, [isLoading, user, profile, load]);

  // ── Client lookup map ──────────────────────────────────────────────────────

  const clientMap = Object.fromEntries(clients.map(c => [c.id, c]));

  // ── Filtering ──────────────────────────────────────────────────────────────
  // Classification filter uses getProjectClassification() which derives from
  // project.classification (Sprint 1E) OR project.projectContext (Sprint 1C)
  // Old records without either field fall back to 'client_engagement' (display only).

  const filtered = projects.filter(p => {
    if (p.status === 'cancelled') return false;

    // Text search
    const q = search.trim().toLowerCase();
    if (q) {
      const name  = getName(p.name, isAr).toLowerCase();
      const cName = getName(clientMap[p.clientId ?? '']?.name, isAr).toLowerCase();
      if (!name.includes(q) && !cName.includes(q)) return false;
    }

    if (statusFilter         !== 'all' && p.status                               !== statusFilter)         return false;
    if (ragFilter            !== 'all' && (p.ragStatus ?? 'green')               !== ragFilter)            return false;
    if (clientFilter         !== 'all' && p.clientId                             !== clientFilter)         return false;
    if (classificationFilter !== 'all' && getProjectClassification(p)            !== classificationFilter) return false;

    return true;
  });

  const activeFilters = [
    search.trim(),
    statusFilter         !== 'all',
    ragFilter            !== 'all',
    clientFilter         !== 'all',
    classificationFilter !== 'all',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setRagFilter('all');
    setClientFilter('all');
    setClassificationFilter('all');
  };

  // ── Stats ──────────────────────────────────────────────────────────────────

  const redCount    = projects.filter(p => p.ragStatus === 'red'   && p.status !== 'cancelled').length;
  const amberCount  = projects.filter(p => p.ragStatus === 'amber' && p.status !== 'cancelled').length;
  const activeCount = projects.filter(p => p.status   === 'active').length;

  // Sprint 1J: classification counts from derived classification (handles old records)
  const engagementCount  = projects.filter(p => getProjectClassification(p) === 'client_engagement'   && p.status !== 'cancelled').length;
  const portfolioCount   = projects.filter(p => getProjectClassification(p) === 'portfolio_project'   && p.status !== 'cancelled').length;
  const initiativeCount  = projects.filter(p => getProjectClassification(p) === 'internal_initiative' && p.status !== 'cancelled').length;

  if (isLoading || loading) return <Spinner isAr={isAr} />;

  return (
    <AppShell pageTitle={{ ar: 'المشاريع', en: 'Projects' }}>
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: 1200, margin: '0 auto' }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-navy)' }}>
            {isAr ? 'المشاريع' : 'Projects'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            {isAr ? `${activeCount} مشروع نشط` : `${activeCount} active project(s)`}
            {redCount > 0 && (
              <span style={{ color: '#dc2626', marginInlineStart: 8, fontWeight: 600 }}>
                · {redCount} 🔴
              </span>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => router.push('/projects/import')} style={btnSec}>
            {isAr ? '📥 استيراد' : '📥 Import'}
          </button>
          <button onClick={() => router.push('/projects/new')} style={btnPri}>
            {isAr ? '+ مشروع جديد' : '+ New Project'}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div style={{ ...card, borderColor: '#fca5a5', background: '#fef2f2', padding: 16, marginBottom: 16, fontSize: 13, color: '#dc2626' }}>
          {error}
          <button onClick={load} style={{ marginInlineStart: 12, ...btnSec, padding: '3px 10px', fontSize: 11 }}>
            {isAr ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {/* ── Sprint 1J: Classification quick-filter tabs ── */}
      {projects.length > 0 && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
          {CLASSIFICATION_FILTER_OPTIONS.map(opt => {
            const active = classificationFilter === opt.value;
            const count  = opt.value === 'all'
              ? projects.filter(p => p.status !== 'cancelled').length
              : opt.value === 'client_engagement'  ? engagementCount
              : opt.value === 'portfolio_project'  ? portfolioCount
              : initiativeCount;

            return (
              <button
                key={opt.value}
                onClick={() => setClassificationFilter(opt.value)}
                style={{
                  padding: '6px 14px', fontSize: 12, fontWeight: active ? 700 : 500,
                  borderRadius: 20, cursor: 'pointer',
                  border: `1.5px solid ${active ? 'var(--color-navy, #0f1f3d)' : 'var(--color-border, #e2e8f0)'}`,
                  background: active ? 'var(--color-navy, #0f1f3d)' : '#fff',
                  color: active ? '#fff' : '#475569',
                  display: 'flex', alignItems: 'center', gap: 5, transition: 'all 0.15s',
                }}
              >
                <span>{opt.icon}</span>
                <span>{isAr ? opt.ar : opt.en}</span>
                <span style={{
                  fontSize: 10, padding: '1px 5px', borderRadius: 10,
                  background: active ? 'rgba(255,255,255,0.2)' : '#f1f5f9',
                  color: active ? '#fff' : '#64748b', fontWeight: 700,
                }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filters row */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>

        {/* Search */}
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
          <span style={{
            position: 'absolute', [isAr ? 'right' : 'left']: 10, top: '50%',
            transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none',
          }}>🔍</span>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder={isAr ? 'بحث بالاسم أو العميل...' : 'Search by name or client...'}
            style={{ ...inputSt, paddingInlineStart: 32 }} />
        </div>

        {/* Status */}
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
          style={{ ...inputSt, minWidth: 130, flex: '0 0 auto' }}>
          {STATUS_FILTER_OPTIONS.map(s => (
            <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>
          ))}
        </select>

        {/* RAG */}
        <select value={ragFilter} onChange={e => setRagFilter(e.target.value as 'all' | RAGStatus)}
          style={{ ...inputSt, minWidth: 130, flex: '0 0 auto' }}>
          {RAG_FILTER_OPTIONS.map(r => (
            <option key={r.value} value={r.value}>{r.dot} {isAr ? r.ar : r.en}</option>
          ))}
        </select>

        {/* Client */}
        {clients.length > 0 && (
          <select value={clientFilter} onChange={e => setClientFilter(e.target.value)}
            style={{ ...inputSt, minWidth: 160, flex: '0 0 auto' }}>
            <option value="all">{isAr ? 'كل العملاء' : 'All Clients'}</option>
            {clients.map(c => (
              <option key={c.id} value={c.id}>{getName(c.name, isAr)}</option>
            ))}
          </select>
        )}

        {/* Clear */}
        {activeFilters > 0 && (
          <button onClick={clearFilters} style={{ ...btnSec, padding: '7px 12px', fontSize: 12 }}>
            {isAr ? `مسح (${activeFilters})` : `Clear (${activeFilters})`}
          </button>
        )}
      </div>

      {/* Summary chips */}
      {projects.length > 0 && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
          <Chip label={isAr ? 'الإجمالي' : 'Total'}   value={filtered.length}  color="#0f1f3d" />
          <Chip label={isAr ? 'نشط' : 'Active'}       value={filtered.filter(p => p.status === 'active').length} color="#15803d" />
          <Chip label={isAr ? 'جيد 🟢' : 'Good 🟢'}   value={filtered.filter(p => (p.ragStatus ?? 'green') === 'green').length} color="#15803d" />
          {amberCount > 0 && <Chip label={isAr ? 'يحتاج انتباهاً 🟡' : 'At Risk 🟡'} value={filtered.filter(p => p.ragStatus === 'amber').length} color="#d97706" />}
          {redCount   > 0 && <Chip label={isAr ? 'حرج 🔴' : 'Critical 🔴'} value={filtered.filter(p => p.ragStatus === 'red').length}   color="#dc2626" />}
        </div>
      )}

      {/* Empty — no projects at all */}
      {projects.length === 0 && !loading && (
        <div style={{ textAlign: 'center', padding: '64px 20px' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📋</div>
          <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'لا توجد مشاريع بعد' : 'No projects yet'}
          </h3>
          <p style={{ margin: '0 0 24px', color: '#64748b', maxWidth: 400, marginInline: 'auto', lineHeight: 1.6 }}>
            {isAr
              ? 'كل مشروع يجب أن يرتبط بعميل وهدف — ابدأ من ملف العميل أو اضغط على إنشاء مشروع'
              : 'Every project must link to a client and goal — start from a client profile or click New Project'}
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button onClick={() => router.push('/projects/new')} style={btnPri}>
              {isAr ? '+ مشروع جديد' : '+ New Project'}
            </button>
            <button onClick={() => router.push('/clients')} style={btnSec}>
              {isAr ? 'الذهاب للعملاء' : 'Go to Clients'}
            </button>
          </div>
        </div>
      )}

      {/* No filter results */}
      {projects.length > 0 && filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94a3b8' }}>
          <p>{isAr ? 'لا نتائج مطابقة للفلاتر المحددة' : 'No projects match the selected filters'}</p>
          <button onClick={clearFilters} style={{ ...btnSec, marginTop: 8 }}>
            {isAr ? 'مسح الفلاتر' : 'Clear filters'}
          </button>
        </div>
      )}

      {/* ── Project list ── */}
      {filtered.length > 0 && (
        <div style={{ display: 'grid', gap: 12 }}>
          {filtered.map(p => {
            const client  = clientMap[p.clientId ?? ''];
            const rag     = RAG_META[p.ragStatus ?? 'green'];
            const sm      = STATUS_META[p.status] ?? STATUS_META.planned;
            const pct     = p.progressPercentage ?? p.completionPercentage ?? 0;
            const noGoals = !p.linkedGoalIds || p.linkedGoalIds.length === 0;

            return (
              <div key={p.id} onClick={() => router.push(`/projects/${p.id}`)}
                style={{ ...card, cursor: 'pointer', transition: 'box-shadow 0.15s' }}
                onMouseEnter={e => e.currentTarget.style.boxShadow = '0 4px 16px rgba(15,31,61,0.1)'}
                onMouseLeave={e => e.currentTarget.style.boxShadow = '0 1px 4px rgba(15,31,61,0.06)'}
              >
                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>

                  {/* RAG circle */}
                  <div style={{
                    width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
                    background: rag.bg, border: `2px solid ${rag.color}40`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 18, marginTop: 2,
                  }}>
                    {rag.dot}
                  </div>

                  {/* Main content */}
                  <div style={{ flex: 1, minWidth: 0 }}>

                    {/* Row 1: ref + name + status + classification badge */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>
                        {p.ref}
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--color-navy)' }}>
                        {getName(p.name, isAr)}
                      </span>
                      {/* Status badge */}
                      <span style={{
                        fontSize: 10, padding: '2px 8px', borderRadius: 20,
                        fontWeight: 600, background: sm.bg, color: sm.color,
                      }}>
                        {isAr ? sm.ar : sm.en}
                      </span>
                      {/* Sprint 1J: classification badge — replaces old inline context badges */}
                      <ProjectClassificationBadge
                        project={p}
                        lang={isAr ? 'ar' : 'en'}
                        size="xs"
                      />
                    </div>

                    {/* Row 2: client + goals + dates */}
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#64748b', marginBottom: 8, flexWrap: 'wrap' }}>
                      {client && (
                        <span>🏢 {getName(client.name, isAr)}</span>
                      )}
                      {!noGoals ? (
                        <span style={{ color: '#15803d' }}>
                          🎯 {p.linkedGoalIds!.length} {isAr ? 'هدف مرتبط' : 'linked goal(s)'}
                        </span>
                      ) : (
                        <span style={{ color: '#d97706' }}>
                          ⚠️ {isAr ? 'لا يوجد هدف مرتبط' : 'No linked goal'}
                        </span>
                      )}
                      {p.startDate && (
                        <span>📅 {formatDate(p.startDate, isAr)} → {formatDate(p.endDate, isAr)}</span>
                      )}
                    </div>

                    {/* Row 3: Progress bar */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#94a3b8', marginBottom: 3 }}>
                        <span>{isAr ? 'التقدم' : 'Progress'}</span>
                        <span style={{
                          fontWeight: 600,
                          color: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                        }}>
                          {pct}%
                        </span>
                      </div>
                      <div style={{ height: 5, background: '#e2e8f4', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', borderRadius: 3, transition: 'width 0.3s',
                          background: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                          width: `${pct}%`,
                        }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* RAG reason if red */}
                {p.ragStatus === 'red' && p.ragReason && (
                  <div style={{
                    marginTop: 10, padding: '5px 10px', background: '#fee2e2',
                    borderRadius: 6, fontSize: 11, color: '#dc2626',
                  }}>
                    ⚠️ {p.ragReason}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
    </AppShell>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Chip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 7, padding: '5px 12px',
      borderRadius: 8, fontSize: 13, background: '#fff', border: '1px solid var(--color-border)',
    }}>
      <span style={{ fontWeight: 700, color }}>{value}</span>
      <span style={{ color: '#64748b' }}>{label}</span>
    </div>
  );
}

function Spinner({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <span style={{ color: '#94a3b8', fontSize: 14 }}>{isAr ? 'جار التحميل...' : 'Loading...'}</span>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const card: React.CSSProperties = {
  background:   'var(--color-bg-card, #fff)',
  border:       '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 12, padding: 16,
  boxShadow:    '0 1px 4px rgba(15,31,61,0.06)',
};

const inputSt: React.CSSProperties = {
  width: '100%', padding: '8px 11px', fontSize: 13,
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 8, background: '#fff', color: 'var(--color-navy, #0f1f3d)',
  outline: 'none', boxSizing: 'border-box',
};

const btnPri: React.CSSProperties = {
  padding: '8px 18px', fontSize: 13, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};

const btnSec: React.CSSProperties = {
  padding: '8px 18px', fontSize: 13, fontWeight: 500,
  background: 'transparent', color: 'var(--color-navy, #0f1f3d)',
  border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 8, cursor: 'pointer',
};
