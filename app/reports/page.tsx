'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { getReports, archiveReport } from '@/lib/services/reportService';
import { getClients } from '@/lib/services/clientService';
import type { Report, ReportStatus, Client } from '@/lib/types';
import { AppShell } from '@/components/layout/AppShell';

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_META: Record<ReportStatus, { ar: string; en: string; bg: string; color: string }> = {
  draft:                { ar: 'مسودة',           en: 'Draft',               bg: '#f1f5f9', color: '#475569' },
  pending_pmo_approval: { ar: 'بانتظار الاعتماد', en: 'Pending PMO Approval', bg: '#fef3c7', color: '#92400e' },
  delivered:            { ar: 'تم التسليم',       en: 'Delivered',           bg: '#dcfce7', color: '#15803d' },
  acknowledged:         { ar: 'تم الاطلاع',       en: 'Acknowledged',        bg: '#dbeafe', color: '#1d4ed8' },
};

function getName(v: any, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

function formatDate(d: any, isAr: boolean): string {
  if (!d) return '—';
  try {
    const date = d.toDate ? d.toDate() : new Date(d);
    return date.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch { return '—'; }
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const router = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const isAr = locale === 'ar';
  const dir  = isAr ? 'rtl' : 'ltr';

  const [reports, setReports] = useState<Report[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'all'>('all');

  const load = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    try {
      const [r, c] = await Promise.all([
        getReports(profile.orgId),
        getClients(profile.orgId),
      ]);
      setReports(r);
      setClients(c);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (!isLoading && user && profile) load();
  }, [isLoading, user, profile, load]);

  const clientMap = Object.fromEntries(clients.map(c => [c.id, c]));

  const filtered = reports.filter(r => {
    if (clientFilter !== 'all' && r.clientId !== clientFilter) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    return true;
  });

  if (isLoading || loading) return <Spinner isAr={isAr} />;

  return (
    <AppShell pageTitle={{ ar: 'التقارير', en: 'Reports' }}>
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: 1000, margin: '0 auto' }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: 'var(--color-navy)' }}>
            {isAr ? 'تقارير العملاء' : 'Client Reports'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            {isAr ? `${reports.length} تقرير` : `${reports.length} report(s)`}
          </p>
        </div>
        <button onClick={() => router.push('/clients')} style={btnPri}>
          {isAr ? '+ تقرير جديد' : '+ New Report'}
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <select value={clientFilter} onChange={e => setClientFilter(e.target.value)}
          style={{ ...inputSt, minWidth: 160 }}>
          <option value="all">{isAr ? 'كل العملاء' : 'All Clients'}</option>
          {clients.map(c => <option key={c.id} value={c.id}>{getName(c.name, isAr)}</option>)}
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as any)}
          style={{ ...inputSt, minWidth: 160 }}>
          <option value="all">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
          {Object.entries(STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>{isAr ? v.ar : v.en}</option>
          ))}
        </select>
      </div>

      {/* Empty state */}
      {reports.length === 0 && (
        <div style={{ textAlign: 'center', padding: '64px 20px' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📄</div>
          <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'لا توجد تقارير بعد' : 'No reports yet'}
          </h3>
          <p style={{ margin: '0 0 24px', color: '#64748b', maxWidth: 380, marginInline: 'auto' }}>
            {isAr
              ? 'أنشئ تقريراً من ملف العميل في Client 360'
              : 'Generate a report from the client profile in Client 360'}
          </p>
          <button onClick={() => router.push('/clients')} style={{ ...btnPri, padding: '10px 24px' }}>
            {isAr ? 'الذهاب للعملاء' : 'Go to Clients'}
          </button>
        </div>
      )}

      {/* Reports list */}
      {filtered.length > 0 && (
        <div style={{ display: 'grid', gap: 12 }}>
          {filtered.map(r => {
            const sm = STATUS_META[r.status];
            return (
              <div key={r.id} onClick={() => router.push(`/reports/${r.id}`)}
                style={{ ...card, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
                onMouseEnter={e => e.currentTarget.style.boxShadow = '0 4px 16px rgba(15,31,61,0.1)'}
                onMouseLeave={e => e.currentTarget.style.boxShadow = '0 1px 4px rgba(15,31,61,0.06)'}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-navy)' }}>
                      {getName(r.title, isAr)}
                    </span>
                    <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, fontWeight: 600, background: sm.bg, color: sm.color }}>
                      {isAr ? sm.ar : sm.en}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#64748b' }}>
                    <span>🏢 {getName(r.clientName, isAr)}</span>
                    <span>📅 {formatDate(r.generatedAt, isAr)}</span>
                    {r.deliveredAt && <span>✓ {isAr ? 'سُلِّم' : 'Delivered'} {formatDate(r.deliveredAt, isAr)}</span>}
                  </div>
                </div>
                <span style={{ color: '#94a3b8', fontSize: 18, flexShrink: 0 }}>›</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
    </AppShell>
  );
}

function Spinner({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <span style={{ color: '#94a3b8' }}>{isAr ? 'جار التحميل...' : 'Loading...'}</span>
    </div>
  );
}

const card: React.CSSProperties = {
  background: '#fff', border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 12, padding: 16, boxShadow: '0 1px 4px rgba(15,31,61,0.06)',
};
const inputSt: React.CSSProperties = {
  padding: '8px 11px', fontSize: 13,
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 8, background: '#fff', color: 'var(--color-navy, #0f1f3d)',
  outline: 'none', boxSizing: 'border-box' as const,
};
const btnPri: React.CSSProperties = {
  padding: '8px 18px', fontSize: 13, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};
