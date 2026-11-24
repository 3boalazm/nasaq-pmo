'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import PortfolioImportStepNav from '@/components/projects/import/PortfolioImportStepNav';
import { commitPortfolioImport } from '@/lib/services/portfolioImportCommitService';

/* ─── Inferred types — not exported from their modules ──────────── */
/* CommitResult: shape inferred from the service return type          */
type CommitResult = Awaited<ReturnType<typeof commitPortfolioImport>>;
/* NormalizedProjectRow: fallback — actual type not exported          */
type NormalizedProjectRow = Record<string, unknown>;

/* ─── Page title ─────────────────────────────────────────────────── */
const PAGE_TITLE = { ar: 'تأكيد وتنفيذ الاستيراد', en: 'Confirm & Commit Import' };

/* ─── Session storage keys ───────────────────────────────────────── */
const SESSION_PREVIEW_KEY = 'pmo_import_preview';
const SESSION_MAPPING_KEY = 'pmo_import_mapping';
const SESSION_SOURCE_KEY  = 'pmo_import_source';

/* ─── Safety checklist ───────────────────────────────────────────── */
const CHECKLIST_ITEMS = [
  {
    key: 'reviewed',
    ar:  'راجعتُ البيانات في شاشة المعاينة وتأكدتُ من صحتها',
    en:  'I have reviewed all data in the Preview screen and confirmed accuracy',
  },
  {
    key: 'mapped',
    ar:  'جميع الحقول المطلوبة تم تعيينها بشكل صحيح',
    en:  'All required fields are correctly mapped',
  },
  {
    key: 'noErrors',
    ar:  'لا توجد أخطاء تحقق حرجة تمنع إتمام الاستيراد',
    en:  'No critical validation errors are blocking the import',
  },
  {
    key: 'readiness',
    ar:  'بوابة تقييم الاستعداد المسبق تم اجتيازها بنجاح',
    en:  'The pre-import readiness gate has been passed',
  },
  {
    key: 'idempotency',
    ar:  'أفهم أن المشاريع المستوردة ستحصل على projectSource:"import" ولن تُكرَّر',
    en:  'I understand imported projects get projectSource:"import" and are idempotent',
  },
  {
    key: 'authorize',
    ar:  'أُفوِّض هذا الاستيراد بصفتي مدير المنظمة وأتحمل مسؤولية البيانات الناتجة',
    en:  'I authorize this import as org_admin and accept responsibility for the data',
  },
] as const;

type ChecklistKey = typeof CHECKLIST_ITEMS[number]['key'];
type CommitPhase  = 'idle' | 'committing' | 'success' | 'error';

/* ─── Copy ───────────────────────────────────────────────────────── */
const copy = {
  ar: {
    sectionChecklist: 'قائمة التحقق الإلزامية',
    checklistNote:    'يجب إكمال جميع البنود قبل تفعيل زر التنفيذ.',
    sectionSummary:   'ملخص ما سيتم استيراده',
    rowsReady:        (n: number) => `${n} مشروع جاهز للاستيراد`,
    rowsNone:         'لا توجد بيانات — عد إلى خطوة المعاينة',
    sectionCommit:    'تنفيذ الاستيراد',
    adminOnly:        '🔐 هذا الإجراء متاح لمدير المنظمة (org_admin) فقط',
    notAdmin:         'ليس لديك صلاحية التنفيذ. تواصل مع مدير المنظمة.',
    btnCommit:        'تنفيذ الاستيراد',
    btnCommitting:    'جارٍ الاستيراد…',
    btnBack:          'العودة',
    btnDone:          'انتقل إلى المشاريع',
    successTitle:     '✅ اكتمل الاستيراد بنجاح',
    successInserted:  (n: number) => `تم إنشاء ${n} مشروع`,
    successSkipped:   (n: number) => `تم تخطي ${n} (موجود مسبقاً)`,
    errorTitle:       '❌ فشل الاستيراد',
    errorRetry:       'يمكنك العودة والمحاولة مجدداً.',
    warningFinal:     '⚠️ هذا الإجراء لا يمكن التراجع عنه.',
    mustCheckAll:     'أكمل قائمة التحقق أولاً.',
  },
  en: {
    sectionChecklist: 'Mandatory Safety Checklist',
    checklistNote:    'All items must be acknowledged before the commit button is enabled.',
    sectionSummary:   'Import Summary',
    rowsReady:        (n: number) => `${n} project${n !== 1 ? 's' : ''} ready to import`,
    rowsNone:         'No preview data — return to the Preview step',
    sectionCommit:    'Execute Import',
    adminOnly:        '🔐 Restricted to org_admin role only',
    notAdmin:         'You do not have permission to execute this import.',
    btnCommit:        'Commit Import Now',
    btnCommitting:    'Importing…',
    btnBack:          'Back to Preview',
    btnDone:          'Go to Projects',
    successTitle:     '✅ Import completed successfully',
    successInserted:  (n: number) => `${n} new project${n !== 1 ? 's' : ''} created`,
    successSkipped:   (n: number) => `${n} skipped (already exist${n === 1 ? 's' : ''})`,
    errorTitle:       '❌ Import failed',
    errorRetry:       'You may go back and retry.',
    warningFinal:     '⚠️ This action cannot be undone.',
    mustCheckAll:     'Complete the safety checklist first.',
  },
} as const;

