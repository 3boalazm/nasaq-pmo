'use client';

/**
 * Demo seed — UI v2. Form sections, alerts and a progress bar for the seed run.
 */

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2, UserRound, Target, Gavel, BarChart3, Rocket, ClipboardList, ShieldAlert, TrendingUp,
  Ban, FolderOpen, TriangleAlert, CheckCircle2, XCircle, Lock, Info, Sprout, RotateCw, Home, FolderKanban,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { runSeed, getExistingCounts, type SeedProgress } from '@/lib/services/seedService';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, FormSection, Alert, Button, Chip, IconTile, Stagger, Rise, Spinner, EmptyState, motion, EASE, fmtNum, cn,
  type Lang,
} from '@/components/nq';

// ─── Seed plan (for preview) ──────────────────────────────────────────────────

const SEED_PLAN = [
  { Icon: Building2,     label: { ar: 'عملاء',           en: 'Clients' },      count: 3 },
  { Icon: UserRound,     label: { ar: 'أصحاب مصلحة',     en: 'Stakeholders' }, count: 6 },
  { Icon: Target,        label: { ar: 'أهداف العملاء',    en: 'Client goals' }, count: 6 },
  { Icon: Gavel,         label: { ar: 'قرارات',           en: 'Decisions' },    count: 3 },
  { Icon: BarChart3,     label: { ar: 'أهداف استراتيجية', en: 'Objectives' },   count: 5 },
  { Icon: Rocket,        label: { ar: 'مبادرات',          en: 'Initiatives' },  count: 4 },
  { Icon: ClipboardList, label: { ar: 'مشاريع',           en: 'Projects' },     count: 4 },
  { Icon: ShieldAlert,   label: { ar: 'مخاطر',            en: 'Risks' },        count: 3 },
  { Icon: TrendingUp,    label: { ar: 'فوائد ومنافع',     en: 'Benefits' },     count: 3 },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SeedPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const router = useRouter();
  const lang: Lang = locale;
  const isAr = lang === 'ar';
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

  if (isLoading) {
    return (
      <div className="min-h-[300px] grid place-items-center" dir={dir}>
        <span className="inline-flex items-center gap-2 text-[13px] text-ink-3"><Spinner />{isAr ? 'جارٍ التحميل…' : 'Loading…'}</span>
      </div>
    );
  }

  if (!canSeed) {
    return (
      <div dir={dir} className="min-h-screen grid place-items-center px-4">
        <div className="w-full max-w-md rounded-card bg-surface border border-line/70 shadow-card p-6">
          <EmptyState lang={lang} icon={<Lock className="size-6" />}
            title={isAr ? 'وصول مقيَّد' : 'Restricted access'}
            body={isAr ? 'هذه الصفحة متاحة لمديري النظام فقط.' : 'This page is available to system administrators only.'}
            action={<Button onClick={() => router.push('/dashboard')} icon={<Home className="size-4" />}>{isAr ? 'العودة إلى الرئيسية' : 'Back to dashboard'}</Button>} />
        </div>
      </div>
    );
  }

  const alreadyHasData = counts && Object.values(counts).some(v => v > 0);
  const pct = progress && progress.total > 0 ? (progress.done / progress.total) * 100 : 0;

  return (
    <AppShell pageTitle={{ ar: 'البيانات التجريبية', en: 'Seed Data' }}>
      <PageHeader
        back="/dashboard"
        crumbs={[{ label: isAr ? 'الرئيسية' : 'Dashboard', href: '/dashboard' }, { label: isAr ? 'بيانات تجريبية' : 'Demo seed data' }]}
        title={isAr ? 'بيانات تجريبية' : 'Demo seed data'}
        subtitle={isAr ? 'يملأ قاعدة البيانات ببيانات نموذجية لاختبار المنصة وعرضها.' : 'Populates the database with sample data for testing and demo purposes.'}
      />

      <Stagger className="space-y-4 max-w-3xl">
        {/* ── Sprint 1M: Prominent DEMO-ONLY warning ── */}
        <Rise>
          <Alert tone="bad" icon={<Ban className="size-4" />} className="border-2">
            <strong className="block text-[13.5px] mb-1">{isAr ? 'بيانات تجريبية فقط — لا تُستخدم في بيئة الإنتاج' : 'Demo data only — do not use for production'}</strong>
            {isAr
              ? 'هذه البيانات نموذجية وهمية لأغراض الاختبار والعرض. يجب إدخال بيانات مؤسستك الحقيقية يدويًا أو استيرادها عبر الأداة المخصصة.'
              : 'This is fictional sample data for testing and demo purposes only. Your real organization data must be entered manually or imported via the dedicated import tool.'}
          </Alert>
        </Rise>

        {/* ── Sprint 1M: Classification separation note ── */}
        <Rise>
          <Alert tone="info" icon={<FolderOpen className="size-4" />}>
            <strong>{isAr ? 'تصنيف البيانات التجريبية:' : 'Demo data classification:'}</strong>
            <ul className="list-disc ps-4 mt-1.5 space-y-0.5">
              <li>{isAr ? 'مشاريع العملاء (client_engagement): نماذج تنفيذية وهمية للعملاء — المصدر: seed' : 'Client engagement projects: fictional implementation samples — source: seed'}</li>
              <li>{isAr ? 'محفظة المشاريع (portfolio_project): تُضاف لاحقًا عبر الاستيراد من Excel/CSV' : 'Portfolio projects: will be added later via Excel/CSV import — not included in this seed'}</li>
            </ul>
          </Alert>
        </Rise>

        {/* Existing data warning */}
        {alreadyHasData && (
          <Rise>
            <Alert tone="warn" icon={<TriangleAlert className="size-4" />}>
              <strong className="block">{isAr ? 'توجد بيانات بالفعل' : 'Data already exists'}</strong>
              {isAr ? 'يمكن إعادة التشغيل بأمان؛ إذ يتحقق الإجراء من التكرار ويتخطى السجلات الموجودة.' : 'The seed is safe to re-run — it checks for duplicates and skips existing records.'}
            </Alert>
          </Rise>
        )}

        {/* Existing counts */}
        {counts && (
          <Rise>
            <FormSection title={isAr ? 'البيانات الحالية' : 'Current data'}>
              <div className="flex flex-wrap gap-2">
                {Object.entries(counts).map(([key, val]) => (
                  <Chip key={key} tone={val > 0 ? 'ok' : 'neutral'}>
                    <span className="num font-semibold">{val}</span> {key}
                  </Chip>
                ))}
              </div>
            </FormSection>
          </Rise>
        )}

        {/* Seed plan */}
        <Rise>
          <FormSection step={1} title={isAr ? 'ما سيتم إضافته' : 'What will be seeded'}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SEED_PLAN.map(item => (
                <div key={item.label.en} className="flex items-center gap-3 rounded-inner bg-surface-2 border border-line/70 px-3 py-2.5">
                  <IconTile size={34}><item.Icon className="size-4" /></IconTile>
                  <div className="min-w-0">
                    <div className="num text-[18px] font-light leading-none">{item.count}</div>
                    <div className="text-[11.5px] text-ink-3 mt-1 truncate">{isAr ? item.label.ar : item.label.en}</div>
                  </div>
                </div>
              ))}
            </div>
            {/* ── Sprint 1M: Context note — generic, no real org names ── */}
            <Alert tone="info" className="mt-4">
              <strong>{isAr ? 'السياق:' : 'Context:'}</strong>{' '}
              {isAr
                ? 'ثلاثة عملاء نموذجيين وهميين (سيناريو PMO عام) مع أهداف ومخاطر وقرارات مرتبطة. لا تمثل هذه البيانات أي مؤسسة حقيقية.'
                : '3 fictional generic clients (general PMO scenario) — with linked goals, risks, and decisions. These do not represent any real organization.'}
            </Alert>
          </FormSection>
        </Rise>

        {/* Progress */}
        {running && progress && (
          <Rise>
            <div className="rounded-card bg-surface border border-line/70 p-5">
              <div className="flex justify-between gap-3 mb-2 text-[13px]">
                <span className="font-medium">{progress.step}</span>
                <span className="num text-ink-3">{progress.done}/{progress.total}</span>
              </div>
              <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
                <motion.div className="h-full rounded-full bg-brand" initial={false} animate={{ width: `${pct}%` }} transition={{ duration: 0.3, ease: EASE }} />
              </div>
            </div>
          </Rise>
        )}

        {/* Result */}
        {result && (
          <Rise>
            <FormSection step={2} title={
              <span className={cn('inline-flex items-center gap-2', result.success ? 'text-ok' : 'text-bad')}>
                {result.success ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
                {result.success ? (isAr ? 'اكتمل بنجاح' : 'Completed successfully') : (isAr ? 'اكتمل مع أخطاء' : 'Completed with errors')}
              </span>
            }>
              <p className="text-[13px] text-ink-2">{result.summary}</p>
              {result.errors.length > 0 && (
                <Alert tone="bad" className="mt-3">
                  <ul className="list-disc ps-4 space-y-0.5">
                    {result.errors.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}
                    {result.errors.length > 5 && <li>{isAr ? `…و${fmtNum(result.errors.length - 5, lang)} أخرى` : `...${result.errors.length - 5} more`}</li>}
                  </ul>
                </Alert>
              )}
              {result.success && (
                <div className="flex flex-wrap gap-2 mt-4">
                  <Button onClick={() => router.push('/clients')} icon={<Building2 className="size-4" />}>{isAr ? 'افتح قائمة العملاء' : 'View clients'}</Button>
                  <Button variant="secondary" onClick={() => router.push('/projects')} icon={<FolderKanban className="size-4" />}>{isAr ? 'المشاريع' : 'Projects'}</Button>
                  <Button variant="secondary" onClick={() => router.push('/dashboard')} icon={<Home className="size-4" />}>{isAr ? 'الرئيسية' : 'Dashboard'}</Button>
                </div>
              )}
            </FormSection>
          </Rise>
        )}

        {/* Action button */}
        <Rise>
          {!running && !result && (
            <Button size="lg" variant={alreadyHasData ? 'dark' : 'primary'} onClick={handleSeed} icon={alreadyHasData ? <RotateCw className="size-4" /> : <Sprout className="size-4" />}>
              {alreadyHasData
                ? (isAr ? 'إعادة تشغيل البيانات التجريبية' : 'Re-run seed')
                : (isAr ? 'تشغيل البيانات التجريبية' : 'Run demo seed data')}
            </Button>
          )}
          {running && (
            <Button size="lg" loading disabled>{isAr ? 'جارٍ التشغيل…' : 'Running…'}</Button>
          )}
          {result && (
            <Button variant="secondary" onClick={() => setResult(null)} icon={<RotateCw className="size-4" />}>{isAr ? 'تشغيل مرة أخرى' : 'Run again'}</Button>
          )}
        </Rise>

        {/* ── Sprint 1M: Footer note ── */}
        <Rise>
          <div className="flex items-start gap-2 rounded-inner bg-surface-2 border border-line px-4 py-3 text-[11.5px] text-ink-3 leading-relaxed">
            <Info className="size-4 shrink-0 mt-0.5" />
            {isAr
              ? 'لإضافة بيانات مؤسستك الحقيقية، استخدم مساحة PMO التقنية لإدخال الكيانات التنظيمية يدويًا، أو أداة الاستيراد لرفع ملفات Excel/CSV.'
              : 'To add your real organization data, use the ICT PMO workspace to enter org entities manually, or the import tool to upload Excel/CSV files.'}
          </div>
        </Rise>
      </Stagger>
    </AppShell>
  );
}
