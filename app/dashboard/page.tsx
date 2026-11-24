'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { db } from '@/lib/firebase/config';
import { collection, getDocs, query, where, orderBy, limit } from 'firebase/firestore';
import type { Risk, Project } from '@/lib/types';
import { fetchRisks } from '@/lib/services/pmoServices';
import StatCard from '@/components/ui/StatCard';
import DashboardPanel from '@/components/ui/DashboardPanel';
import StatusBadge from '@/components/ui/StatusBadge';
import EmptyState from '@/components/ui/EmptyState';
import ProgressBar from '@/components/ui/ProgressBar';

/* ─── Page title ─────────────────────────────────────────────────── */
const PAGE_TITLE = { ar: 'لوحة التحكم', en: 'Dashboard' };

/* ─── Inline icons (mirrors Sidebar pattern, zero deps) ─────────── */
const Ico = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const IcoFolder  = <Ico d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />;
const IcoCheck   = <Ico d="M9 11l3 3L22 4 M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />;
const IcoAlert   = <Ico d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z M12 9v4 M12 17h.01" />;
const IcoBolt    = <Ico d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />;
const IcoLog     = <Ico d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M12 18v-6 M9 15h6" />;
const IcoChart   = <Ico d="M18 20V10 M12 20V4 M6 20v-6" />;
const IcoTarget  = <Ico d="M12 22c5.52 0 10-4.48 10-10S17.52 2 12 2 2 6.48 2 12s4.48 10 10 10zm0-6a4 4 0 100-8 4 4 0 000 8z" />;

/* ─── Status config (projects) ───────────────────────────────────── */
const PROJECT_STATUS: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  active:    { ar: 'نشط',      en: 'Active',      color: '#059669', bg: '#d1fae5' },
  planning:  { ar: 'تخطيط',    en: 'Planning',    color: '#2563eb', bg: '#dbeafe' },
  completed: { ar: 'مكتمل',    en: 'Completed',   color: '#7c3aed', bg: '#ede9fe' },
  on_hold:   { ar: 'موقوف',    en: 'On Hold',     color: '#d97706', bg: '#fef3c7' },
  delayed:   { ar: 'متأخر',    en: 'Delayed',     color: '#dc2626', bg: '#fee2e2' },
  cancelled: { ar: 'ملغي',     en: 'Cancelled',   color: '#6b7280', bg: '#f3f4f6' },
};

/* ─── Copy ───────────────────────────────────────────────────────── */
const copy = {
  ar: {
    greeting: (h: number) => h < 12 ? 'صباح الخير' : h < 17 ? 'مساء الخير' : 'مساء النور',
    subtitle:      'هنا ملخص شامل لأداء المشاريع والمخاطر والطلبات',
    kpiProjects:   'إجمالي المشاريع',
    kpiActive:     'مشاريع نشطة',
    kpiRisks:      'مخاطر مفتوحة',
    kpiCritical:   'مخاطر حرجة',
    kpiRequests:   'طلبات معلقة',
    recentTitle:   'المشاريع الأخيرة',
    recentSub:     (n: number) => `${n} مشاريع في المنظومة`,
    viewAll:       'عرض الكل',
    riskTitle:     'ملخص المخاطر',
    linksTitle:    'روابط سريعة',
    noProjects:    'لا توجد مشاريع مسجلة بعد',
    noRisks:       'لا توجد مخاطر مسجلة',
    low:           'منخفض', medium:'متوسط', high:'عالي', critical:'حرج',
    phase:         'المرحلة',
    completion:    'الإنجاز',
    loadError:     'تعذّر تحميل البيانات',
    links: [
      { label:'المشاريع',        href:'/projects',   icon: IcoFolder  },
      { label:'الخارطة الزمنية', href:'/roadmap',    icon: IcoChart   },
      { label:'المخاطر',         href:'/risks',      icon: IcoAlert   },
      { label:'القرارات',        href:'/decisions',  icon: IcoBolt    },
      { label:'الطلبات',         href:'/requests',   icon: IcoLog     },
      { label:'التقارير',        href:'/reports',    icon: IcoTarget  },
    ],
  },
  en: {
    greeting: (h: number) => h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening',
    subtitle:      'An executive summary of project performance, risks and requests',
    kpiProjects:   'Total Projects',
    kpiActive:     'Active Projects',
    kpiRisks:      'Open Risks',
    kpiCritical:   'Critical Risks',
    kpiRequests:   'Pending Requests',
    recentTitle:   'Recent Projects',
    recentSub:     (n: number) => `${n} projects in the system`,
    viewAll:       'View all',
    riskTitle:     'Risk Summary',
    linksTitle:    'Quick Links',
    noProjects:    'No projects registered yet',
    noRisks:       'No risks recorded',
    low:           'Low', medium:'Medium', high:'High', critical:'Critical',
    phase:         'Phase',
    completion:    'Completion',
    loadError:     'Failed to load data',
    links: [
      { label:'Projects',    href:'/projects',   icon: IcoFolder  },
      { label:'Roadmap',     href:'/roadmap',    icon: IcoChart   },
      { label:'Risks',       href:'/risks',      icon: IcoAlert   },
      { label:'Decisions',   href:'/decisions',  icon: IcoBolt    },
      { label:'Requests',    href:'/requests',   icon: IcoLog     },
      { label:'Reports',     href:'/reports',    icon: IcoTarget  },
    ],
  },
} as const;

