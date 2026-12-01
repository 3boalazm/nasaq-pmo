'use client';

/**
 * Organization demo seed — UI v2. Form sections + alerts + progress, ref 4 (dark sub-nav).
 */

export const dynamic = 'force-dynamic';

import React, { useState } from 'react';
import {
  Ban, Building2, Network, Users2, Handshake, Timer, FlaskConical, FolderOpen, Link2, Lock, Info, CheckCircle2, TriangleAlert, XCircle,
} from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { OrgTabs } from '@/components/org/OrgTabs';
import { useAuth } from '@/lib/auth/AuthContext';
import { seedDemoICTPMOData } from '@/lib/services/organizationService';
import {
  PageHeader, FormSection, Alert, Button, IconTile, Stagger, Rise, StatStrip, motion, useReducedMotion, fmtNum, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'البيانات التجريبية — هيكل ICT النموذجي', en: 'Demo ICT Master Data Seed' };

// ── Sprint 1M: PLAN uses generic labels — no hardcoded real org names ──────────
// The actual data written to Firestore is controlled by seedDemoICTPMOData()
// in organizationService.ts. These labels describe what the function seeds.
const PLAN = [
  { Icon: Network,   ar: 'هيكل تنظيمي نموذجي لمركز ICT',          en: 'Demo ICT organizational structure',      count: 25 },
  { Icon: Building2, ar: 'مركز تقنية المعلومات (نموذجي)',          en: 'Demo ICT Center unit',                   count: 1  },
  { Icon: Network,   ar: 'الإدارات والوحدات والأقسام (نموذجية)',   en: 'Demo departments, units, and sections',  count: 22 },
  { Icon: Users2,    ar: 'اللجان التوجيهية والتنفيذية (نموذجية)',  en: 'Demo steering and executive committees', count: 5  },
  { Icon: Handshake, ar: 'الموردون (بيانات تجريبية)',               en: 'Vendors (demo placeholder data)',        count: 2  },
  { Icon: Timer,     ar: 'سياسات مستوى الخدمة SLA (نموذجية)',      en: 'Demo SLA policies',                      count: 3  },
];

/** Indeterminate bar while the seed runs (the service has no progress callback) */
function Working({ label }: { label: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="rounded-inner bg-surface-2 border border-line p-4">
      <div className="text-[12.5px] text-ink-2 mb-2">{label}</div>
      <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
        <motion.div className="h-full w-1/3 rounded-full bg-brand"
          animate={reduce ? undefined : { x: ['-100%', '300%'] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }} />
      </div>
    </div>
  );
}

