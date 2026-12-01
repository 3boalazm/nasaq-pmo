"use client";
/**
 * app/projects/import/preview/page.tsx
 *
 * Portfolio import — validation preview (UI v2).
 * Refs 11 (step nav), 1/17 (KPI row), 7/8 (DataTable with status chips).
 *
 * PREVIEW ONLY:
 *   - No Firestore writes
 *   - No file upload
 *   - No CSV / Excel parsing
 *   - Sample mock data only
 *   - Commit button is disabled
 *
 * Uses Sprint 3A-1 contract + Sprint 3A-2 validation pipeline.
 */

import { useMemo } from "react";
import { AlertTriangle, Info, CheckCircle2, Rows3, CircleCheck, TriangleAlert, OctagonX, ListChecks, ArrowRight, ArrowLeft } from "lucide-react";
import type {
  PortfolioImportFieldMapping,
  PortfolioImportPreviewRow,
} from "@/lib/types/portfolioImport";
import { createDefaultPortfolioImportContract } from "@/lib/services/portfolioImportContractService";
import { createPortfolioImportPreviewResult } from "@/lib/services/portfolioImportValidationService";
import { useAuth } from "@/lib/auth/AuthContext";
import { AppShell } from "@/components/shell/Shell";
import PortfolioImportStepNav from "@/components/projects/import/PortfolioImportStepNav";
import {
  PageHeader, Card, CardHead, Chip, Button, Alert, DataTable, KpiCard, StatusChip, Stagger, Rise, cn,
  type Column, type Lang, type StatusMeta,
} from "@/components/nq";

const PAGE_TITLE = { ar: "معاينة الاستيراد", en: "Import preview" };

// ─────────────────────────────────────────────────────────────────
// Sample mock data — generic, no client-specific data
// ─────────────────────────────────────────────────────────────────

const SAMPLE_MAPPING: PortfolioImportFieldMapping[] = [
  { sourceColumn: "Project ID",   targetField: "externalId",       required: true,  transform: "trim"   },
  { sourceColumn: "Name EN",      targetField: "projectNameEn",    required: true,  transform: "trim"   },
  { sourceColumn: "Name AR",      targetField: "projectNameAr",    required: true,  transform: "trim"   },
  { sourceColumn: "Department",   targetField: "ownerDepartment",  required: true,  transform: "trim"   },
  { sourceColumn: "Start Date",   targetField: "startDate",        required: true,  transform: "date"   },
  { sourceColumn: "End Date",     targetField: "endDate",          required: true,  transform: "date"   },
  { sourceColumn: "Budget (SAR)", targetField: "budget",           required: false, transform: "number" },
  { sourceColumn: "Status",       targetField: "status",           required: true,  transform: "trim"   },
  { sourceColumn: "Priority",     targetField: "priority",         required: false, transform: "trim"   },
];

const SAMPLE_RAW_ROWS: Record<string, unknown>[] = [
  {
    "Project ID":   "PRJ-001",
    "Name EN":      "Digital Transformation Portal",
    "Name AR":      "بوابة التحول الرقمي",
    "Department":   "Information Technology",
    "Start Date":   "01/01/2024",
    "End Date":     "31/12/2024",
    "Budget (SAR)": "1500000",
    "Status":       "active",
    "Priority":     "high",
  },
  {
    "Project ID":   "PRJ-002",
    "Name EN":      "Infrastructure Upgrade",
    "Name AR":      "تطوير البنية التحتية",
    "Department":   "IT Operations",
    "Start Date":   "15/03/2024",
    "End Date":     "not-a-date",
    "Budget (SAR)": "not-a-number",
    "Status":       "planning",
    "Priority":     "critical",
  },
  {
    "Project ID":   "",
    "Name EN":      "HR System Modernization",
    "Name AR":      "",
    "Department":   "Human Resources",
    "Start Date":   "2024-06-01",
    "End Date":     "2025-05-31",
    "Budget (SAR)": "750000",
    "Status":       "unknown-status",
    "Priority":     "medium",
  },
  {
    "Project ID":   "PRJ-004",
    "Name EN":      "Cybersecurity Enhancement",
    "Name AR":      "تعزيز الأمن السيبراني",
    "Department":   "Security",
    "Start Date":   "2024-04-01",
    "End Date":     "2024-10-31",
    "Budget (SAR)": "980000",
    "Status":       "active",
    "Priority":     "critical",
  },
  {
    "Project ID":   "PRJ-005",
    "Name EN":      "Data Analytics Platform",
    "Name AR":      "منصة تحليل البيانات",
    "Department":   "Data Management",
    "Start Date":   "2024-07-01",
    "End Date":     "2025-06-30",
    "Budget (SAR)": "2100000",
    "Status":       "planning",
    "Priority":     "high",
  },
];