/* ─── Helper: resolve actor id from profile safely ───────────────── */
function resolveActorId(profile: unknown): string {
  if (!profile || typeof profile !== 'object') return 'system';
  const p = profile as Record<string, unknown>;
  return (
    (typeof p.uid      === 'string' ? p.uid      : undefined) ??
    (typeof p.userId   === 'string' ? p.userId   : undefined) ??
    (typeof p.id       === 'string' ? p.id       : undefined) ??
    'system'
  );
}

/* ─── Checklist row ──────────────────────────────────────────────── */
function ChecklistRow({
  item, checked, onChange, disabled, isAr,
}: {
  item:     typeof CHECKLIST_ITEMS[number];
  checked:  boolean;
  onChange: (key: ChecklistKey, val: boolean) => void;
  disabled: boolean;
  isAr:     boolean;
}) {
  return (
    <label style={{
      display:       'flex',
      alignItems:    'flex-start',
      gap:           12,
      padding:       '12px 16px',
      background:    checked ? '#f0fdf4' : '#fafafa',
      border:        `1.5px solid ${checked ? '#86efac' : '#e5e7eb'}`,
      borderRadius:  10,
      cursor:        disabled ? 'not-allowed' : 'pointer',
      transition:    'all 0.14s',
      opacity:       disabled ? 0.6 : 1,
      flexDirection: isAr ? 'row-reverse' : 'row',
    }}>
      <div style={{
        width:          20,
        height:         20,
        borderRadius:   6,
        border:         `2px solid ${checked ? '#22c55e' : '#d1d5db'}`,
        background:     checked ? '#22c55e' : '#fff',
        flexShrink:     0,
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
        marginTop:      1,
        transition:     'all 0.12s',
      }}>
        {checked && (
          <svg width="11" height="9" viewBox="0 0 11 9" fill="none">
            <path d="M1 4L4 7.5L10 1" stroke="#fff" strokeWidth="1.8"
              strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(item.key as ChecklistKey, e.target.checked)}
        style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }}
      />
      <span style={{
        fontSize:  13,
        fontWeight: 500,
        color:     checked ? '#15803d' : '#374151',
        lineHeight: 1.5,
        textAlign: isAr ? 'right' : 'left',
      }}>
        {isAr ? item.ar : item.en}
      </span>
    </label>
  );
}

/* ─── Section title ──────────────────────────────────────────────── */
function SectionTitle({ children, isAr }: { children: React.ReactNode; isAr: boolean }) {
  return (
    <div style={{
      fontSize:      12,
      fontWeight:    800,
      color:         'var(--color-text-muted, #6b7280)',
      letterSpacing: '0.07em',
      textTransform: 'uppercase',
      marginBottom:  12,
      textAlign:     isAr ? 'right' : 'left',
    }}>
      {children}
    </div>
  );
}

/* ─── Card wrapper ───────────────────────────────────────────────── */
function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      background:   '#fff',
      border:       '1px solid var(--color-border, #e5e7eb)',
      borderRadius: 14,
      padding:      20,
      ...style,
    }}>
      {children}
    </div>
  );
}