export default function OrganizationSeedPage() {
  const { user, profile, locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';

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
      <PageHeader
        title={isAr ? 'تجهيز هيكل ICT التنظيمي النموذجي' : 'Demo ICT organizational structure seed'}
        subtitle={isAr
          ? 'تعبئة بيانات تجريبية نموذجية للهيكل التنظيمي واللجان والموردين وسياسات SLA لأغراض العرض والاختبار فقط. تُضاف بياناتك الرسمية عبر الإضافة اليدوية أو الاستيراد.'
          : 'Populate sample demo data for the organizational structure, committees, vendors and SLA policies, for demonstration and testing only. Your official data should be added manually or via import.'}
      />
      <OrgTabs lang={lang} />

      <Stagger className="space-y-4 max-w-3xl">
        {/* ── Sprint 1M: Prominent DEMO-ONLY warning (top of page) ── */}
        <Rise>
          <Alert tone="bad" icon={<Ban className="size-4" />} className="border-2">
            <strong className="block text-[13.5px] mb-1">{isAr ? 'بيانات تجريبية فقط — لا تُستخدم لاستيراد بيانات مؤسستك الحقيقية' : 'Demo data only — do not use it to import your real organization data'}</strong>
            {isAr
              ? 'هذه البيانات نموذجية وهمية لأغراض الاختبار والعرض. يجب إدخال بيانات الهيكل التنظيمي الحقيقية لمؤسستك يدويًا من مساحة PMO التقنية أو استيرادها عبر أداة الاستيراد.'
              : 'This is fictional placeholder data for testing and demonstration only. Your real organizational structure must be entered manually from the ICT PMO workspace or imported via the import tool.'}
          </Alert>
        </Rise>

        <Rise>
          <FormSection step={1} title={isAr ? 'البيانات التي ستُضاف (نموذجية)' : 'Data that will be seeded (demo only)'}>
            <ul className="divide-y divide-line">
              {PLAN.map((item, i) => (
                <li key={i} className="flex items-center gap-3 py-2.5">
                  <IconTile size={34} tone="neutral"><item.Icon className="size-4" /></IconTile>
                  <span className="flex-1 text-[13px]">{isAr ? item.ar : item.en}</span>
                  <span className="num min-w-9 h-7 px-2.5 rounded-full bg-surface-3 text-ink-2 text-[12px] font-medium grid place-items-center">{item.count}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-2 mt-4">
              {/* ── Sprint 1M: Separation note ── */}
              <Alert tone="info" icon={<FolderOpen className="size-4" />}>
                <strong>{isAr ? 'ملاحظة الفصل:' : 'Separation note:'}</strong>{' '}
                {isAr
                  ? 'يضيف هذا الإجراء بيانات الهيكل التنظيمي فقط (الكيانات واللجان والموردون وSLA). تُستورد مشاريع المحفظة التشغيلية والاستراتيجية بشكل منفصل عبر /projects/import.'
                  : 'This seed adds organizational master data only (entities, committees, vendors, SLAs). Operational and strategic portfolio projects are imported separately via /projects/import.'}
              </Alert>
              <Alert tone="warn" icon={<TriangleAlert className="size-4" />}>
                {isAr
                  ? 'بيانات تجريبية للعرض فقط، ولن تُضاف بيانات مؤسستك الحقيقية. تُضاف البيانات الرسمية يدويًا أو تُستورد لاحقًا.'
                  : 'Demo data only — this does not add your real organizational data. Official records must be entered manually or imported.'}
              </Alert>
              {/* ── Sprint 1M: Source marker ── */}
              <Alert tone="ok" icon={<Link2 className="size-4" />}>
                {isAr
                  ? 'تُصنَّف كل السجلات المضافة تلقائيًا بالمصدر source = seed، ويمكن تمييزها عن البيانات الحقيقية في أي وقت.'
                  : 'All seeded records are automatically marked as source = seed, so they are easy to tell apart from real organization data.'}
              </Alert>
            </div>
          </FormSection>
        </Rise>

        {/* Permission warning */}
        {!canSeed && (
          <Rise>
            <Alert tone="bad" icon={<Lock className="size-4" />}>
              {isAr ? 'يقتصر تشغيل هذه العملية على مدير النظام ومدير PMO.' : 'Only org_admin and pmo_director can run this operation'}
            </Alert>
          </Rise>
        )}

        {running && <Rise><Working label={isAr ? 'جارٍ التجهيز…' : 'Seeding…'} /></Rise>}

        {/* Result */}
        {result && (
          <Rise>
            <FormSection step={2} title={<span className="inline-flex items-center gap-2">{result.errors.length === 0 ? <CheckCircle2 className="size-4 text-ok" /> : <TriangleAlert className="size-4 text-warn" />}{isAr ? 'النتيجة' : 'Result'}</span>}>
              <StatStrip items={[
                { label: isAr ? 'تمت إضافته' : 'Seeded', value: fmtNum(result.seeded, lang) },
                { label: isAr ? 'موجود مسبقًا' : 'Skipped', value: fmtNum(result.skipped, lang) },
                ...(result.errors.length > 0 ? [{ label: isAr ? 'أخطاء' : 'Errors', value: fmtNum(result.errors.length, lang) }] : []),
              ]} />
              {result.errors.length > 0 && (
                <Alert tone="warn" className="mt-3">
                  <ul className="list-disc ps-4 space-y-0.5">{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                </Alert>
              )}
              {result.seeded > 0 && (
                <div className="flex flex-wrap gap-2 mt-4">
                  <Button href="/organization">{isAr ? 'عرض ملف المنظمة' : 'View organization profile'}</Button>
                  <Button variant="secondary" href="/organization/structure">{isAr ? 'الهيكل التنظيمي' : 'View structure'}</Button>
                </div>
              )}
            </FormSection>
          </Rise>
        )}

        {/* Error */}
        {error && <Rise><Alert tone="bad" icon={<XCircle className="size-4" />}>{error}</Alert></Rise>}

        {/* Action */}
        {canSeed && (
          <Rise>
            <Button size="lg" onClick={handleSeed} loading={running} icon={<FlaskConical className="size-4" />}>
              {running
                ? (isAr ? 'جارٍ التجهيز…' : 'Seeding…')
                : (isAr ? 'تشغيل البيانات التجريبية النموذجية' : 'Run demo data seed')}
            </Button>
          </Rise>
        )}

        {/* ── Sprint 1M: Footer guidance ── */}
        <Rise>
          <div className="flex items-start gap-2 rounded-inner bg-surface-2 border border-line px-4 py-3 text-[11.5px] text-ink-3 leading-relaxed">
            <Info className="size-4 shrink-0 mt-0.5" />
            {isAr
              ? 'لإضافة بيانات مؤسستك الحقيقية، استخدم صفحات الإضافة اليدوية في مساحة PMO التقنية (الكيانات، اللجان، الموردون، SLA).'
              : 'To add your real organization data, use the manual entry pages in the ICT PMO workspace (entities, committees, vendors, SLAs).'}
          </div>
        </Rise>
      </Stagger>
    </AppShell>
  );
}
