"use client";
/**
 * app/projects/import/page.tsx
 *
 * Portfolio import — source selection (UI v2).
 * Refs 11 (JourneyStepper via PortfolioImportStepNav), 4 (dashed AddTile-style
 * drop zone), 1 (header). See docs/ui-v2/references.md.
 *
 * DEMO ONLY:
 *   - No file uploads
 *   - No CSV / Excel parsing
 *   - No Firestore writes
 *   - Source cards are "Coming Soon"
 *   - Links to the mapping and preview demo screens
 */

import { FileText, FileSpreadsheet, PenLine, UploadCloud, AlertTriangle, Columns3, ScanSearch, Code2 } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { AppShell } from "@/components/shell/Shell";
import PortfolioImportStepNav from "@/components/projects/import/PortfolioImportStepNav";
import {
  PageHeader, Card, CardHead, Chip, Button, Alert, IconTile, CornerArrow, Stagger, Rise, cn, type Lang, type Tone,
} from "@/components/nq";

const PAGE_TITLE = { ar: "استيراد المشاريع", en: "Import projects" };

// ─────────────────────────────────────────────────────────────────
// Source type card data
// ─────────────────────────────────────────────────────────────────

interface SourceCardData {
  id:      string;
  icon:    React.ReactNode;
  tone:    Tone;
  title:   { ar: string; en: string };
  desc:    { ar: string; en: string };
  accepts: string;
}

const SOURCE_CARDS: SourceCardData[] = [
  {
    id: "csv", icon: <FileText className="size-5" />, tone: "ok",
    title: { ar: "ملف CSV", en: "CSV file" },
    desc: {
      ar: "استيراد مشاريع المحفظة من ملف قيم مفصولة بفواصل، وهو الأنسب لمجموعات البيانات الكبيرة المُصدَّرة من برامج الجداول.",
      en: "Import portfolio projects from a comma-separated values file. Best for large datasets exported from spreadsheet applications.",
    },
    accepts: ".csv",
  },
  {
    id: "excel", icon: <FileSpreadsheet className="size-5" />, tone: "info",
    title: { ar: "ملف Excel", en: "Excel file" },
    desc: {
      ar: "الاستيراد مباشرة من مصنف Excel (.xlsx)، مع دعم الأوراق المتعددة والقيم الرقمية المنسّقة.",
      en: "Import directly from an Excel workbook (.xlsx). Supports multiple sheets and formatted numeric values.",
    },
    accepts: ".xlsx, .xls",
  },
  {
    id: "manual", icon: <PenLine className="size-5" />, tone: "violet",
    title: { ar: "إدخال يدوي", en: "Manual entry" },
    desc: {
      ar: "إدخال عدد محدود من مشاريع المحفظة يدويًا عبر نموذج منظّم دون رفع أي ملف.",
      en: "Enter a small number of portfolio projects manually using a structured form, without uploading any file.",
    },
    accepts: "—",
  },
];

const FLOW_EXPLAINER: { ar: string; en: string; dAr: string; dEn: string }[] = [
  { ar: "اختيار المصدر",  en: "Source selection", dAr: "اختر CSV أو Excel أو الإدخال اليدوي",   dEn: "Choose CSV, Excel, or manual entry" },
  { ar: "مطابقة الحقول",  en: "Field mapping",    dAr: "طابِق أعمدة المصدر مع حقول المنصة",     dEn: "Map source columns to platform fields" },
  { ar: "التحقق",         en: "Validation",       dAr: "فحص كل صف بحثًا عن الأخطاء والتنبيهات", dEn: "Check each row for errors and warnings" },
  { ar: "المعاينة",       en: "Preview",          dAr: "مراجعة النتائج قبل التنفيذ",           dEn: "Review results before committing" },
  { ar: "التأكيد",        en: "Confirmation",     dAr: "موافقة صريحة من المستخدم",             dEn: "Explicit user sign-off required" },
  { ar: "التنفيذ",        en: "Commit",           dAr: "كتابة آمنة غير مكرَّرة في Firestore",   dEn: "Idempotent write to Firestore" },
];

const ARCH_NOTES: { ar: string; en: string; value: string }[] = [
  { ar: "نوع الكيان المستورد",     en: "Entity type for imports",    value: "portfolio_project (separate from client_engagement)" },
  { ar: "مفتاح منع التكرار",       en: "Idempotency key",            value: "externalId — checked before each write" },
  { ar: "مرحلة تفعيل الكتابة",     en: "Write path sprint",          value: "Sprint 3A-8 — after full round-trip validated" },
  { ar: "نطاق مجموعة Firestore",   en: "Firestore collection scope", value: "organizations/{orgId}/projects" },
  { ar: "مصدر الأنواع",            en: "Types source",               value: "lib/types/portfolioImport.ts (Sprint 3A-1)" },
  { ar: "دوال التحقق",             en: "Validation helpers",         value: "lib/services/portfolioImportValidationService.ts" },
];

