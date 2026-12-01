'use client';

/**
 * app/projects/import/confirm/page.tsx
 *
 * Portfolio import — confirmation & commit (UI v2).
 * Refs 11 (step nav), 5/18 (checklist), 15 (approval card).
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check, ShieldCheck, Lock, AlertTriangle, OctagonX, PackageCheck, PackageOpen, Rocket, ArrowRight, ArrowLeft,
  CheckCircle2, FolderKanban,
} from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { useAuth } from '@/lib/auth/AuthContext';
import PortfolioImportStepNav from '@/components/projects/import/PortfolioImportStepNav';
import { commitPortfolioImport } from '@/lib/services/portfolioImportCommitService';
import {
  PageHeader, Card, CardHead, Button, Alert, Chip, IconTile, Rise, Stagger, StatStrip, motion, EASE, SPRING, cn,
} from '@/components/nq';

/* ─── Inferred types — not exported from their modules ──────────── */
/* CommitResult: shape inferred from the service return type          */
type CommitResult = Awaited<ReturnType<typeof commitPortfolioImport>>;
/* NormalizedProjectRow: fallback — actual type not exported          */
type NormalizedProjectRow = Record<string, unknown>;

/* ─── Page title ─────────────────────────────────────────────────── */
const PAGE_TITLE = { ar: 'تأكيد الاستيراد وتنفيذه', en: 'Confirm & Commit Import' };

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
    ar:  'جميع الحقول المطلوبة مُطابَقة بشكل صحيح',
    en:  'All required fields are correctly mapped',
  },
  {
    key: 'noErrors',
    ar:  'لا توجد أخطاء تحقق حرجة تمنع إتمام الاستيراد',
    en:  'No critical validation errors are blocking the import',
  },
  {
    key: 'readiness',
    ar:  'اجتُيزت بوابة تقييم الجاهزية المسبقة بنجاح',
    en:  'The pre-import readiness gate has been passed',
  },
  {
    key: 'idempotency',
    ar:  'أدرك أن المشاريع المستوردة ستحمل projectSource:"import" ولن تُكرَّر',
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
    checklistDone:    (n: number, t: number) => `${n} من ${t} مكتملة`,
    sectionSummary:   'ملخص ما سيُستورد',
    rowsReady:        (n: number) => `${n} مشروع جاهز للاستيراد`,
    rowsNone:         'لا توجد بيانات، يُرجى العودة إلى خطوة المعاينة',
    sectionCommit:    'تنفيذ الاستيراد',
    adminOnly:        'هذا الإجراء متاح لمدير المنظمة (org_admin) فقط',
    notAdmin:         'ليست لديك صلاحية التنفيذ. يُرجى التواصل مع مدير المنظمة.',
    btnCommit:        'تنفيذ الاستيراد',
    btnCommitting:    'جارٍ الاستيراد…',
    btnBack:          'العودة',
    btnDone:          'الانتقال إلى المشاريع',
    successTitle:     'اكتمل الاستيراد بنجاح',
    successInserted:  (n: number) => `أُنشئ ${n} مشروع`,
    successSkipped:   (n: number) => `تم تخطي ${n} (موجود مسبقًا)`,
    inserted:         'مشاريع جديدة',
    skipped:          'تم تخطيها',
    errorTitle:       'تعذّر الاستيراد',
    errorRetry:       'يمكنك العودة والمحاولة مرة أخرى.',
    warningFinal:     'هذا الإجراء لا يمكن التراجع عنه.',
    mustCheckAll:     'أكمل قائمة التحقق أولًا.',
    pageSubtitle:     'الخطوة الأخيرة: راجِع الملخص وأكمل قائمة التحقق ثم نفّذ الاستيراد.',
  },
  en: {
    sectionChecklist: 'Mandatory Safety Checklist',
    checklistNote:    'All items must be acknowledged before the commit button is enabled.',
    checklistDone:    (n: number, t: number) => `${n} of ${t} done`,
    sectionSummary:   'Import Summary',
    rowsReady:        (n: number) => `${n} project${n !== 1 ? 's' : ''} ready to import`,
    rowsNone:         'No preview data — return to the Preview step',
    sectionCommit:    'Execute Import',
    adminOnly:        'Restricted to org_admin role only',
    notAdmin:         'You do not have permission to execute this import.',
    btnCommit:        'Commit Import Now',
    btnCommitting:    'Importing…',
    btnBack:          'Back to Preview',
    btnDone:          'Go to Projects',
    successTitle:     'Import completed successfully',
    successInserted:  (n: number) => `${n} new project${n !== 1 ? 's' : ''} created`,
    successSkipped:   (n: number) => `${n} skipped (already exist${n === 1 ? 's' : ''})`,
    inserted:         'New projects',
    skipped:          'Skipped',
    errorTitle:       'Import failed',
    errorRetry:       'You may go back and retry.',
    warningFinal:     'This action cannot be undone.',
    mustCheckAll:     'Complete the safety checklist first.',
    pageSubtitle:     'Final step: review the summary, complete the checklist, then commit the import.',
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
    <label className={cn(
      'relative flex items-start gap-3 rounded-inner border px-4 py-3 transition-colors select-none',
      checked ? 'border-ok/30 bg-ok/8' : 'border-line bg-surface-2 hover:border-line-strong',
      disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
    )}>
      <span className={cn(
        'mt-0.5 grid place-items-center size-5 rounded-md border-2 shrink-0 transition-colors',
        checked ? 'bg-ok border-ok text-white' : 'bg-surface border-line-strong',
      )}>
        {checked && (
          <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING}>
            <Check className="size-3.5" strokeWidth={3} />
          </motion.span>
        )}
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(item.key as ChecklistKey, e.target.checked)}
        className="sr-only"
      />
      <span className={cn('text-[13px] leading-relaxed', checked ? 'text-ink' : 'text-ink-2')}>
        {isAr ? item.ar : item.en}
      </span>
    </label>
  );
}