// ─────────────────────────────────────────────────────────────────
// Status maps for the import rows / issues (same shape as nq/status.ts)
// ─────────────────────────────────────────────────────────────────

const ROW_STATUS: Record<string, StatusMeta> = {
  valid:   { ar: "صالح",  en: "Valid",   tone: "ok" },
  warning: { ar: "تنبيه", en: "Warning", tone: "warn" },
  error:   { ar: "خطأ",   en: "Error",   tone: "bad" },
};

const SEVERITY: Record<string, StatusMeta> = {
  info:    { ar: "معلومة", en: "Info",    tone: "info" },
  warning: { ar: "تنبيه",  en: "Warning", tone: "warn" },
  error:   { ar: "خطأ",    en: "Error",   tone: "bad" },
};

// ─────────────────────────────────────────────────────────────────
// Pure display helpers
// ─────────────────────────────────────────────────────────────────

function safeStr(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  return String(val);
}

// ─────────────────────────────────────────────────────────────────
// Issues panel
// ─────────────────────────────────────────────────────────────────

function IssuesPanel({ rows, lang }: { rows: PortfolioImportPreviewRow[]; lang: Lang }) {
  const isAr = lang === "ar";
  const allIssues = rows.flatMap(r => r.issues);
  if (allIssues.length === 0) {
    return (
      <Alert tone="ok" icon={<CheckCircle2 className="size-4" />} className="mb-5">
        {isAr ? "لا توجد ملاحظات، وجميع الصفوف صالحة." : "No issues found — all rows are valid."}
      </Alert>
    );
  }

  return (
    <Rise>
      <Card className="mb-5">
        <CardHead
          title={isAr ? "ملاحظات التحقق" : "Validation issues"}
          action={<Chip tone="bad" size="xs">{allIssues.length}</Chip>}
        />
        <ul className="space-y-2">
          {allIssues.map((issue, idx) => (
            <li
              key={idx}
              className={cn(
                "grid gap-x-3 gap-y-1.5 items-start rounded-inner border px-3.5 py-2.5",
                "grid-cols-[auto_auto_minmax(0,1fr)] sm:grid-cols-[72px_80px_150px_minmax(0,1fr)]",
                issue.severity === "error" ? "border-bad/20 bg-bad/5" : issue.severity === "warning" ? "border-warn/25 bg-warn/5" : "border-line bg-surface-2",
              )}
            >
              <span className="text-[12px] font-medium text-ink-2 num pt-0.5">
                {isAr ? `الصف ${issue.rowNumber}` : `Row ${issue.rowNumber}`}
              </span>
              <StatusChip map={SEVERITY} value={issue.severity} lang={lang} size="xs" />
              <code dir="ltr" className="text-[11.5px] text-ink-3 break-all pt-0.5 text-start">
                {issue.field ?? (isAr ? "مستوى الصف" : "row-level")}
              </code>
              <div className="col-span-3 sm:col-span-1 text-[12.5px] text-ink">
                <code dir="ltr" className="text-[11px] text-ink-3 me-1.5">[{issue.code}]</code>
                {issue.message}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </Rise>
  );
}

// ─────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────

export default function PortfolioImportPreviewPage() {
  const { locale } = useAuth();
  const lang: Lang = locale === "en" ? "en" : "ar";
  const isAr = lang === "ar";

  const previewResult = useMemo(() => {
    const contract = createDefaultPortfolioImportContract();
    return createPortfolioImportPreviewResult({
      sourceType: "csv",
      entityType: "portfolio_project",
      mode:       "preview_only",
      mapping:    SAMPLE_MAPPING,
      rawRows:    SAMPLE_RAW_ROWS,
      rules:      contract.validationRules,
    });
  }, []);

  const { summary, rows } = previewResult;

  const columns: Column<PortfolioImportPreviewRow>[] = [
    { key: "n", header: "#", width: "40px", sort: r => r.rowNumber, cell: r => <span className="num text-[11.5px] text-ink-3">{r.rowNumber}</span> },
    { key: "id", header: isAr ? "معرّف المشروع" : "Project ID", sort: r => safeStr(r.normalized["externalId"]), cell: r => <code dir="ltr" className="text-[12px]">{safeStr(r.normalized["externalId"])}</code> },
    { key: "nameEn", header: isAr ? "الاسم (إنجليزي)" : "Name (EN)", sort: r => safeStr(r.normalized["projectNameEn"]), cell: r => <span dir="ltr" className="block min-w-[160px] text-ink">{safeStr(r.normalized["projectNameEn"])}</span> },
    { key: "nameAr", header: isAr ? "الاسم (عربي)" : "Name (AR)", sort: r => safeStr(r.normalized["projectNameAr"]), cell: r => <span dir="rtl" className="block min-w-[140px] text-ink">{safeStr(r.normalized["projectNameAr"])}</span> },
    { key: "dept", header: isAr ? "الإدارة" : "Department", hideBelow: "md", sort: r => safeStr(r.normalized["ownerDepartment"]), cell: r => <span className="text-ink-2">{safeStr(r.normalized["ownerDepartment"])}</span> },
    { key: "start", header: isAr ? "البدء" : "Start", hideBelow: "lg", cell: r => <span className="num text-[12px] text-ink-2">{safeStr(r.normalized["startDate"])}</span> },
    { key: "end", header: isAr ? "الانتهاء" : "End", hideBelow: "lg", cell: r => <span className="num text-[12px] text-ink-2">{safeStr(r.normalized["endDate"])}</span> },
    { key: "status", header: isAr ? "الحالة" : "Status", hideBelow: "md", cell: r => <span className="text-ink-2">{safeStr(r.normalized["status"])}</span> },
    { key: "priority", header: isAr ? "الأولوية" : "Priority", hideBelow: "lg", cell: r => <span className="text-ink-2">{safeStr(r.normalized["priority"])}</span> },
    {
      key: "rowStatus", header: isAr ? "حالة الصف" : "Row status",
      sort: r => ({ error: 0, warning: 1, valid: 2 } as Record<string, number>)[r.status] ?? 3,
      cell: r => <StatusChip map={ROW_STATUS} value={r.status} lang={lang} size="xs" />,
    },
    {
      key: "issues", header: isAr ? "الملاحظات" : "Issues", sort: r => r.issues.length,
      cell: r => r.issues.length > 0
        ? <Chip tone="bad" size="xs">{r.issues.length}</Chip>
        : <span className="text-ink-3 text-[12px]">—</span>,
    },
  ];

  return (
    <AppShell pageTitle={PAGE_TITLE} wide>
      <PageHeader
        back="/projects/import"
        crumbs={[
          { label: isAr ? "المشاريع" : "Projects", href: "/projects" },
          { label: isAr ? "الاستيراد" : "Import", href: "/projects/import" },
          { label: isAr ? "المعاينة" : "Preview" },
        ]}
        title={isAr ? "معاينة استيراد المحفظة" : "Portfolio import preview"}
        meta={<Chip tone="violet" size="xs">{isAr ? "معاينة فقط" : "Preview only"}</Chip>}
        subtitle={isAr
          ? "راجِع مشاريع المحفظة قبل التنفيذ؛ لا تُكتب أي بيانات في Firestore في هذه الخطوة."
          : "Import portfolio projects for review before committing. No data is written to Firestore in this step."}
      />

      <Alert tone="warn" icon={<AlertTriangle className="size-4" />} className="mb-5">
        <strong className="font-semibold">
          {isAr ? "هذه الشاشة للمعاينة فقط، ولا تُكتب أي بيانات في Firestore. " : "This screen is preview-only. No data is written to Firestore. "}
        </strong>
        {isAr
          ? "ستُفعَّل وظيفة التنفيذ في مرحلة لاحقة بعد استقرار منطق التحقق."
          : "Commit functionality will be enabled in a future sprint after validation is stable."}
      </Alert>

      <PortfolioImportStepNav currentStep="preview" />

      {/* Summary KPIs */}
      <Stagger className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 mb-5">
        <KpiCard tone="feature" label={isAr ? "إجمالي الصفوف" : "Total rows"} value={summary.totalRows} icon={<Rows3 className="size-4" />} />
        <KpiCard label={isAr ? "صالحة" : "Valid"} value={summary.validRows} icon={<CircleCheck className="size-4" />} />
        <KpiCard label={isAr ? "تنبيهات" : "Warnings"} value={summary.warningRows} icon={<TriangleAlert className="size-4" />} />
        <KpiCard label={isAr ? "أخطاء" : "Errors"} value={summary.errorRows} icon={<OctagonX className="size-4" />} />
        <KpiCard label={isAr ? "الملاحظات المكتشفة" : "Issues found"} value={summary.issuesCount} icon={<ListChecks className="size-4" />} />
      </Stagger>

      <Alert tone="info" icon={<Info className="size-4" />} className="mb-5">
        <strong className="font-semibold">{isAr ? "ملاحظة: " : "Note: "}</strong>
        {isAr
          ? "تُعرض بيانات نموذجية عامة فقط، وسيتوفر رفع الملفات وتحليل البيانات الفعلية لاحقًا. منطق التحقق يعمل فعليًا، ويحتوي الصفان 2 و3 على أخطاء مقصودة للتوضيح."
          : "Showing generic sample data only. File upload and real data parsing will be available later. Validation logic is live — rows 2 and 3 contain intentional errors for demonstration."}
      </Alert>

      {/* Preview table */}
      <Rise>
        <Card className="mb-5">
          <CardHead
            title={isAr ? "جدول المعاينة" : "Preview table"}
            subtitle={isAr ? `${rows.length} صفوف` : `${rows.length} rows`}
          />
          <DataTable lang={lang} rows={rows} columns={columns} rowKey={r => String(r.rowNumber)} exportName="import-preview" />
        </Card>
      </Rise>

      {/* Issues */}
      <IssuesPanel rows={rows} lang={lang} />

      {/* Commit section */}
      <Rise>
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[14px] font-semibold">{isAr ? "هل البيانات جاهزة للتنفيذ؟" : "Ready to commit?"}</div>
            <div className={cn("text-[12px] mt-0.5", summary.errorRows > 0 ? "text-bad" : "text-ink-3")}>
              {summary.errorRows > 0
                ? (isAr ? `يحتوي ${summary.errorRows} صف على أخطاء، ويجب معالجتها قبل التنفيذ.` : `${summary.errorRows} row(s) have errors — resolve before committing.`)
                : (isAr ? `${summary.validRows} صف صالح جاهز، وسيُفعَّل التنفيذ في مرحلة لاحقة.` : `${summary.validRows} valid row(s) ready. Commit will be enabled in a future sprint.`)}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled icon={isAr ? <ArrowRight className="size-4" /> : <ArrowLeft className="size-4" />}>
              {isAr ? "العودة إلى التحقق" : "Back to validation"}
            </Button>
            <Button disabled title={isAr ? "وظيفة التنفيذ غير متاحة في هذه المرحلة" : "Commit functionality is not available in this sprint"}>
              {isAr ? "التنفيذ في Firestore (معطّل حاليًا)" : "Commit to Firestore — Disabled (future sprint)"}
            </Button>
          </div>
        </Card>
      </Rise>
    </AppShell>
  );
}
