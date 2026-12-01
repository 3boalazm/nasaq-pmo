"use client";
/**
 * app/projects/import/mapping/page.tsx
 *
 * Portfolio import — field mapping (UI v2).
 * Refs 11 (step nav), 7 (DataTable), 2 (mini stats in the sticky summary).
 *
 * DEMO ONLY:
 *   - No Firestore writes
 *   - No file upload
 *   - No CSV / Excel parsing
 *   - No bulk writes
 *   - "Continue" button is disabled
 */

import { useState } from "react";
import { AlertTriangle, RotateCcw, ArrowRight, ArrowLeft, Wand2 } from "lucide-react";
import type { PortfolioImportFieldKey } from "@/lib/types/portfolioImport";
import { useAuth } from "@/lib/auth/AuthContext";
import { AppShell } from "@/components/shell/Shell";
import PortfolioImportStepNav from "@/components/projects/import/PortfolioImportStepNav";
import {
  PageHeader, Card, CardHead, Chip, Button, Alert, Select, DataTable, MiniStat, Rise, cn,
  type Column, type Lang,
} from "@/components/nq";

const PAGE_TITLE = { ar: "مطابقة حقول الاستيراد", en: "Import field mapping" };

// ─────────────────────────────────────────────────────────────────
// Local UI state type — targetField may be empty ("skip" state)
// ─────────────────────────────────────────────────────────────────

type TransformOption = "trim" | "number" | "date" | "boolean" | "split" | "none";

interface MappingRow {
  sourceColumn: string;
  targetField:  PortfolioImportFieldKey | "";
  required:     boolean;
  transform:    TransformOption;
}

// ─────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────

const TARGET_FIELD_OPTIONS: { value: PortfolioImportFieldKey | ""; ar: string; en: string }[] = [
  { value: "",                   ar: "— تجاهل هذا العمود —",      en: "— skip this column —" },
  { value: "externalId",         ar: "المعرّف الخارجي",           en: "External ID" },
  { value: "projectName",        ar: "اسم المشروع",               en: "Project Name" },
  { value: "projectNameEn",      ar: "اسم المشروع (بالإنجليزية)", en: "Project Name (EN)" },
  { value: "projectNameAr",      ar: "اسم المشروع (بالعربية)",    en: "Project Name (AR)" },
  { value: "description",        ar: "الوصف",                     en: "Description" },
  { value: "ownerDepartment",    ar: "الإدارة المالكة",           en: "Owner Department" },
  { value: "sponsor",            ar: "الراعي",                    en: "Sponsor" },
  { value: "projectManager",     ar: "مدير المشروع",              en: "Project Manager" },
  { value: "startDate",          ar: "تاريخ البدء",               en: "Start Date" },
  { value: "endDate",            ar: "تاريخ الانتهاء",            en: "End Date" },
  { value: "budget",             ar: "الميزانية",                 en: "Budget" },
  { value: "priority",           ar: "الأولوية",                  en: "Priority" },
  { value: "status",             ar: "الحالة",                    en: "Status" },
  { value: "strategicObjective", ar: "الهدف الاستراتيجي",         en: "Strategic Objective" },
  { value: "programName",        ar: "اسم البرنامج",              en: "Program Name" },
  { value: "portfolioName",      ar: "اسم المحفظة",               en: "Portfolio Name" },
  { value: "benefits",           ar: "المنافع",                   en: "Benefits" },
  { value: "risks",              ar: "المخاطر",                   en: "Risks" },
  { value: "notes",              ar: "ملاحظات",                   en: "Notes" },
];