// ─────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────

export default function PortfolioImportPage() {
  const { locale } = useAuth();
  const lang: Lang = locale === "en" ? "en" : "ar";
  const isAr = lang === "ar";

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        back="/projects"
        crumbs={[{ label: isAr ? "المشاريع" : "Projects", href: "/projects" }, { label: isAr ? "الاستيراد" : "Import" }]}
        title={isAr ? "استيراد مشاريع المحفظة" : "Portfolio project import"}
        meta={<Chip tone="violet" size="xs">{isAr ? "نسخة تجريبية" : "3A-5 shell"}</Chip>}
        subtitle={isAr
          ? "استيراد مشاريع المحفظة من مصدر خارجي عبر مسار مرحلي، إذ يجب إتمام كل خطوة قبل بدء التالية. تُحفظ المشاريع المستوردة ككيانات portfolio_project منفصلة عن مشاريع تنفيذ الجهات."
          : "Import portfolio projects from an external source. This is a staged workflow: each step must complete before the next begins. Imported projects are stored as portfolio_project entities, separate from client engagements."}
      />

      <Alert tone="warn" icon={<AlertTriangle className="size-4" />} className="mb-5">
        <strong className="block font-semibold">
          {isAr ? "لا تُرفع أي ملفات ولا تُحفظ في هذه المرحلة." : "No files are uploaded or saved in this sprint."}
        </strong>
        {isAr
          ? "اختيار المصدر ومطابقة الحقول ومعاينة التحقق متاحة كواجهات تجريبية، وسيُفعَّل تحليل الملفات والتنفيذ في Firestore في مراحل لاحقة بعد التحقق من المسار كاملًا."
          : "Source type selection, field mapping UI, and validation preview are available as demo shells. Real file parsing and Firestore commit will be enabled in future sprints after the full flow is validated."}
      </Alert>

      <PortfolioImportStepNav currentStep="source" />

      {/* How the flow works */}
      <Rise>
        <Card className="mb-5">
          <CardHead title={isAr ? "كيف يعمل مسار الاستيراد" : "How the import flow works"} />
          <ol className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {FLOW_EXPLAINER.map((s, i) => (
              <li key={s.en} className="rounded-inner bg-surface-2 border border-line/70 p-3.5">
                <span className="num grid place-items-center size-7 rounded-full bg-night text-white text-[12px] font-semibold mb-2.5">{i + 1}</span>
                <div className="text-[12.5px] font-semibold text-ink">{isAr ? s.ar : s.en}</div>
                <div className="text-[11.5px] text-ink-3 mt-1 leading-snug">{isAr ? s.dAr : s.dEn}</div>
              </li>
            ))}
          </ol>
        </Card>
      </Rise>

      {/* Drop zone (ref 4) — disabled until file parsing ships */}
      <Rise>
        <div
          aria-disabled="true"
          className="mb-5 flex flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-line-strong bg-surface/60 px-6 py-10 text-center cursor-not-allowed"
        >
          <span className="grid place-items-center size-14 rounded-2xl bg-surface border border-line text-ink-3">
            <UploadCloud className="size-6" />
          </span>
          <div className="text-[15px] font-semibold text-ink-2">
            {isAr ? "اسحب ملف المحفظة وأفلته هنا" : "Drag and drop your portfolio file here"}
          </div>
          <div className="text-[12.5px] text-ink-3 max-w-md">
            {isAr
              ? "رفع الملفات غير متاح بعد؛ ستُفعَّل هذه المنطقة عند إطلاق تحليل ملفات CSV وExcel."
              : "File upload is not available yet; this area will be enabled once CSV and Excel parsing ships."}
          </div>
          <Chip size="xs">{isAr ? "قريبًا" : "Coming soon"}</Chip>
        </div>
      </Rise>

      {/* Source type cards */}
      <h2 className="text-[15px] font-semibold mb-3">{isAr ? "اختر مصدر الاستيراد" : "Select import source"}</h2>
      <Stagger className="grid md:grid-cols-3 gap-4 mb-5">
        {SOURCE_CARDS.map(card => (
          <Rise key={card.id} className="min-w-0">
            <Card className="h-full flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <IconTile tone={card.tone} size={44}>{card.icon}</IconTile>
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold truncate">{card.title[lang]}</div>
                    <div className="text-[11.5px] text-ink-3">{card.title[isAr ? "en" : "ar"]}</div>
                  </div>
                </div>
                <Chip size="xs">{isAr ? "قريبًا" : "Coming soon"}</Chip>
              </div>
              <p className="text-[12.5px] text-ink-3 leading-relaxed">{card.desc[lang]}</p>
              <div className="flex items-center gap-2 text-[11.5px] text-ink-3">
                {isAr ? "الصيغ المقبولة:" : "Accepts:"}
                <code dir="ltr" className="num px-2 py-0.5 rounded-md bg-surface-3 text-ink-2">{card.accepts}</code>
              </div>
              <Button variant="secondary" disabled className="mt-auto w-full">
                {isAr ? `اختيار ${card.title.ar} (قريبًا)` : `Select ${card.title.en} — Coming soon`}
              </Button>
            </Card>
          </Rise>
        ))}
      </Stagger>

      {/* Demo screens */}
      <Rise>
        <Card className="mb-5">
          <CardHead
            title={isAr ? "الشاشات التجريبية المتاحة" : "Available demo screens"}
            subtitle={isAr ? "استعرض واجهتي مطابقة الحقول ومعاينة التحقق بشكل مستقل" : "Explore the field mapping and validation preview shells independently"}
          />
          <div className="grid md:grid-cols-2 gap-3">
            <DemoNavCard
              href="/projects/import/mapping"
              icon={<Columns3 className="size-5" />}
              sprint="Sprint 3A-4"
              step={isAr ? "الخطوة 2" : "Step 2"}
              title={isAr ? "واجهة مطابقة الحقول" : "Field mapping UI"}
              desc={isAr
                ? "جدول تفاعلي لمطابقة الأعمدة مع الحقول: غيّر الحقل المستهدف والإلزامية ونوع التحويل، مع ملخص جانبي مباشر."
                : "Interactive column-to-field mapping table. Change target fields, required flags, and transform types. Live summary sidebar."}
              lang={lang}
            />
            <DemoNavCard
              href="/projects/import/preview"
              icon={<ScanSearch className="size-5" />}
              sprint="Sprint 3A-3"
              step={isAr ? "الخطوة 4" : "Step 4"}
              title={isAr ? "واجهة معاينة التحقق" : "Validation preview UI"}
              desc={isAr
                ? "شاهد مسار التحقق كاملًا ببيانات تجريبية؛ يحتوي الصفان 2 و3 على أخطاء مقصودة لعرض لوحة الملاحظات."
                : "See the full validation pipeline in action with mock data. Rows 2 and 3 contain intentional errors to demonstrate the issues panel."}
              lang={lang}
            />
          </div>
        </Card>
      </Rise>

      {/* Technical notes */}
      <Rise>
        <Card tone="soft">
          <CardHead icon={<Code2 className="size-4" />} title={isAr ? "ملاحظات معمارية" : "Architecture notes"} />
          <dl className="grid md:grid-cols-2 gap-x-6">
            {ARCH_NOTES.map(n => (
              <div key={n.en} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 border-b border-line">
                <dt className="text-[12px] text-ink-3 min-w-[170px]">{isAr ? n.ar : n.en}</dt>
                <dd dir="ltr" className="text-[12px] font-mono text-brand dark:text-brand-strong break-all">{n.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </Rise>
    </AppShell>
  );
}

// ─────────────────────────────────────────────────────────────────
// Demo navigation card
// ─────────────────────────────────────────────────────────────────

function DemoNavCard({ href, icon, sprint, step, title, desc, lang }: {
  href: string; icon: React.ReactNode; sprint: string; step: string; title: string; desc: string; lang: Lang;
}) {
  return (
    <Card href={href} tone="soft" className="h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <IconTile tone="brand" size={40}>{icon}</IconTile>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <Chip tone="brand" size="xs">{sprint}</Chip>
              <Chip tone="warn" size="xs">{lang === "ar" ? "تجريبي" : "Demo only"}</Chip>
              <Chip tone="dark" size="xs">{step}</Chip>
            </div>
            <div className="text-[14px] font-semibold text-ink">{title}</div>
            <p className={cn("text-[12px] text-ink-3 mt-1 leading-relaxed")}>{desc}</p>
          </div>
        </div>
        <CornerArrow />
      </div>
    </Card>
  );
}