/* ─── Risk severity colors ───────────────────────────────────────── */
const RISK_SEV = {
  critical: { color:'#b91c1c', bg:'#fef2f2', dot:'#ef4444' },
  high:     { color:'#c2410c', bg:'#fff7ed', dot:'#f97316' },
  medium:   { color:'#a16207', bg:'#fefce8', dot:'#eab308' },
  low:      { color:'#15803d', bg:'#f0fdf4', dot:'#22c55e' },
};

/* ─── Dashboard state ────────────────────────────────────────────── */
interface DashboardData {
  risks:          Risk[];
  projectCount:   number;
  activeCount:    number;
  recentProjects: Project[];
  requestCount:   number;
}

/* ─── Project card ───────────────────────────────────────────────── */
function ProjectRow({ project, lang }: { project: Project; lang: 'ar' | 'en' }) {
  const st    = PROJECT_STATUS[project.status ?? 'active'] ?? PROJECT_STATUS.active;
  const label = lang === 'ar' ? st.ar : st.en;
  const name  = lang === 'ar'
    ? (project.name?.ar ?? project.name?.en ?? '-')
    : (project.name?.en ?? project.name?.ar ?? '-');
  const completion = (project as unknown as { completion?: number }).completion ?? 0;

  return (
    <Link href={`/projects/${project.id}`} style={{ textDecoration: 'none' }}>
      <div style={{
        display:    'flex',
        alignItems: 'center',
        gap:        12,
        padding:    '10px 0',
        borderBottom: '1px solid var(--color-border, #f5f5f5)',
        transition: 'background 0.12s',
        cursor:     'pointer',
      }}
        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(37,99,235,0.03)')}
        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
      >
        {/* Status dot */}
        <div style={{
          width:        8,
          height:       8,
          borderRadius: '50%',
          background:   st.color,
          flexShrink:   0,
          boxShadow:    `0 0 0 2px ${st.color}28`,
        }} />

        {/* Name + progress */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontSize:     13,
            fontWeight:   600,
            color:        'var(--color-text-primary, #111)',
            overflow:     'hidden',
            textOverflow: 'ellipsis',
            whiteSpace:   'nowrap',
            textAlign:    lang === 'ar' ? 'right' : 'left',
            marginBottom: 5,
          }}>
            {name}
          </div>
          <ProgressBar value={completion} color={st.color} height={3} />
        </div>

        {/* Badge + % */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span style={{
            fontSize:   11,
            fontWeight: 800,
            color:      st.color,
            fontVariantNumeric: 'tabular-nums',
          }}>
            {completion}%
          </span>
          <StatusBadge label={label} color={st.color} bg={st.bg} size="sm" />
        </div>
      </div>
    </Link>
  );
}

/* ─── Risk level row ─────────────────────────────────────────────── */
function RiskLevelRow({ level, count, label }: { level: keyof typeof RISK_SEV; count: number; label: string }) {
  const meta = RISK_SEV[level];
  return (
    <div style={{
      display:    'flex',
      alignItems: 'center',
      gap:        10,
      padding:    '7px 0',
    }}>
      <span style={{
        width:        8,
        height:       8,
        borderRadius: '50%',
        background:   meta.dot,
        flexShrink:   0,
      }} />
      <span style={{
        flex:       1,
        fontSize:   13,
        fontWeight: 600,
        color:      'var(--color-text-secondary, #374151)',
      }}>
        {label}
      </span>
      <span style={{
        fontSize:     12,
        fontWeight:   800,
        color:        meta.color,
        background:   meta.bg,
        borderRadius: 6,
        padding:      '2px 10px',
        minWidth:     28,
        textAlign:    'center',
      }}>
        {count}
      </span>
    </div>
  );
}

