'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { runSeed, getExistingCounts, type SeedProgress } from '@/lib/services/seedService';
import { AppShell } from '@/components/layout/AppShell';

// ─── Seed plan (for preview) ──────────────────────────────────────────────────

const SEED_PLAN = [
  { icon: '🏢', label: { ar: 'عملاء',            en: 'Clients' },           count: 3 },
  { icon: '👤', label: { ar: 'أصحاب مصلحة',      en: 'Stakeholders' },      count: 6 },
  { icon: '🎯', label: { ar: 'أهداف العملاء',     en: 'Client Goals' },      count: 6 },
  { icon: '⚡', label: { ar: 'قرارات',            en: 'Decisions' },         count: 3 },
  { icon: '📊', label: { ar: 'أهداف استراتيجية',  en: 'Objectives' },        count: 5 },
  { icon: '🚀', label: { ar: 'مبادرات',           en: 'Initiatives' },       count: 4 },
  { icon: '📋', label: { ar: 'مشاريع',            en: 'Projects' },          count: 4 },
  { icon: '⚠️', label: { ar: 'مخاطر',             en: 'Risks' },             count: 3 },
  { icon: '📈', label: { ar: 'فوائد ومنافع',      en: 'Benefits' },          count: 3 },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SeedPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const router = useRouter();
  const isAr = locale === 'ar';
  const dir  = isAr ? 'rtl' : 'ltr';

  const [counts,   setCounts]   = useState<Record<string, number> | null>(null);
  const [running,  setRunning]  = useState(false);
  const [progress, setProgress] = useState<SeedProgress | null>(null);
  const [result,   setResult]   = useState<{ success: boolean; summary: string; errors: string[] } | null>(null);

  const canSeed = profile?.role === 'org_admin' || profile?.role === 'platform_admin';

  useEffect(() => {
    if (isLoading) return;
    if (!user || !profile) return;
    if (!canSeed) return;
    loadCounts();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile, isLoading]);

  async function loadCounts() {
    try {
      const c = await getExistingCounts(profile!.orgId);
      setCounts(c);
    } catch {
      setCounts({});
    }
  }

  async function handleSeed() {
    if (!user || !profile) return;
    setRunning(true);
    setResult(null);
    setProgress(null);

    const res = await runSeed(profile.orgId, user.uid, (p) => {
      setProgress({ ...p });
    });

    setResult(res);
    setRunning(false);
    await loadCounts();
  }

  // ── Guards ─────────────────────────────────────────────────────────────────

  if (isLoading) return <Spinner isAr={isAr} />;

  if (!canSeed) {
    return (
      <div dir={dir} style={{ padding: 40, textAlign: 'center', maxWidth: 480, margin: '60px auto' }}>
        <div style={{ fontSize: 44, marginBottom: 16 }}>🔒</div>
        <h2 style={{ color: 'var(--color-navy)', margin: '0 0 8px' }}>
          {isAr ? 'وصول مقيَّد' : 'Restricted Access'}
        </h2>
        <p style={{ color: '#64748b', marginBottom: 24 }}>
          {isAr
            ? 'هذه الصفحة متاحة لمديري النظام فقط'
            : 'This page is available to system administrators only'}
        </p>
        <button onClick={() => router.push('/dashboard')} style={btnPrimary}>
          {isAr ? 'العودة للرئيسية' : 'Back to Dashboard'}
        </button>
      </div>
    );
  }

  const alreadyHasData = counts && Object.values(counts).some(v => v > 0);

  return (
    <AppShell pageTitle={{ ar: 'البيانات التجريبية', en: 'Seed Data' }}>
    <div dir={dir} style={{ padding: '32px', maxWidth: 760, margin: '0 auto' }}>

      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <button onClick={() => router.push('/dashboard')} style={linkBtn}>
          ← {isAr ? 'الرئيسية' : 'Dashboard'}
        </button>
        <h1 style={{ margin: '8px 0 4px', fontSize: 22, fontWeight: 800, color: 'var(--color-navy)' }}>
          {isAr ? 'بيانات تجريبية' : 'Demo Seed Data'}
        </h1>
        <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
          {isAr
            ? 'يملأ قاعدة البيانات ببيانات نموذجية لاختبار وعرض المنصة'
            : 'Populates the database with sample data for testing and demo purposes'}
        </p>
      </div>

      {/* ── Sprint 1M: Prominent DEMO-ONLY warning ── */}
      <div style={{
        background: '#fef2f2', border: '2px solid #fca5a5',
        borderRadius: 12, padding: '16px 20px', marginBottom: 20,
        display: 'flex', gap: 14, alignItems: 'flex-start',
      }}>
        <span style={{ fontSize: 24, flexShrink: 0 }}>🚫</span>
        <div>
          <p style={{ margin: '0 0 6px', fontSize: 14, fontWeight: 800, color: '#dc2626' }}>
            {isAr ? 'بيانات تجريبية فقط — لا تستخدم في بيئة الإنتاج' : 'Demo data only — do not use for production'}
          </p>
          <p style={{ margin: 0, fontSize: 12, color: '#991b1b', lineHeight: 1.7 }}>
            {isAr
              ? 'هذه البيانات نموذجية وهمية لأغراض الاختبار والعرض. بيانات مؤسستك الحقيقية يجب إدخالها يدوياً أو استيرادها عبر الأداة المخصصة.'
              : 'This is fictional sample data for testing and demo purposes only. Your real organization data must be entered manually or imported via the dedicated import tool.'}
          </p>
        </div>
      </div>

      {/* ── Sprint 1M: Classification separation note ── */}
      <div style={{
        background: '#eff6ff', border: '1px solid #93c5fd',
        borderRadius: 10, padding: '12px 16px', marginBottom: 20,
        fontSize: 12, color: '#1d4ed8', lineHeight: 1.7,
      }}>
        <strong>{isAr ? '📂 تصنيف البيانات التجريبية:' : '📂 Demo data classification:'}</strong>
        <ul style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>
          <li>
            {isAr
              ? '⚙️ مشاريع العملاء (client_engagement): نماذج تنفيذية وهمية للعملاء — مصدر: seed'
              : '⚙️ Client engagement projects: fictional implementation samples — source: seed'}
          </li>
          <li>
            {isAr
              ? '📁 محفظة المشاريع (portfolio_project): ستُضاف لاحقاً عبر الاستيراد من Excel/CSV'
              : '📁 Portfolio projects: will be added later via Excel/CSV import — not included in this seed'}
          </li>
        </ul>
      </div>

      {/* Existing data warning */}
      {alreadyHasData && (
        <div style={{
          ...card, marginBottom: 16,
          background: '#fef3c7', borderColor: '#fbbf24',
        }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 18 }}>⚠️</span>
            <div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#92400e' }}>
                {isAr ? 'توجد بيانات بالفعل' : 'Data already exists'}
              </p>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#78350f' }}>
                {isAr
                  ? 'الـ seed آمن للتشغيل مرة أخرى — يتحقق من التكرار ويتخطى الموجود'
                  : 'The seed is safe to re-run — it checks for duplicates and skips existing records'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Existing counts */}
      {counts && (
        <div style={{ ...card, marginBottom: 20 }}>
          <h3 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'الداتا الحالية' : 'Current Data'}
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {Object.entries(counts).map(([key, val]) => (
              <div key={key} style={{
                padding: '6px 12px', borderRadius: 8,
                background: val > 0 ? '#dcfce7' : '#f1f5f9',
                border: `1px solid ${val > 0 ? '#86efac' : '#e2e8f0'}`,
                fontSize: 12,
              }}>
                <span style={{ fontWeight: 700, color: val > 0 ? '#15803d' : '#94a3b8' }}>{val}</span>
                {' '}
                <span style={{ color: '#64748b' }}>{key}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Seed plan */}
      <div style={{ ...card, marginBottom: 20 }}>
        <h3 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700, color: 'var(--color-navy)' }}>
          {isAr ? 'ما سيتم إضافته' : 'What will be seeded'}
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
          {SEED_PLAN.map(item => (
            <div key={item.label.en} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 12px', background: '#f8fafc', borderRadius: 8,
              border: '1px solid var(--color-border)',
            }}>
              <span style={{ fontSize: 18 }}>{item.icon}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-navy)', lineHeight: 1 }}>
                  {item.count}
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  {isAr ? item.label.ar : item.label.en}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Sprint 1M: Context note — generic, no real org names ── */}
        <div style={{ marginTop: 14, padding: '10px 14px', background: '#f0f9ff', borderRadius: 8, fontSize: 12, color: '#0369a1' }}>
          <strong>{isAr ? 'السياق:' : 'Context:'}</strong>{' '}
          {isAr
            ? '3 عملاء نموذجيون وهميون (سيناريو PMO عام) — مع أهداف ومخاطر وقرارات مرتبطة. لا تمثّل هذه البيانات أي مؤسسة حقيقية.'
            : '3 fictional generic clients (general PMO scenario) — with linked goals, risks, and decisions. These do not represent any real organisation.'}
        </div>
      </div>

      {/* Progress */}
      {running && progress && (
        <div style={{ ...card, marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13 }}>
            <span style={{ fontWeight: 600, color: 'var(--color-navy)' }}>{progress.step}</span>
            <span style={{ color: '#64748b' }}>{progress.done}/{progress.total}</span>
          </div>
          <div style={{ height: 6, background: '#e2e8f4', borderRadius: 3, overflow: 'hidden' }}>
            <div style={{
              height: '100%', borderRadius: 3, background: 'var(--color-gold, #c9983a)',
              width: progress.total > 0 ? `${(progress.done / progress.total) * 100}%` : '0%',
              transition: 'width 0.3s',
            }} />
          </div>
        </div>
      )}

      {/* Result */}
      {result && (
        <div style={{
          ...card, marginBottom: 20,
          borderColor: result.success ? '#86efac' : '#fca5a5',
          background: result.success ? '#f0fdf4' : '#fef2f2',
        }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 22 }}>{result.success ? '✅' : '❌'}</span>
            <div>
              <p style={{ margin: 0, fontWeight: 700, fontSize: 14, color: result.success ? '#15803d' : '#dc2626' }}>
                {result.success
                  ? (isAr ? 'اكتمل بنجاح' : 'Completed successfully')
                  : (isAr ? 'اكتمل مع أخطاء' : 'Completed with errors')}
              </p>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#374151' }}>{result.summary}</p>
              {result.errors.length > 0 && (
                <ul style={{ margin: '8px 0 0', paddingInlineStart: 18, fontSize: 12, color: '#dc2626' }}>
                  {result.errors.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}
                  {result.errors.length > 5 && <li>...{result.errors.length - 5} more</li>}
                </ul>
              )}
            </div>
          </div>

          {result.success && (
            <div style={{ marginTop: 14, display: 'flex', gap: 10 }}>
              <button onClick={() => router.push('/clients')} style={btnPrimary}>
                {isAr ? '🏢 افتح قائمة العملاء' : '🏢 View Clients'}
              </button>
              <button onClick={() => router.push('/projects')} style={btnSecondary}>
                {isAr ? '📋 المشاريع' : '📋 Projects'}
              </button>
              <button onClick={() => router.push('/dashboard')} style={btnSecondary}>
                {isAr ? '🏠 الرئيسية' : '🏠 Dashboard'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Action button */}
      {!running && !result && (
        <button
          onClick={handleSeed}
          style={{
            ...btnPrimary,
            padding: '12px 28px', fontSize: 15,
            background: alreadyHasData ? '#6d28d9' : 'var(--color-navy)',
          }}
        >
          {alreadyHasData
            ? (isAr ? '🔄 إعادة تشغيل الـ Seed' : '🔄 Re-run Seed')
            : (isAr ? '🌱 تشغيل البيانات التجريبية' : '🌱 Run Demo Seed Data')}
        </button>
      )}

      {running && (
        <button disabled style={{ ...btnPrimary, opacity: 0.6, padding: '12px 28px', fontSize: 15 }}>
          {isAr ? '⏳ جارٍ التشغيل...' : '⏳ Running...'}
        </button>
      )}

      {result && (
        <button onClick={() => setResult(null)} style={btnSecondary}>
          {isAr ? 'تشغيل مرة أخرى' : 'Run again'}
        </button>
      )}

      {/* ── Sprint 1M: Footer note ── */}
      <div style={{
        marginTop: 24, padding: '12px 16px',
        background: '#f9fafb', border: '1px solid #e5e7eb',
        borderRadius: 8, fontSize: 11, color: '#6b7280', lineHeight: 1.7,
      }}>
        ℹ️ {isAr
          ? 'لإضافة بيانات مؤسستك الحقيقية: استخدم مساحة PMO التقنية لإدخال الكيانات التنظيمية يدوياً، أو استخدم أداة الاستيراد لرفع ملفات Excel/CSV.'
          : 'To add your real organisation data: use the ICT PMO Workspace to enter org entities manually, or use the Import tool to upload Excel/CSV files.'}
      </div>
    </div>
    </AppShell>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Spinner({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <span style={{ color: '#94a3b8' }}>{isAr ? 'جارٍ التحميل...' : 'Loading...'}</span>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const card: React.CSSProperties = {
  background:   '#fff',
  border:       '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 12, padding: 20,
  boxShadow:    '0 1px 4px rgba(15,31,61,0.06)',
};

const btnPrimary: React.CSSProperties = {
  padding: '9px 20px', fontSize: 13, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};

const btnSecondary: React.CSSProperties = {
  padding: '9px 20px', fontSize: 13, fontWeight: 500,
  background: 'transparent', color: 'var(--color-navy, #0f1f3d)',
  border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 8, cursor: 'pointer',
};

const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  color: '#64748b', fontSize: 13, padding: 0,
};