/* ─── Main page ──────────────────────────────────────────────────── */
export default function PortfolioImportConfirmPage() {
  const { profile, locale } = useAuth();
  const router = useRouter();

  const isAr    = locale === 'ar';
  const dir     = isAr ? 'rtl' : 'ltr';
  const t       = copy[isAr ? 'ar' : 'en'];
  const isAdmin = (profile?.role === 'org_admin' || profile?.role === 'platform_admin');
  const actorId = resolveActorId(profile);

  const [checked,      setChecked]      = useState<Partial<Record<ChecklistKey, boolean>>>({});
  const [previewRows,  setPreviewRows]  = useState<NormalizedProjectRow[]>([]);
  const [phase,        setPhase]        = useState<CommitPhase>('idle');
  const [result,       setResult]       = useState<CommitResult | null>(null);
  const [errorMsg,     setErrorMsg]     = useState<string | null>(null);

  /* Load preview rows from session */
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_PREVIEW_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setPreviewRows(parsed);
      }
    } catch { /* session empty — rowsNone shown */ }
  }, []);

  const allChecked = CHECKLIST_ITEMS.every(item => checked[item.key as ChecklistKey]);
  const hasRows    = previewRows.length > 0;
  const canCommit  = isAdmin && allChecked && hasRows && phase === 'idle';

  const toggle = useCallback((key: ChecklistKey, val: boolean) => {
    setChecked(prev => ({ ...prev, [key]: val }));
  }, []);

  /* ── Execute commit ── */
  async function handleCommit() {
    if (!canCommit || !profile?.orgId || !actorId) return;

    setPhase('committing');
    setErrorMsg(null);

    try {
      /* commitPortfolioImport = alias for commitPortfolioImportPreview (Sprint 3B-3)
         Signature: (orgId: string, rows: NormalizedProjectRow[]) */
      const res = await (commitPortfolioImport as any)(profile.orgId, previewRows);

      setResult(res);
      setPhase('success');

      /* Clean up session after successful commit */
      sessionStorage.removeItem(SESSION_PREVIEW_KEY);
      sessionStorage.removeItem(SESSION_MAPPING_KEY);
      sessionStorage.removeItem(SESSION_SOURCE_KEY);

    } catch (err) {
      setPhase('error');
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  /* ─────────────────────────────────────── RENDER ── */
  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div style={{ display:'flex', flexDirection:'column', gap:20, maxWidth:760, margin:'0 auto' }} dir={dir}>

        <PortfolioImportStepNav currentStep="confirm" />

        {/* ── SUCCESS ── */}
        {phase === 'success' && result && (
          <div style={{
            background:    '#f0fdf4',
            border:        '1.5px solid #86efac',
            borderRadius:  16,
            padding:       32,
            textAlign:     'center',
            display:       'flex',
            flexDirection: 'column',
            alignItems:    'center',
            gap:           12,
          }}>
            <div style={{ fontSize: 36 }}>✅</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#15803d' }}>
              {t.successTitle}
            </div>
            <div style={{ display:'flex', gap:16, flexWrap:'wrap', justifyContent:'center' }}>
              {typeof (result as unknown as Record<string, unknown>).inserted === 'number' && (
                <span style={{ fontSize:14, fontWeight:700, color:'#059669' }}>
                  {t.successInserted((result as unknown as Record<string, unknown>).inserted as number)}
                </span>
              )}
              {typeof (result as unknown as Record<string, unknown>).skipped === 'number' &&
               ((result as unknown as Record<string, unknown>).skipped as number) > 0 && (
                <span style={{ fontSize:14, color:'#6b7280' }}>
                  {t.successSkipped((result as unknown as Record<string, unknown>).skipped as number)}
                </span>
              )}
            </div>
            {Array.isArray((result as unknown as Record<string, unknown>).errors) &&
             ((result as unknown as Record<string, unknown>).errors as string[]).length > 0 && (
              <div style={{ fontSize:12, color:'#dc2626' }}>
                {((result as unknown as Record<string, unknown>).errors as string[]).slice(0, 3).join(' · ')}
              </div>
            )}
            <button
              onClick={() => router.push('/projects')}
              style={{
                marginTop: 16, padding:'10px 28px', borderRadius:10,
                background:'#2563eb', color:'#fff', border:'none',
                fontSize:14, fontWeight:700, cursor:'pointer',
              }}
            >
              {t.btnDone}
            </button>
          </div>
        )}

        {/* ── NORMAL / ERROR ── */}
        {phase !== 'success' && (
          <>
            {/* Summary */}
            <Card>
              <SectionTitle isAr={isAr}>{t.sectionSummary}</SectionTitle>
              <div style={{ display:'flex', alignItems:'center', gap:10, fontSize:15, fontWeight:700,
                color: hasRows ? '#2563eb' : '#9ca3af' }}>
                <span style={{ fontSize:20 }}>{hasRows ? '📦' : '📭'}</span>
                {hasRows ? t.rowsReady(previewRows.length) : t.rowsNone}
              </div>
            </Card>

            {/* Checklist */}
            <Card>
              <SectionTitle isAr={isAr}>{t.sectionChecklist}</SectionTitle>
              <p style={{ fontSize:12, color:'var(--color-text-muted,#9ca3af)',
                marginBottom:14, marginTop:0, textAlign: isAr ? 'right' : 'left' }}>
                {t.checklistNote}
              </p>
              <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                {CHECKLIST_ITEMS.map(item => (
                  <ChecklistRow
                    key={item.key}
                    item={item}
                    checked={!!checked[item.key as ChecklistKey]}
                    onChange={toggle}
                    disabled={phase === 'committing'}
                    isAr={isAr}
                  />
                ))}
              </div>
            </Card>

            {/* Commit */}
            <Card>
              <SectionTitle isAr={isAr}>{t.sectionCommit}</SectionTitle>

              {/* Admin-only badge */}
              <div style={{ padding:'9px 14px', background:'#eff6ff', borderRadius:8,
                fontSize:12, fontWeight:600, color:'#1d4ed8',
                marginBottom:14, textAlign: isAr ? 'right' : 'left' }}>
                {t.adminOnly}
              </div>

              {/* Not-admin notice */}
              {!isAdmin && (
                <div style={{ padding:'10px 14px', background:'#fef2f2',
                  border:'1px solid #fca5a5', borderRadius:8,
                  fontSize:13, color:'#991b1b',
                  marginBottom:14, textAlign: isAr ? 'right' : 'left' }}>
                  {t.notAdmin}
                </div>
              )}

              {/* Irreversible warning */}
              {isAdmin && (
                <div style={{ padding:'9px 14px', background:'#fefce8',
                  border:'1px solid #fde047', borderRadius:8,
                  fontSize:12, fontWeight:600, color:'#713f12',
                  marginBottom:14, textAlign: isAr ? 'right' : 'left' }}>
                  {t.warningFinal}
                </div>
              )}

              {/* Error state */}
              {phase === 'error' && errorMsg && (
                <div style={{ padding:'12px 16px', background:'#fef2f2',
                  border:'1px solid #fca5a5', borderRadius:10, marginBottom:14 }}>
                  <div style={{ fontSize:14, fontWeight:700, color:'#b91c1c', marginBottom:4 }}>
                    {t.errorTitle}
                  </div>
                  <div style={{ fontSize:12, color:'#dc2626' }}>{errorMsg}</div>
                  <div style={{ fontSize:12, color:'#6b7280', marginTop:6 }}>{t.errorRetry}</div>
                </div>
              )}

              {/* Buttons */}
              <div style={{ display:'flex', gap:12,
                flexDirection: isAr ? 'row-reverse' : 'row', flexWrap:'wrap' }}>

                <button
                  onClick={() => router.push('/projects/import/preview')}
                  disabled={phase === 'committing'}
                  style={{
                    padding:'10px 20px', borderRadius:10,
                    background:'var(--color-background-secondary,#f8fafc)',
                    border:'1px solid var(--color-border,#e5e7eb)',
                    color:'var(--color-text-secondary,#374151)',
                    fontSize:13, fontWeight:600,
                    cursor: phase === 'committing' ? 'not-allowed' : 'pointer',
                    opacity: phase === 'committing' ? 0.6 : 1,
                  }}
                >
                  {t.btnBack}
                </button>

                {/* Commit — visible only to admin */}
                {isAdmin && (
                  <button
                    onClick={handleCommit}
                    disabled={!canCommit}
                    title={!allChecked ? t.mustCheckAll : !hasRows ? t.rowsNone : undefined}
                    style={{
                      flex: 1,
                      padding: '11px 28px',
                      borderRadius: 10,
                      border: 'none',
                      fontSize: 14,
                      fontWeight: 800,
                      cursor: canCommit ? 'pointer' : 'not-allowed',
                      transition: 'background 0.15s, box-shadow 0.15s',
                      background: canCommit
                        ? 'linear-gradient(135deg,#1d4ed8,#2563eb)'
                        : '#e5e7eb',
                      color:     canCommit ? '#fff' : '#9ca3af',
                      boxShadow: canCommit ? '0 2px 12px rgba(37,99,235,.35)' : 'none',
                      display:   'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                    }}
                  >
                    {phase === 'committing'
                      ? <>{t.btnCommitting}</>
                      : <><span>🚀</span>{t.btnCommit}</>}
                  </button>
                )}
              </div>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