const TRANSFORM_OPTIONS: { value: TransformOption; ar: string; en: string; hintAr: string; hintEn: string }[] = [
  { value: "none",    ar: "بلا تحويل", en: "None",        hintAr: "تمرير القيمة كما هي",                  hintEn: "Pass value as-is" },
  { value: "trim",    ar: "قصّ",       en: "Trim",        hintAr: "إزالة المسافات في البداية والنهاية",     hintEn: "Remove leading/trailing whitespace" },
  { value: "number",  ar: "رقم",       en: "Number",      hintAr: "تحويل القيمة إلى رقم",                 hintEn: "Parse as numeric value" },
  { value: "date",    ar: "تاريخ",     en: "Date",        hintAr: "تحويل إلى تاريخ ISO (YYYY-MM-DD)",     hintEn: "Parse as ISO date (YYYY-MM-DD)" },
  { value: "boolean", ar: "منطقي",     en: "Boolean",     hintAr: "yes/no، 1/0، true/false، نعم/لا",       hintEn: "yes/no, 1/0, true/false, نعم/لا" },
  { value: "split",   ar: "تقسيم",     en: "Split (CSV)", hintAr: "تقسيم القيم المفصولة بفواصل إلى قائمة", hintEn: "Split comma-separated into array" },
];

const DEFAULT_MAPPING: MappingRow[] = [
  { sourceColumn: "Project Name",       targetField: "projectNameEn",      required: true,  transform: "trim"   },
  { sourceColumn: "Description",        targetField: "description",        required: false, transform: "trim"   },
  { sourceColumn: "Owner Department",   targetField: "ownerDepartment",    required: true,  transform: "trim"   },
  { sourceColumn: "Sponsor",            targetField: "sponsor",            required: false, transform: "trim"   },
  { sourceColumn: "Project Manager",    targetField: "projectManager",     required: false, transform: "trim"   },
  { sourceColumn: "Start Date",         targetField: "startDate",          required: true,  transform: "date"   },
  { sourceColumn: "End Date",           targetField: "endDate",            required: true,  transform: "date"   },
  { sourceColumn: "Budget",             targetField: "budget",             required: false, transform: "number" },
  { sourceColumn: "Priority",           targetField: "priority",           required: false, transform: "trim"   },
  { sourceColumn: "Status",             targetField: "status",             required: true,  transform: "trim"   },
  { sourceColumn: "Strategic Objective",targetField: "strategicObjective", required: false, transform: "trim"   },
];

function fieldLabel(key: PortfolioImportFieldKey | "", lang: Lang): string {
  const o = TARGET_FIELD_OPTIONS.find(x => x.value === key);
  return o ? o[lang] : key;
}

// ─────────────────────────────────────────────────────────────────
// Mapping summary sidebar
// ─────────────────────────────────────────────────────────────────

