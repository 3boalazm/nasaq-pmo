'use client';

export const dynamic = 'force-dynamic';

import React, { useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { seedDemoICTPMOData } from '@/lib/services/organizationService';

const PAGE_TITLE = { ar: 'البيانات التجريبية — هيكل ICT النموذجي', en: 'Demo ICT Master Data Seed' };

// ── Sprint 1M: PLAN uses generic labels — no hardcoded real org names ──────────
// The actual data written to Firestore is controlled by seedDemoICTPMOData()
// in organizationService.ts. These labels describe what the function seeds.
const PLAN = [
  { icon: '🏛️', ar: 'هيكل تنظيمي نموذجي لمركز ICT',          en: 'Demo ICT organizational structure',       count: 25 },
  { icon: '🏢', ar: 'مركز تقنية المعلومات (نموذجي)',           en: 'Demo ICT Center unit',                    count: 1  },
  { icon: '⚙️', ar: 'الإدارات والوحدات والأقسام (نموذجية)',    en: 'Demo departments, units, and sections',   count: 22 },
  { icon: '🏛️', ar: 'اللجان التوجيهية والتنفيذية (نموذجية)',   en: 'Demo steering and executive committees',  count: 5  },
  { icon: '🤝', ar: 'الموردون (بيانات تجريبية)',                en: 'Vendors (demo placeholder data)',         count: 2  },
  { icon: '📋', ar: 'سياسات مستوى الخدمة SLA (نموذجية)',       en: 'Demo SLA policies',                       count: 3  },
];

export default function OrganizationSeedPage() {
  const { user, profile, locale } = useAuth();
  const isAr = locale === 'ar';

  const [running, setRunning] = useState(false);
  const [result,  setResult]  = useState<{ seeded: number; skipped: number; errors: string[] } | null>(null);
  const [error,   setError]   = useState<string | null>(null);

  const canSeed =
    profile?.role === 'org_admin' ||
    profile?.role === 'platform_admin' ||
    profile?.role === 'pmo_director';

  async function handleSeed() {
    if (!profile?.orgId || !user) return;
    setRunning(true);
    setResult(null);
    setError(null);
    try {
      const res = await seedDemoICTPMOData(profile.orgId, user.uid);
      setResult(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setRunning(false);
    }
  }

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={isAr ? 'rtl' : 'ltr'} style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 680, margin: '0 auto' }}>

        {/* Breadcrumb */}
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <Link href="/organization" style={{ color: 'inherit', textDecoration: 'none' }}>
            {isAr ? 'ملف المنظمة' : 'Organization'}
          </Link>
          <span>›</span>
          <span style={{ color: 'var(--color-gold)', fontWeight: 600 }}>
            {isAr ? 'تجهيز البيانات' : 'Seed Data'}
          </span>
        </div>

        {/* ── Sprint 1M: Prominent DEMO-ONLY warning (top of page) ── */}
        <div style={{
          background: '#fef2f2', border: '2px solid #fca5a5',
          borderRadius: 12, padding: '16px 20px',
          display: 'flex', gap: 14, alignItems: 'flex-start',
        }}>
          <span style={{ fontSize: 24, flexShrink: 0 }}>🚫</span>
          <div>
            <p style={{ margin: '0 0 6px', fontSize: 14, fontWeight: 800, color: '#dc2626' }}>
              {isAr ? 'بيانات تجريبية فقط — لا تستخدم لاستيراد بيانات مؤسستك الحقيقية' : 'Demo data only — do not use to import your real organisation data'}
            </p>
            <p style={{ margin: 0, fontSize: 12, color: '#991b1b', lineHeight: 1.7 }}>
              {isAr
                ? 'هذه البيانات نموذجية وهمية لأغراض الاختبار والعرض. بيانات الهيكل التنظيمي الحقيقية لمؤسستك يجب إدخالها يدوياً من مساحة PMO التقنية أو استيرادها عبر أداة الاستيراد.'
                : 'This is fictional placeholder data for testing and demonstration only. Your real organisational structure must be entered manually from the ICT PMO Workspace or imported via the Import tool.'}
            </p>
          </div>
        </div>

        {/* Header card */}
        <div className="card" style={{ padding: '22px 24px', borderTop: '3px solid var(--gold)' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 800, color: 'var(--navy-mid)' }}>
            {isAr ? '🏛️ تجهيز هيكل ICT التنظيمي النموذجي' : '🏛️ Demo ICT Organisational Structure Seed'}
          </h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)', lineHeight: 1.7 }}>
            {isAr
              ? 'تعبئة بيانات تجريبية نموذجية للهيكل التنظيمي، اللجان، الموردين، وسياسات SLA — لأغراض العرض والاختبار فقط. بياناتك الرسمية تُضاف عبر نموذج الإضافة اليدوية أو الاستيراد.'
              : 'Populate sample demo data for organisational structure, committees, vendors, and SLA policies — for demonstration and testing only. Your official data should be added manually or via import.'}
          </p>

          {/* ── Sprint 1M: Separation note ── */}
          <div style={{ marginTop: 14, padding: '10px 14px', background: '#eff6ff', border: '1px solid #93c5fd', borderRadius: 8, fontSize: 12, color: '#1d4ed8' }}>
            <strong>{isAr ? '📂 ملاحظة الفصل:' : '📂 Separation note:'}</strong>{' '}
            {isAr
              ? 'هذا الـ seed يضيف بيانات الهيكل التنظيمي (كيانات، لجان، موردين، SLA) فقط. مشاريع المحفظة التشغيلية والاستراتيجية تُستورد بشكل منفصل عبر /projects/import.'
              : 'This seed adds organisational master data only (entities, committees, vendors, SLAs). Operational and strategic portfolio projects are imported separately via /projects/import.'}
          </div>

          <div style={{ marginTop: 12, padding: '8px 12px', background: '#fef3c7', border: '1px solid #fde68a', borderRadius: 8, fontSize: 12, color: '#92400e' }}>
            ⚡ {isAr
              ? '⚠️ بيانات تجريبية للعرض فقط — لن تُضاف بيانات مؤسستك الحقيقية. البيانات الرسمية تُضاف يدوياً أو تُستورد لاحقاً.'
              : '⚠️ Demo data only — this does not add your real organisational data. Official records must be entered manually or imported.'}
          </div>
        </div>

        {/* Plan */}
        <div className="card" style={{ padding: '18px 22px' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-mid)', marginBottom: 12 }}>
            {isAr ? 'البيانات التي ستُضاف (نموذجية):' : 'Data that will be seeded (demo only):'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PLAN.map((item, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '8px 0',
                borderBottom: i < PLAN.length - 1 ? '1px solid var(--color-border)' : 'none',
              }}>
                <span style={{ fontSize: 20, flexShrink: 0 }}>{item.icon}</span>
                <span style={{ flex: 1, fontSize: 13, color: 'var(--color-text-primary)' }}>
                  {isAr ? item.ar : item.en}
                </span>
                <span style={{
                  fontFamily: 'monospace', fontSize: 12, fontWeight: 700,
                  color: 'var(--color-text-muted)', background: 'var(--color-bg)',
                  padding: '2px 8px', borderRadius: 6,
                }}>
                  {item.count}
                </span>
              </div>
            ))}
          </div>

          {/* ── Sprint 1M: Source marker ── */}
          <div style={{ marginTop: 12, padding: '8px 12px', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, fontSize: 11, color: '#15803d' }}>
            🔗 {isAr
              ? 'كل السجلات المُضافة ستُصنَّف كـ source = seed تلقائياً — يمكن التمييز بينها وبين البيانات الحقيقية في أي وقت.'
              : 'All seeded records are automatically marked as source = seed — easily distinguishable from real organisation data.'}
          </div>
        </div>

        {/* Permission warning */}
        {!canSeed && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '14px 18px', color: '#dc2626', fontSize: 13 }}>
            🔒 {isAr
              ? 'فقط مدير النظام ومدير PMO يمكنهم تشغيل هذه العملية'
              : 'Only org_admin and pmo_director can run this operation'}
          </div>
        )}

        {/* Result */}
        {result && (
          <div style={{
            background: result.errors.length === 0 ? '#d1fae5' : '#fef3c7',
            border: `1px solid ${result.errors.length === 0 ? '#6ee7b7' : '#fde68a'}`,
            borderRadius: 12, padding: '16px 20px',
          }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8, color: result.errors.length === 0 ? '#065f46' : '#92400e' }}>
              {result.errors.length === 0 ? '✅' : '⚠️'} {isAr ? 'النتيجة:' : 'Result:'}
            </div>
            <div style={{ fontSize: 13, color: '#374151', display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              <span>✅ {isAr ? 'تمت إضافة' : 'Seeded:'} <strong>{result.seeded}</strong></span>
              <span>⭕ {isAr ? 'موجود مسبقاً' : 'Skipped:'} <strong>{result.skipped}</strong></span>
              {result.errors.length > 0 && (
                <span>❌ {isAr ? 'أخطاء' : 'Errors:'} <strong>{result.errors.length}</strong></span>
              )}
            </div>
            {result.errors.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 12, color: '#92400e' }}>
                {result.errors.map((e, i) => <div key={i}>• {e}</div>)}
              </div>
            )}
            {result.seeded > 0 && (
              <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Link href="/organization" style={{ padding: '7px 16px', background: 'var(--navy-mid)', color: '#fff', borderRadius: 8, fontSize: 12, fontWeight: 700, textDecoration: 'none' }}>
                  {isAr ? 'عرض ملف المنظمة' : 'View Organization Profile'}
                </Link>
                <Link href="/organization/structure" style={{ padding: '7px 16px', background: 'transparent', color: 'var(--navy-mid)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>
                  {isAr ? 'الهيكل التنظيمي' : 'View Structure'}
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '14px 18px', color: '#dc2626', fontSize: 13 }}>
            ❌ {error}
          </div>
        )}

        {/* Action */}
        {canSeed && (
          <button
            onClick={handleSeed}
            disabled={running}
            style={{
              padding: '13px 28px', borderRadius: 10, fontSize: 15, fontWeight: 700,
              cursor: running ? 'not-allowed' : 'pointer',
              background: running ? '#94a3b8' : 'linear-gradient(135deg, var(--gold), var(--gold-light))',
              color: 'var(--navy)', border: 'none',
              boxShadow: running ? 'none' : '0 4px 16px rgba(201,152,58,.35)',
              transition: 'all .2s',
            }}
          >
            {running
              ? (isAr ? '⏳ جارٍ التجهيز...' : '⏳ Seeding...')
              : (isAr ? '🧪 تشغيل البيانات التجريبية النموذجية' : '🧪 Run Demo Data Seed')}
          </button>
        )}

        {/* ── Sprint 1M: Footer guidance ── */}
        <div style={{
          padding: '12px 16px', background: '#f9fafb',
          border: '1px solid #e5e7eb', borderRadius: 8,
          fontSize: 11, color: '#6b7280', lineHeight: 1.7,
        }}>
          ℹ️ {isAr
            ? 'لإضافة بيانات مؤسستك الحقيقية: استخدم صفحات الإضافة اليدوية في مساحة PMO التقنية (الكيانات، اللجان، الموردين، SLA).'
            : 'To add your real organisation data: use the manual entry pages in the ICT PMO Workspace (entities, committees, vendors, SLAs).'}
        </div>
      </div>
    </AppShell>
  );
}
