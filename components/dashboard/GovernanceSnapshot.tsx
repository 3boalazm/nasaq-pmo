'use client';

/**
 * GovernanceSnapshot - Sprint 2H
 *
 * Self-contained PMO Governance Control Tower snapshot for the dashboard.
 * Shows demand intake funnel, benefits status, evidence, conformance, and RACI.
 *
 * Data loaded in parallel with Promise.allSettled - any single service failure
 * shows zero for that metric without blocking the whole component.
 *
 * Does NOT read projects (ClassificationSnapshot already does that).
 * Does NOT mutate any Firestore records.
 * Backward-compatible: all counts default to 0 on error.
 */

import { useState, useEffect } from 'react';
import { getRequests }              from '@/lib/services/requestService';
import { getBenefits }              from '@/lib/services/benefitService';
import { getEvidenceItems,
         getConformanceRecords }    from '@/lib/services/evidenceService';
import { getRaciAssignments }       from '@/lib/services/accountabilityService';
import { getGovernanceDecisionRights } from '@/lib/services/governanceService';

// ---- Types ----

interface SnapshotData {
  // Request funnel
  totalRequests:      number;
  submitted:          number;
  underReview:        number;
  approved:           number;
  converted:          number;
  withDemandContext:  number;
  withStrategicLink:  number;
  conversionRate:     number;       // converted / approved * 100 (0 if approved = 0)
  // Benefits
  benefitsTotal:      number;
  benefitsRealized:   number;
  benefitsInProgress: number;
  // Governance
  evidenceCount:      number;
  nonConformantCount: number;
  raciCount:          number;
  decisionRightsCount: number;
}

interface Props {
  orgId: string;
  isAr:  boolean;
}

const EMPTY: SnapshotData = {
  totalRequests: 0, submitted: 0, underReview: 0, approved: 0, converted: 0,
  withDemandContext: 0, withStrategicLink: 0, conversionRate: 0,
  benefitsTotal: 0, benefitsRealized: 0, benefitsInProgress: 0,
  evidenceCount: 0, nonConformantCount: 0, raciCount: 0, decisionRightsCount: 0,
};

// ---- Component ----

