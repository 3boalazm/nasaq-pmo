'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { fetchRisks } from '@/lib/services/pmoServices';
import type { Risk, RiskStatus } from '@/lib/types';
import ModernRiskHeatmap from '@/components/risks/ModernRiskHeatmap';

const PAGE_TITLE = { ar: 'إدارة المخاطر', en: 'Risk Management' };

type PageState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'data'; risks: Risk[] };

/* ── Bilingual level config ──────────────────────────────────────────── */
const LEVEL_CFG: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  critical: { ar: 'حرج',    en: 'Critical', color: '#dc2626', bg: '#fee2e2' },
  high:     { ar: 'عالي',   en: 'High',     color: '#ea580c', bg: '#ffedd5' },
  medium:   { ar: 'متوسط',  en: 'Medium',   color: '#d97706', bg: '#fef3c7' },
  low:      { ar: 'منخفض',  en: 'Low',      color: '#16a34a', bg: '#f0fdf4' },
};

/* ── Bilingual status config ─────────────────────────────────────────── */
const STATUS_CFG: Record<RiskStatus, { ar: string; en: string; color: string; bg: string }> = {
  open:      { ar: 'مفتوح',   en: 'Open',      color: '#dc2626', bg: '#fee2e2' },
  mitigated: { ar: 'محدَّد',  en: 'Mitigated', color: '#d97706', bg: '#fef3c7' },
  accepted:  { ar: 'مقبول',   en: 'Accepted',  color: '#2563eb', bg: '#dbeafe' },
  closed:    { ar: 'مغلق',    en: 'Closed',    color: '#059669', bg: '#d1fae5' },
};


/* ── Bilingual UI copy ───────────────────────────────────────────────── */
const copy = {
  ar: {
    total:      'إجمالي المخاطر',
    critical:   'حرجة',
    high:       'عالية',
    open:       'مفتوحة',
    noRisks:    'لا توجد مخاطر مسجلة',
    matrix:     'مصفوفة تقييم المخاطر',
    register:   'سجل المخاطر',
    all:        'الكل',
    filterLabels: (s: RiskStatus) => STATUS_CFG[s].ar,
  },
  en: {
    total:      'Total Risks',
    critical:   'Critical',
    high:       'High',
    open:       'Open',
    noRisks:    'No risks recorded',
    matrix:     'Risk Assessment Matrix',
    register:   'Risk Register',
    all:        'All',
    filterLabels: (s: RiskStatus) => STATUS_CFG[s].en,
  },
} as const;

export default function RisksPage() {
  const { profile, locale } = useAuth();
  const [state, setState]         = React.useState<PageState>({ status: 'loading' });
  const [statusFilter, setStatusFilter] = React.useState<'all' | RiskStatus>('all');

  const safeLang = locale === 'en' ? 'en' : 'ar';
  const dir      = safeLang === 'ar' ? 'rtl' : 'ltr';
  const t        = copy[safeLang];

  React.useEffect(() => {
    if (!profile?.orgId) return;
    setState({ status: 'loading' });
    fetchRisks(profile.orgId)
      .then(risks =>
        setState(risks.length === 0 ? { status: 'empty' } : { status: 'data', risks })
      )
      .catch(err => setState({ status: 'error', message: err?.message ?? 'Error' }));
  }, [profile?.orgId]);

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} dir={dir}>

        {state.status === 'loading' && (
          <div style={{ height: 400, background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14 }} />
        )}

        {state.status === 'empty' && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--color-text-muted)' }}>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
              {t.noRisks}
            </div>
          </div>
        )}

        {state.status === 'error' && (
          <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 12, padding: '16px 20px', color: '#991b1b' }}>
            <strong>Error: </strong>{state.message}
          </div>
        )}

        {state.status === 'data' && (() => {
          const { risks } = state;
          const filtered  = statusFilter === 'all' ? risks : risks.filter(r => r.status === statusFilter);
          const critical  = risks.filter(r => r.riskLevel === 'critical').length;
          const high      = risks.filter(r => r.riskLevel === 'high').length;
          const open      = risks.filter(r => r.status === 'open').length;

          return (
            <>
              {/* ── KPI chips ── */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
                {[
                  { l: t.total,    v: risks.length, c: '#2d5aff' },
                  { l: t.critical, v: critical,     c: '#dc2626' },
                  { l: t.high,     v: high,         c: '#ea580c' },
                  { l: t.open,     v: open,         c: '#d97706' },
                ].map((s, i) => (
                  <div key={i} style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
                    <div style={{ fontSize: 24, fontWeight: 800, color: s.c }}>{s.v}</div>
                    <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>{s.l}</div>
                    <div style={{ position: 'absolute', top: 0, insetInlineEnd: 0, width: 3, height: '100%', background: s.c, borderRadius: '0 12px 12px 0' }} />
                  </div>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>

                {/* ── Heatmap ── */}
                <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14, padding: 20 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>
                    {t.matrix}
                  </div>
                  <ModernRiskHeatmap risks={risks} lang={safeLang} />
                </div>

                {/* ── Risk Register ── */}
                <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14, overflow: 'hidden' }}>
                  <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>
                      {t.register}
                    </span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {(['all', 'open', 'mitigated', 'closed'] as const).map(s => (
                        <button key={s} onClick={() => setStatusFilter(s)} style={{
                          padding: '3px 10px', borderRadius: 99, fontSize: 10, fontWeight: 600,
                          cursor: 'pointer', border: '1px solid', fontFamily: 'inherit',
                          background: statusFilter === s ? 'var(--color-navy)' : 'transparent',
                          color:      statusFilter === s ? '#fff' : 'var(--color-text-secondary)',
                          borderColor: statusFilter === s ? 'var(--color-navy)' : 'var(--color-border)',
                        }}>
                          {s === 'all' ? t.all : t.filterLabels(s as RiskStatus)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ overflowY: 'auto', maxHeight: 340 }}>
                    {filtered.map(r => {
                      const lv = LEVEL_CFG[r.riskLevel] ?? LEVEL_CFG.medium;
                      const st = STATUS_CFG[r.status];
                      const levelLabel = safeLang === 'ar' ? lv.ar : lv.en;
                      const statusLabel = safeLang === 'ar' ? st.ar : st.en;
                      return (
                        <div key={r.id} style={{ padding: '12px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                          <div title={levelLabel} style={{ width: 28, height: 28, borderRadius: 7, background: `${lv.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: lv.color, flexShrink: 0 }}>
                            {r.score}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: safeLang === 'ar' ? 'right' : 'left' }}>
                              {safeLang === 'ar' ? r.description.ar : (r.description.en ?? r.description.ar)}
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--color-text-muted)', marginTop: 3, textAlign: safeLang === 'ar' ? 'right' : 'left' }}>
                              {r.ref} · {r.type} · {levelLabel}
                            </div>
                          </div>
                          <span style={{ background: st.bg, color: st.color, borderRadius: 99, padding: '2px 7px', fontSize: 9, fontWeight: 700, flexShrink: 0 }}>
                            {statusLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            </>
          );
        })()}

      </div>
    </AppShell>
  );
}