function MappingSummary({ rows, lang }: { rows: MappingRow[]; lang: Lang }) {
  const isAr = lang === "ar";
  const mapped   = rows.filter(r => r.targetField !== "");
  const skipped  = rows.filter(r => r.targetField === "");
  const required = rows.filter(r => r.required && r.targetField !== "");

  return (
    <Card className="lg:sticky lg:top-20">
      <CardHead title={isAr ? "ملخص المطابقة" : "Mapping summary"} />
      <div className="grid grid-cols-2 gap-2.5">
        <MiniStat label={isAr ? "إجمالي الأعمدة" : "Total columns"} value={rows.length} tone="brand" />
        <MiniStat label={isAr ? "مطابَقة" : "Mapped"} value={mapped.length} tone="ok" />
        <MiniStat label={isAr ? "متجاهَلة" : "Skipped"} value={skipped.length} tone="bad" />
        <MiniStat label={isAr ? "إلزامية" : "Required"} value={required.length} tone="warn" />
      </div>

      <div className="mt-5 pt-4 border-t border-line">
        <div className="text-[12px] font-medium text-ink-3 mb-2">{isAr ? "الحقول المطابَقة" : "Mapped fields"}</div>
        <ul className="divide-y divide-line">
          {mapped.map(r => (
            <li key={r.sourceColumn} className="flex items-center justify-between gap-2 py-1.5 text-[12px]">
              <span dir="ltr" className="text-ink-3 truncate">{r.sourceColumn}</span>
              <span className="text-brand dark:text-brand-strong font-medium shrink-0">{fieldLabel(r.targetField, lang)}</span>
            </li>
          ))}
        </ul>
        {skipped.length > 0 && (
          <div className="mt-2.5 text-[11.5px] text-ink-3">
            {isAr ? `+ ${skipped.length} عمود متجاهَل` : `+ ${skipped.length} skipped column${skipped.length > 1 ? "s" : ""}`}
          </div>
        )}
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────

type IndexedRow = MappingRow & { idx: number };

export default function PortfolioImportMappingPage() {
  const { locale } = useAuth();
  const lang: Lang = locale === "en" ? "en" : "ar";
  const isAr = lang === "ar";

  const [mapping, setMapping] = useState<MappingRow[]>(DEFAULT_MAPPING);

  function updateMapping(idx: number, field: keyof MappingRow, value: unknown) {
    setMapping(prev =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  }

  function resetMapping() {
    setMapping(DEFAULT_MAPPING.map(r => ({ ...r })));
  }

  const mappedCount  = mapping.filter(r => r.targetField !== "").length;
  const requiredMet  = mapping.filter(r => r.required && r.targetField !== "").length;
  const skippedCount = mapping.filter(r => r.targetField === "").length;

  const rows: IndexedRow[] = mapping.map((r, idx) => ({ ...r, idx }));

  const columns: Column<IndexedRow>[] = [
    { key: "n", header: "#", width: "40px", cell: r => <span className="num text-[11.5px] text-ink-3">{r.idx + 1}</span> },
    {
      key: "source", header: isAr ? "عمود المصدر" : "Source column",
      cell: r => (
        <div className={cn("flex items-center gap-2 font-medium min-w-[150px]", r.targetField === "" ? "text-ink-3" : "text-ink")}>
          <span className={cn("size-1.5 rounded-full shrink-0", r.targetField === "" ? "bg-line-strong" : "bg-brand")} />
          <span dir="ltr">{r.sourceColumn}</span>
        </div>
      ),
    },
    {
      key: "target", header: isAr ? "الحقل المستهدف" : "Target field",
      cell: r => (
        <div className="min-w-[200px]">
          <Select
            aria-label={isAr ? "الحقل المستهدف" : "Target field"}
            value={r.targetField}
            onChange={e => updateMapping(r.idx, "targetField", e.target.value as PortfolioImportFieldKey | "")}
            className={cn("h-9 text-[12.5px] rounded-xl", r.targetField === "" && "bg-surface-2 text-ink-3")}
          >
            {TARGET_FIELD_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt[lang]}</option>
            ))}
          </Select>
        </div>
      ),
    },
    {
      key: "required", header: isAr ? "إلزامي" : "Required",
      cell: r => {
        const skipped = r.targetField === "";
        const on = r.required && !skipped;
        return (
          <label className={cn("inline-flex items-center gap-2 select-none", skipped ? "cursor-not-allowed opacity-60" : "cursor-pointer")}>
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={r.required}
              disabled={skipped}
              onChange={e => updateMapping(r.idx, "required", e.target.checked)}
            />
            <span className={cn("text-[12px]", on ? "text-brand font-medium dark:text-brand-strong" : "text-ink-3")}>
              {on ? (isAr ? "نعم" : "Yes") : (isAr ? "لا" : "No")}
            </span>
          </label>
        );
      },
    },
    {
      key: "transform", header: isAr ? "التحويل" : "Transform",
      cell: r => {
        const skipped = r.targetField === "";
        return (
          <div className="min-w-[150px]">
            <Select
              aria-label={isAr ? "التحويل" : "Transform"}
              value={r.transform}
              disabled={skipped}
              onChange={e => updateMapping(r.idx, "transform", e.target.value as TransformOption)}
              className={cn("h-9 text-[12.5px] rounded-xl", skipped && "opacity-50 cursor-not-allowed")}
            >
              {TRANSFORM_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value} title={isAr ? opt.hintAr : opt.hintEn}>{opt[lang]}</option>
              ))}
            </Select>
          </div>
        );
      },
    },
    {
      key: "status", header: isAr ? "الحالة" : "Status",
      cell: r => r.targetField === ""
        ? <Chip size="xs">{isAr ? "متجاهَل" : "Skip"}</Chip>
        : <Chip tone="brand" size="xs" dot>{isAr ? "مطابَق" : "Mapped"}</Chip>,
    },
  ];

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        back="/projects/import"
        crumbs={[
          { label: isAr ? "المشاريع" : "Projects", href: "/projects" },
          { label: isAr ? "الاستيراد" : "Import", href: "/projects/import" },
          { label: isAr ? "مطابقة الحقول" : "Field mapping" },
        ]}
        title={isAr ? "مطابقة حقول الاستيراد" : "Portfolio import: field mapping"}
        meta={<Chip tone="warn" size="xs">{isAr ? "تجريبي" : "Demo only"}</Chip>}
        subtitle={isAr ? "طابِق أعمدة ملف المصدر مع حقول الاستيراد المعتمدة قبل مرحلة التحقق." : "Map source file columns to canonical import fields before validation."}
      />

      <Alert tone="warn" icon={<AlertTriangle className="size-4" />} className="mb-5">
        <strong className="block font-semibold">
          {isAr ? "لا تُرفع أي بيانات ولا تُحلَّل ولا تُحفظ في هذه المرحلة." : "No data is uploaded, parsed, or saved in this sprint."}
        </strong>
        {isAr
          ? "هذه واجهة تجريبية تعرض أعمدة مصدر نموذجية، وسيُنفَّذ رفع الملفات والتعرّف الفعلي على الأعمدة في مرحلة لاحقة."
          : "This is a UI shell. Sample source columns are shown for demonstration. File upload and real column detection will be implemented in a future sprint."}
      </Alert>

      <PortfolioImportStepNav currentStep="mapping" />

      {/* Transform legend */}
      <Rise>
        <Card className="mb-5">
          <CardHead icon={<Wand2 className="size-4" />} title={isAr ? "مرجع التحويلات" : "Transform reference"} className="mb-3" />
          <div className="flex flex-wrap gap-2">
            {TRANSFORM_OPTIONS.filter(o => o.value !== "none").map(opt => (
              <span key={opt.value} className="inline-flex items-center gap-2 h-8 px-3 rounded-full bg-surface-2 border border-line text-[12px]">
                <code className="font-semibold text-brand dark:text-brand-strong">{opt.value}</code>
                <span className="text-ink-3">{isAr ? opt.hintAr : opt.hintEn}</span>
              </span>
            ))}
          </div>
        </Card>
      </Rise>

      {/* Main layout: table + sidebar */}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_280px] gap-5 items-start">
        <Rise className="min-w-0">
          <Card>
            <CardHead
              title={isAr ? "مطابقة الأعمدة" : "Column mapping"}
              subtitle={isAr ? `${mappedCount} من ${mapping.length} أعمدة مطابَقة` : `${mappedCount} of ${mapping.length} columns mapped`}
              action={
                <Button variant="secondary" size="sm" icon={<RotateCcw className="size-3.5" />} onClick={resetMapping}>
                  {isAr ? "استعادة الإعدادات الافتراضية" : "Reset to defaults"}
                </Button>
              }
            />
            <DataTable lang={lang} rows={rows} columns={columns} rowKey={r => r.sourceColumn} dense />
          </Card>
        </Rise>

        <Rise className="min-w-0">
          <MappingSummary rows={mapping} lang={lang} />
        </Rise>
      </div>

      {/* Footer action bar */}
      <Rise>
        <Card className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[14px] font-semibold">{isAr ? "إعداد المطابقة" : "Mapping configuration"}</div>
            <div className="text-[12px] text-ink-3 mt-0.5">
              {isAr
                ? `${mappedCount} عمود مطابَق · ${requiredMet} حقل إلزامي مُسنَد · ${skippedCount} متجاهَل`
                : `${mappedCount} column${mappedCount !== 1 ? "s" : ""} mapped · ${requiredMet} required field${requiredMet !== 1 ? "s" : ""} assigned · ${skippedCount} skipped`}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled icon={isAr ? <ArrowRight className="size-4" /> : <ArrowLeft className="size-4" />}>
              {isAr ? "العودة إلى اختيار المصدر" : "Back to source selection"}
            </Button>
            <Button disabled title={isAr ? "ستُفعَّل خطوة التحقق في مرحلة لاحقة" : "Validation step will be enabled in a future sprint"}>
              {isAr ? "المتابعة إلى التحقق (تجريبي)" : "Continue to validation — Demo only"}
            </Button>
          </div>
        </Card>
      </Rise>
    </AppShell>
  );
}