export default function GovernanceSnapshot({ orgId, isAr }: Props) {
  const [data,    setData]    = useState<SnapshotData>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    // Load all in parallel - failures default to empty arrays
    Promise.allSettled([
      getRequests(orgId),
      getBenefits(orgId),
      getEvidenceItems(orgId),
      getConformanceRecords(orgId),
      getRaciAssignments(orgId),
      getGovernanceDecisionRights(orgId),
    ]).then(results => {
      if (cancelled) return;

      const requests    = results[0].status === 'fulfilled' ? results[0].value : [];
      const benefits    = results[1].status === 'fulfilled' ? results[1].value : [];
      const evidence    = results[2].status === 'fulfilled' ? results[2].value : [];
      const conformance = results[3].status === 'fulfilled' ? results[3].value : [];
      const raci        = results[4].status === 'fulfilled' ? results[4].value : [];
      const rights      = results[5].status === 'fulfilled' ? results[5].value : [];

      // Request funnel
      const submitted    = requests.filter(r => r.status === 'submitted').length;
      const underReview  = requests.filter(r => r.status === 'under_review').length;
      const approved     = requests.filter(r => r.status === 'approved').length;
      const converted    = requests.filter(r => r.status === 'converted').length;

      // Demand context: has requestingEntityId or businessJustification or organizationEntityId
      const withDemandContext = requests.filter(r =>
        r.requestingEntityId || r.businessJustification || r.organizationEntityId
      ).length;

      // Strategic link: has strategicObjectiveId
      const withStrategicLink = requests.filter(r => r.strategicObjectiveId).length;

      // Conversion rate: how many approved have been converted
      const conversionRate = approved > 0 ? Math.round((converted / (approved + converted)) * 100) : 0;

      // Benefits
      const benefitsRealized   = benefits.filter(b =>
        b.status === 'realized' || b.status === 'achieved'
      ).length;
      const benefitsInProgress = benefits.filter(b =>
        b.status === 'in_progress' || b.status === 'tracking'
      ).length;

      // Conformance: non-conformant or partially conformant
      const nonConformantCount = conformance.filter(c =>
        c.status === 'non_conformant' || c.status === 'partially_conformant'
      ).length;

      setData({
        totalRequests: requests.length,
        submitted, underReview, approved, converted,
        withDemandContext, withStrategicLink, conversionRate,
        benefitsTotal: benefits.length, benefitsRealized, benefitsInProgress,
        evidenceCount: evidence.length,
        nonConformantCount,
        raciCount:           raci.length,
        decisionRightsCount: rights.length,
      });
    }).finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [orgId]);

  // ---- Loading skeleton ----
  if (loading) {
    return (
      <div style={{ marginBottom: 24 }}>
        <SnapshotHead isAr={isAr} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ height: 140, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, borderTop: '3px solid #e2e8f0' }} />
          ))}
        </div>
      </div>
    );
  }

  const hasAnyData = data.totalRequests > 0 || data.benefitsTotal > 0 ||
    data.evidenceCount > 0 || data.raciCount > 0;

  return (
    <div style={{ marginBottom: 24 }}>
      <SnapshotHead isAr={isAr} hasData={hasAnyData} data={data} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>

        {/* Card 1: Demand Funnel */}
        <SnapshotCard
          icon="inbox"
          title={isAr ? 'مسار الطلبات' : 'Demand Funnel'}
          accentColor="#2563eb"
          accent="#3b82f6"
          bg="#eff6ff"
          border="#93c5fd"
        >
          <StatRow
            label={isAr ? 'اجمالي الطلبات' : 'Total Requests'}
            value={data.totalRequests}
            isAr={isAr}
            bold
          />
          <StatRow label={isAr ? 'تحت المراجعة' : 'Under Review'} value={data.submitted + data.underReview} isAr={isAr} color="#d97706" />
          <StatRow label={isAr ? 'معتمد' : 'Approved'}            value={data.approved}   isAr={isAr} color="#059669" />
          <StatRow label={isAr ? 'تحول لمشروع' : 'Converted'}     value={data.converted}  isAr={isAr} color="#7c3aed" />
          {data.approved + data.converted > 0 && (
            <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #dbeafe' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                <span style={{ color: '#64748b' }}>{isAr ? 'نسبة التحويل' : 'Conversion rate'}</span>
                <span style={{ fontWeight: 700, color: data.conversionRate >= 50 ? '#059669' : '#d97706' }}>
                  {data.conversionRate}%
                </span>
              </div>
              <div style={{ height: 4, background: '#dbeafe', borderRadius: 2, overflow: 'hidden', marginTop: 4 }}>
                <div style={{ height: '100%', width: `${data.conversionRate}%`, background: data.conversionRate >= 50 ? '#059669' : '#d97706', borderRadius: 2 }} />
              </div>
            </div>
          )}
        </SnapshotCard>

        {/* Card 2: Strategy Traceability */}
        <SnapshotCard
          icon="target"
          title={isAr ? 'التتبع الاستراتيجي' : 'Strategy Traceability'}
          accentColor="#7c3aed"
          accent="#8b5cf6"
          bg="#f5f3ff"
          border="#c4b5fd"
        >
          <StatRow label={isAr ? 'سياق تنظيمي' : 'With org context'}    value={data.withDemandContext} isAr={isAr} color="#7c3aed" />
          <StatRow label={isAr ? 'ربط استراتيجي' : 'Strategic link'}     value={data.withStrategicLink} isAr={isAr} color="#7c3aed" />
          {data.totalRequests > 0 && (
            <>
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #ede9fe', fontSize: 11, color: '#64748b' }}>
                {isAr ? 'تغطية السياق' : 'Context coverage'}
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#7c3aed', lineHeight: 1, marginTop: 2 }}>
                {Math.round((data.withDemandContext / data.totalRequests) * 100)}%
              </div>
            </>
          )}
          {data.totalRequests === 0 && (
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
              {isAr ? 'لا توجد طلبات بعد' : 'No requests yet'}
            </div>
          )}
        </SnapshotCard>

        {/* Card 3: Benefits */}
        <SnapshotCard
          icon="chart"
          title={isAr ? 'الفوائد والقيمة' : 'Benefits & Value'}
          accentColor="#059669"
          accent="#10b981"
          bg="#f0fdf4"
          border="#86efac"
        >
          <StatRow label={isAr ? 'اجمالي الفوائد' : 'Total Benefits'}     value={data.benefitsTotal}       isAr={isAr} bold />
          <StatRow label={isAr ? 'محققة' : 'Realized'}                     value={data.benefitsRealized}    isAr={isAr} color="#059669" />
          <StatRow label={isAr ? 'جارية' : 'In Progress'}                  value={data.benefitsInProgress}  isAr={isAr} color="#2563eb" />
          <StatRow label={isAr ? 'ادلة مسجلة' : 'Evidence items'}          value={data.evidenceCount}       isAr={isAr} color="#0f766e" />
          {data.nonConformantCount > 0 && (
            <div style={{ marginTop: 8, padding: '4px 8px', background: '#fee2e2', borderRadius: 6, fontSize: 11, color: '#dc2626', fontWeight: 600 }}>
              {data.nonConformantCount} {isAr ? 'بند امتثال يحتاج انتباه' : 'conformance item(s) need attention'}
            </div>
          )}
        </SnapshotCard>

        {/* Card 4: Accountability */}
        <SnapshotCard
          icon="raci"
          title={isAr ? 'المساءلة والحوكمة' : 'Accountability & Governance'}
          accentColor="#0f766e"
          accent="#0d9488"
          bg="#f0fdfa"
          border="#99f6e4"
        >
          <StatRow label={isAr ? 'مهام RACI' : 'RACI assignments'}           value={data.raciCount}           isAr={isAr} bold />
          <StatRow label={isAr ? 'صلاحيات قرار' : 'Decision rights'}          value={data.decisionRightsCount} isAr={isAr} color="#0f766e" />
          <StatRow label={isAr ? 'سجلات الامتثال' : 'Conformance records'}    value={data.nonConformantCount === 0 && data.evidenceCount === 0 ? 0 : (data.nonConformantCount)} isAr={isAr} color={data.nonConformantCount > 0 ? '#dc2626' : '#059669'} />
          {data.raciCount === 0 && data.decisionRightsCount === 0 && (
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8 }}>
              {isAr ? 'لا توجد مهام محددة بعد' : 'No assignments defined yet'}
            </div>
          )}
        </SnapshotCard>

      </div>
    </div>
  );
}