/* ─── Main page ──────────────────────────────────────────────────── */
export default function DashboardPage() {
  const { profile, locale } = useAuth();
  const [data, setData]       = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  const safeLang = locale === 'en' ? 'en' : 'ar';
  const dir      = safeLang === 'ar' ? 'rtl' : 'ltr';
  const t        = copy[safeLang];
  const hour     = new Date().getHours();

  /* Date string */
  const dateStr = new Date().toLocaleDateString(
    safeLang === 'ar' ? 'ar-SA' : 'en-US',
    { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }
  );

  /* Greeting */
  const firstName = profile?.displayName?.split(' ')[0] ?? '';
  const greeting  = `${t.greeting(hour)}${firstName ? `، ${firstName}` : ''}`;

  useEffect(() => {
    if (!profile?.orgId) return;
    const orgId = profile.orgId;

    setLoading(true);
    setError(null);

    Promise.allSettled([
      /* Risks */
      fetchRisks(orgId),

      /* All projects — count + recent */
      getDocs(
        query(
          collection(db, 'organizations', orgId, 'projects'),
          where('isDeleted', '==', false),
          orderBy('updatedAt', 'desc'),
          limit(8),
        )
      ),

      /* Pending requests */
      getDocs(
        query(
          collection(db, 'organizations', orgId, 'requests'),
          where('isDeleted', '==', false),
          where('status', 'in', ['pending', 'submitted', 'under_review']),
        )
      ),
    ]).then(([riskRes, projRes, reqRes]) => {
      const risks = riskRes.status === 'fulfilled' ? riskRes.value : [];

      let allProjects: Project[] = [];
      if (projRes.status === 'fulfilled') {
        allProjects = projRes.value.docs.map(d => ({ id: d.id, ...d.data() } as Project));
      }

      const requestCount = reqRes.status === 'fulfilled' ? reqRes.value.size : 0;

      setData({
        risks,
        projectCount:   allProjects.length,
        activeCount:    allProjects.filter(p => p.status === 'active').length,
        recentProjects: allProjects.slice(0, 6),
        requestCount,
      });
      setLoading(false);
    }).catch(() => {
      setError(t.loadError);
      setLoading(false);
    });
  }, [profile?.orgId]);

  /* Derived risk counts */
  const openRisks     = data?.risks.filter(r => r.status === 'open').length ?? 0;
  const criticalRisks = data?.risks.filter(r => r.riskLevel === 'critical').length ?? 0;
  const highRisks     = data?.risks.filter(r => r.riskLevel === 'high').length ?? 0;
  const mediumRisks   = data?.risks.filter(r => r.riskLevel === 'medium').length ?? 0;
  const lowRisks      = data?.risks.filter(r => r.riskLevel === 'low').length ?? 0;

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }} dir={dir}>

        {/* ── Hero / Greeting ── */}
        <div style={{
          background:   'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 60%, #2563eb 100%)',
          borderRadius: 18,
          padding:      '28px 32px',
          color:        '#fff',
          position:     'relative',
          overflow:     'hidden',
        }}>
          {/* Background decoration */}
          <div style={{
            position:     'absolute',
            top:          -30,
            insetInlineEnd: -30,
            width:        160,
            height:       160,
            borderRadius: '50%',
            background:   'rgba(255,255,255,0.05)',
            pointerEvents: 'none',
          }} />
          <div style={{
            position:     'absolute',
            bottom:       -50,
            insetInlineStart: 120,
            width:        200,
            height:       200,
            borderRadius: '50%',
            background:   'rgba(255,255,255,0.04)',
            pointerEvents: 'none',
          }} />

          <div style={{ position: 'relative', zIndex: 1 }}>
            <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.75, marginBottom: 6, letterSpacing: '0.04em' }}>
              {dateStr}
            </div>
            <h1 style={{
              fontSize:   22,
              fontWeight: 800,
              margin:     0,
              lineHeight: 1.3,
            }}>
              {greeting}
            </h1>
            <p style={{
              fontSize:   13,
              opacity:    0.8,
              margin:     '6px 0 0',
              fontWeight: 500,
            }}>
              {t.subtitle}
            </p>
          </div>
        </div>

        {/* ── KPI Row ── */}
        <div style={{
          display:             'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap:                 12,
        }}>
          <StatCard
            value={loading ? '-' : (data?.projectCount ?? 0)}
            label={t.kpiProjects}
            color="#2d5aff"
            icon={IcoFolder}
            href="/projects"
            loading={loading}
          />
          <StatCard
            value={loading ? '-' : (data?.activeCount ?? 0)}
            label={t.kpiActive}
            color="#059669"
            icon={IcoCheck}
            href="/projects"
            loading={loading}
          />
          <StatCard
            value={loading ? '-' : openRisks}
            label={t.kpiRisks}
            color="#d97706"
            icon={IcoAlert}
            href="/risks"
            loading={loading}
          />
          <StatCard
            value={loading ? '-' : criticalRisks}
            label={t.kpiCritical}
            color="#dc2626"
            icon={IcoBolt}
            href="/risks"
            loading={loading}
          />
          <StatCard
            value={loading ? '-' : (data?.requestCount ?? 0)}
            label={t.kpiRequests}
            color="#8b5cf6"
            icon={IcoLog}
            href="/requests"
            loading={loading}
          />
        </div>

        {/* ── Main content row ── */}
        <div style={{
          display:             'grid',
          gridTemplateColumns: '1fr 320px',
          gap:                 16,
          alignItems:          'start',
        }}>

          {/* Recent projects */}
          <DashboardPanel
            title={t.recentTitle}
            subtitle={loading ? '...' : t.recentSub(data?.projectCount ?? 0)}
            headerAction={
              <Link href="/projects" style={{
                fontSize: 12, fontWeight: 700,
                color: '#2563eb', textDecoration: 'none',
                padding: '4px 10px', borderRadius: 7,
                background: 'rgba(37,99,235,0.07)',
              }}>
                {t.viewAll} →
              </Link>
            }
          >
            {error && (
              <EmptyState icon="⚠️" title={error} compact />
            )}

            {!loading && !error && (data?.recentProjects.length === 0) && (
              <EmptyState icon="🗂️" title={t.noProjects} compact />
            )}

            {loading && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {[1,2,3,4].map(i => (
                  <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#e5e7eb' }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ height: 13, background: '#f3f4f6', borderRadius: 4, marginBottom: 6 }} />
                      <div style={{ height: 3, background: '#f3f4f6', borderRadius: 99 }} />
                    </div>
                    <div style={{ width: 50, height: 20, background: '#f3f4f6', borderRadius: 99 }} />
                  </div>
                ))}
              </div>
            )}

            {!loading && data?.recentProjects.map(p => (
              <ProjectRow key={p.id} project={p} lang={safeLang} />
            ))}
          </DashboardPanel>

          {/* Right column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* Risk summary */}
            <DashboardPanel
              title={t.riskTitle}
              headerAction={
                <Link href="/risks" style={{
                  fontSize: 11, fontWeight: 700,
                  color: '#d97706', textDecoration: 'none',
                  padding: '3px 9px', borderRadius: 6,
                  background: '#fef3c7',
                }}>
                  {t.viewAll} →
                </Link>
              }
            >
              {loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[1,2,3,4].map(i => (
                    <div key={i} style={{ height: 28, background: '#f3f4f6', borderRadius: 6 }} />
                  ))}
                </div>
              ) : (data?.risks.length === 0) ? (
                <EmptyState icon="✅" title={t.noRisks} compact />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <RiskLevelRow level="critical" count={criticalRisks} label={t.critical} />
                  <RiskLevelRow level="high"     count={highRisks}     label={t.high} />
                  <RiskLevelRow level="medium"   count={mediumRisks}   label={t.medium} />
                  <RiskLevelRow level="low"      count={lowRisks}      label={t.low} />
                </div>
              )}
            </DashboardPanel>

            {/* Quick links */}
            <DashboardPanel title={t.linksTitle}>
              <div style={{
                display:             'grid',
                gridTemplateColumns: '1fr 1fr',
                gap:                 8,
              }}>
                {t.links.map(link => (
                  <Link key={link.href} href={link.href} style={{ textDecoration: 'none' }}>
                    <div style={{
                      display:        'flex',
                      flexDirection:  'column',
                      alignItems:     'center',
                      justifyContent: 'center',
                      gap:            6,
                      padding:        '14px 8px',
                      borderRadius:   10,
                      background:     'var(--color-background-secondary, #f8fafc)',
                      border:         '1px solid var(--color-border, #e5e7eb)',
                      transition:     'background 0.14s, border-color 0.14s, transform 0.14s',
                      cursor:         'pointer',
                    }}
                      onMouseEnter={e => {
                        (e.currentTarget as HTMLElement).style.background = 'rgba(37,99,235,0.06)';
                        (e.currentTarget as HTMLElement).style.borderColor = 'rgba(37,99,235,0.25)';
                        (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
                      }}
                      onMouseLeave={e => {
                        (e.currentTarget as HTMLElement).style.background = 'var(--color-background-secondary, #f8fafc)';
                        (e.currentTarget as HTMLElement).style.borderColor = 'var(--color-border, #e5e7eb)';
                        (e.currentTarget as HTMLElement).style.transform = 'none';
                      }}
                    >
                      <div style={{ color: '#2563eb', opacity: 0.85 }}>{link.icon}</div>
                      <span style={{
                        fontSize:  11,
                        fontWeight: 700,
                        color:     'var(--color-text-secondary, #374151)',
                        textAlign: 'center',
                      }}>
                        {link.label}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </DashboardPanel>

          </div>
        </div>

      </div>
    </AppShell>
  );
}