/* ─── Main page ──────────────────────────────────────────────────── */
export default function PortfolioImportConfirmPage() {
  const { profile, locale } = useAuth();
  const router = useRouter();

  const isAr    = locale === 'ar';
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
  const doneCount  = CHECKLIST_ITEMS.filter(item => checked[item.key as ChecklistKey]).length;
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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

  const res = result as unknown as Record<string, unknown> | null;
  const inserted = res && typeof res.inserted === 'number' ? res.inserted : null;
  const skipped  = res && typeof res.skipped === 'number' ? res.skipped : null;
  const errors   = res && Array.isArray(res.errors) ? (res.errors as string[]) : [];

  /* ─────────────────────────────────────── RENDER ── */
  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        back="/projects/import/preview"
        crumbs={[
          { label: isAr ? 'المشاريع' : 'Projects', href: '/projects' },
          { label: isAr ? 'الاستيراد' : 'Import', href: '/projects/import' },
          { label: isAr ? 'التأكيد' : 'Confirm' },
        ]}
        title={isAr ? PAGE_TITLE.ar : PAGE_TITLE.en}
        subtitle={t.pageSubtitle}
      />

      <PortfolioImportStepNav currentStep="confirm" />

      {/* ── SUCCESS — final confirmation card ── */}
      {phase === 'success' && result && (
        <Rise>
          <Card className="max-w-2xl mx-auto text-center py-10 px-6">
            <div className="relative mx-auto mb-5 w-fit">
              <div className="absolute inset-0 rounded-full bg-accent/50 blur-xl" />
              <motion.span
                initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5, ease: EASE }}
                className="relative grid place-items-center size-16 rounded-full bg-ok text-white"
              >
                <CheckCircle2 className="size-8" />
              </motion.span>
            </div>
            <h2 className="text-[22px] font-semibold text-ink">{t.successTitle}</h2>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-2 text-[13px]">
              {inserted != null && <span className="text-ok font-medium">{t.successInserted(inserted)}</span>}
              {skipped != null && skipped > 0 && <span className="text-ink-3">{t.successSkipped(skipped)}</span>}
            </div>
            {(inserted != null || skipped != null) && (
              <StatStrip
                className="mt-6 max-w-sm mx-auto"
                items={[
                  { label: t.inserted, value: inserted ?? '—' },
                  { label: t.skipped, value: skipped ?? '—' },
                ]}
              />
            )}
            {errors.length > 0 && (
              <Alert tone="bad" icon={<OctagonX className="size-4" />} className="mt-5 text-start">
                {errors.slice(0, 3).join(' · ')}
              </Alert>
            )}
            <Button size="lg" className="mt-7" icon={<FolderKanban className="size-4" />} onClick={() => router.push('/projects')}>
              {t.btnDone}
            </Button>
          </Card>
        </Rise>
      )}

      {/* ── NORMAL / ERROR ── */}
      {phase !== 'success' && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">

          {/* Checklist */}
          <Rise className="min-w-0">
            <Card>
              <CardHead
                icon={<ShieldCheck className="size-4" />}
                title={t.sectionChecklist}
                subtitle={t.checklistNote}
                action={<Chip tone={allChecked ? 'ok' : 'neutral'} size="xs">{t.checklistDone(doneCount, CHECKLIST_ITEMS.length)}</Chip>}
              />
              <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden mb-4">
                <motion.div
                  className="h-full rounded-full bg-ok"
                  initial={false}
                  animate={{ width: `${(doneCount / CHECKLIST_ITEMS.length) * 100}%` }}
                  transition={{ duration: 0.4, ease: EASE }}
                />
              </div>
              <Stagger className="flex flex-col gap-2">
                {CHECKLIST_ITEMS.map(item => (
                  <Rise key={item.key}>
                    <ChecklistRow
                      item={item}
                      checked={!!checked[item.key as ChecklistKey]}
                      onChange={toggle}
                      disabled={phase === 'committing'}
                      isAr={isAr}
                    />
                  </Rise>
                ))}
              </Stagger>
            </Card>
          </Rise>

          {/* Summary + commit (sticky on wide screens) */}
          <div className="flex flex-col gap-5 lg:sticky lg:top-20 min-w-0">
            <Rise>
              <Card>
                <CardHead title={t.sectionSummary} className="mb-3" />
                <div className="flex items-center gap-3">
                  <IconTile tone={hasRows ? 'brand' : 'neutral'} size={44}>
                    {hasRows ? <PackageCheck className="size-5" /> : <PackageOpen className="size-5" />}
                  </IconTile>
                  <div className={cn('text-[14px] font-semibold', hasRows ? 'text-ink' : 'text-ink-3')}>
                    {hasRows ? t.rowsReady(previewRows.length) : t.rowsNone}
                  </div>
                </div>
              </Card>
            </Rise>

            <Rise>
              <Card>
                <CardHead title={t.sectionCommit} className="mb-3" />
                <div className="flex flex-col gap-2.5">
                  <Alert tone="info" icon={<Lock className="size-4" />}>{t.adminOnly}</Alert>
                  {!isAdmin && <Alert tone="bad" icon={<OctagonX className="size-4" />}>{t.notAdmin}</Alert>}
                  {isAdmin && <Alert tone="warn" icon={<AlertTriangle className="size-4" />}>{t.warningFinal}</Alert>}
                  {phase === 'error' && errorMsg && (
                    <Alert tone="bad" icon={<OctagonX className="size-4" />}>
                      <strong className="block font-semibold">{t.errorTitle}</strong>
                      <span className="block text-bad break-words">{errorMsg}</span>
                      <span className="block text-ink-3 mt-1">{t.errorRetry}</span>
                    </Alert>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-line">
                  <Button
                    variant="secondary"
                    onClick={() => router.push('/projects/import/preview')}
                    disabled={phase === 'committing'}
                    icon={isAr ? <ArrowRight className="size-4" /> : <ArrowLeft className="size-4" />}
                  >
                    {t.btnBack}
                  </Button>

                  {/* Commit — visible only to admin */}
                  {isAdmin && (
                    <Button
                      className="flex-1"
                      onClick={handleCommit}
                      disabled={!canCommit}
                      loading={phase === 'committing'}
                      title={!allChecked ? t.mustCheckAll : !hasRows ? t.rowsNone : undefined}
                      icon={<Rocket className="size-4" />}
                    >
                      {phase === 'committing' ? t.btnCommitting : t.btnCommit}
                    </Button>
                  )}
                </div>
              </Card>
            </Rise>
          </div>
        </div>
      )}
    </AppShell>
  );
}