// ---- Section Header ----

function SnapshotHead({ isAr, hasData, data }: { isAr: boolean; hasData?: boolean; data?: SnapshotData }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
        {isAr ? 'لمحة حوكمة PMO' : 'PMO Governance Snapshot'}
      </h2>
      {data && hasData && (
        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#94a3b8' }}>
          {isAr
            ? `${data.totalRequests} طلب · ${data.benefitsTotal} فائدة · ${data.evidenceCount} دليل`
            : `${data.totalRequests} request${data.totalRequests !== 1 ? 's' : ''} · ${data.benefitsTotal} benefit${data.benefitsTotal !== 1 ? 's' : ''} · ${data.evidenceCount} evidence item${data.evidenceCount !== 1 ? 's' : ''}`}
        </p>
      )}
      {(!hasData) && (
        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#94a3b8' }}>
          {isAr ? 'سيظهر هنا ملخص بيانات الحوكمة' : 'Governance data summary will appear here as you add records'}
        </p>
      )}
    </div>
  );
}

// ---- Card wrapper ----

function SnapshotCard({ icon, title, accentColor, accent, bg, border, children }: {
  icon: string;
  title: string;
  accentColor: string;
  accent: string;
  bg: string;
  border: string;
  children: React.ReactNode;
}) {
  const ICONS: Record<string, string> = {
    inbox: 'D', target: 'S', chart: 'B', raci: 'A',
  };
  return (
    <div style={{
      background: bg,
      border: `1px solid ${border}`,
      borderTop: `3px solid ${accent}`,
      borderRadius: 12,
      padding: '16px 18px',
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ width: 24, height: 24, borderRadius: 6, background: accentColor, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, flexShrink: 0 }}>
          {ICONS[icon] ?? '?'}
        </span>
        <span style={{ fontSize: 12, fontWeight: 700, color: accentColor }}>{title}</span>
      </div>
      {children}
    </div>
  );
}

// ---- Stat row ----

function StatRow({ label, value, isAr, bold, color }: {
  label: string;
  value: number;
  isAr: boolean;
  bold?: boolean;
  color?: string;
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
      <span style={{ color: '#64748b' }}>{label}</span>
      <span style={{ fontWeight: bold ? 800 : 600, fontSize: bold ? 16 : 12, color: color ?? 'var(--color-navy, #0f1f3d)' }}>
        {value}
      </span>
    </div>
  );
}
