/**
 * app/projects/import/preview/page.tsx
 *
 * Sprint 3A-3 — Portfolio Import Preview UI Shell
 *
 * PREVIEW ONLY:
 *   - No Firestore writes
 *   - No file upload
 *   - No CSV / Excel parsing
 *   - Sample mock data only
 *   - Commit button is disabled
 *
 * Uses Sprint 3A-1 contract + Sprint 3A-2 validation pipeline.
 *
 * @see docs/sprint-3a-3-portfolio-import-preview-ui.md
 */

import type {
  PortfolioImportFieldMapping,
  PortfolioImportPreviewRow,
  PortfolioImportRowStatus,
  PortfolioImportSeverity,
} from "@/lib/types/portfolioImport";
import { createDefaultPortfolioImportContract } from "@/lib/services/portfolioImportContractService";
import { createPortfolioImportPreviewResult } from "@/lib/services/portfolioImportValidationService";
import PortfolioImportStepNav from "@/components/projects/import/PortfolioImportStepNav";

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
// Pure display helpers
// ─────────────────────────────────────────────────────────────────

function safeStr(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  return String(val);
}

function statusChip(status: PortfolioImportRowStatus): { bg: string; color: string; label: string } {
  switch (status) {
    case "valid":   return { bg: "#f0fdf4", color: "#15803d", label: "Valid"   };
    case "warning": return { bg: "#fffbeb", color: "#92400e", label: "Warning" };
    case "error":   return { bg: "#fff1f2", color: "#be123c", label: "Error"   };
  }
}

function severityChip(sev: PortfolioImportSeverity): { bg: string; color: string } {
  switch (sev) {
    case "info":    return { bg: "#dbeafe", color: "#1e40af" };
    case "warning": return { bg: "#fef3c7", color: "#92400e" };
    case "error":   return { bg: "#fee2e2", color: "#991b1b" };
  }
}

// ─────────────────────────────────────────────────────────────────
// Shared style tokens
// ─────────────────────────────────────────────────────────────────

const C = {
  primary:   "#3c3489",
  accent:    "#c9983a",
  pageBg:    "#f3f2fb",
  card:      "#ffffff",
  border:    "#e5e7eb",
  textMain:  "#1e1b4b",
  textMuted: "#6b7280",
  danger:    "#b91c1c",
} as const;
function SummaryCards({ summary }: {
  summary: {
    totalRows: number;
    validRows: number;
    warningRows: number;
    errorRows: number;
    issuesCount: number;
  };
}) {
  const cards = [
    { label: "Total Rows",    value: summary.totalRows,    bg: "#ede9fe", color: C.primary,   border: "#c4b5fd" },
    { label: "Valid",         value: summary.validRows,    bg: "#f0fdf4", color: "#15803d",   border: "#86efac" },
    { label: "Warnings",      value: summary.warningRows,  bg: "#fffbeb", color: "#92400e",   border: "#fcd34d" },
    { label: "Errors",        value: summary.errorRows,    bg: "#fff1f2", color: "#be123c",   border: "#fda4af" },
    { label: "Issues Found",  value: summary.issuesCount,  bg: "#f0f9ff", color: "#0369a1",   border: "#7dd3fc" },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12, marginBottom: 28 }}>
      {cards.map((c) => (
        <div
          key={c.label}
          style={{
            background: c.bg,
            border: `1px solid ${c.border}`,
            borderRadius: 10,
            padding: "16px 12px",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 28, fontWeight: 800, color: c.color, lineHeight: 1 }}>
            {c.value}
          </div>
          <div style={{ fontSize: 11, color: c.color, marginTop: 6, fontWeight: 600, opacity: 0.85 }}>
            {c.label}
          </div>
        </div>
      ))}
    </div>
  );
}

function PreviewTable({ rows }: { rows: PortfolioImportPreviewRow[] }) {
  const thStyle: React.CSSProperties = {
    padding: "10px 14px",
    textAlign: "left",
    fontSize: 11,
    fontWeight: 700,
    color: C.textMuted,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    borderBottom: `2px solid ${C.border}`,
    whiteSpace: "nowrap",
    background: "#fafafa",
  };

  const tdStyle: React.CSSProperties = {
    padding: "10px 14px",
    fontSize: 13,
    color: C.textMain,
    borderBottom: `1px solid ${C.border}`,
    verticalAlign: "top",
  };

  return (
    <div style={{ background: C.card, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden", marginBottom: 28 }}>
      <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: C.textMain }}>Preview Table</span>
        <span style={{ fontSize: 11, color: C.textMuted }}>({rows.length} rows)</span>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["#", "Project ID", "Name (EN)", "Name (AR)", "Department", "Start", "End", "Status", "Priority", "Row Status", "Issues"].map((h) => (
                <th key={h} style={thStyle}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const chip = statusChip(row.status);
              return (
                <tr key={row.rowNumber} style={{ background: row.status === "error" ? "#fff8f8" : row.status === "warning" ? "#fffdf0" : C.card }}>
                  <td style={{ ...tdStyle, color: C.textMuted, width: 36 }}>{row.rowNumber}</td>
                  <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>{safeStr(row.normalized["externalId"])}</td>
                  <td style={tdStyle}>{safeStr(row.normalized["projectNameEn"])}</td>
                  <td style={{ ...tdStyle, direction: "rtl", fontFamily: "system-ui, sans-serif" }}>{safeStr(row.normalized["projectNameAr"])}</td>
                  <td style={tdStyle}>{safeStr(row.normalized["ownerDepartment"])}</td>
                  <td style={{ ...tdStyle, fontSize: 12 }}>{safeStr(row.normalized["startDate"])}</td>
                  <td style={{ ...tdStyle, fontSize: 12 }}>{safeStr(row.normalized["endDate"])}</td>
                  <td style={tdStyle}>{safeStr(row.normalized["status"])}</td>
                  <td style={tdStyle}>{safeStr(row.normalized["priority"])}</td>
                  <td style={tdStyle}>
                    <span style={{ background: chip.bg, color: chip.color, borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>
                      {chip.label}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, textAlign: "center" }}>
                    {row.issues.length > 0
                      ? <span style={{ background: "#fee2e2", color: "#be123c", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{row.issues.length}</span>
                      : <span style={{ color: "#9ca3af", fontSize: 12 }}>—</span>
                    }
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IssuesPanel({ rows }: { rows: PortfolioImportPreviewRow[] }) {
  const allIssues = rows.flatMap((r) => r.issues);
  if (allIssues.length === 0) {
    return (
      <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 12, padding: 24, marginBottom: 28, textAlign: "center" }}>
        <div style={{ fontSize: 24, marginBottom: 8 }}>✓</div>
        <div style={{ color: "#15803d", fontWeight: 700 }}>No issues found — all rows are valid.</div>
      </div>
    );
  }

  return (
    <div style={{ background: C.card, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden", marginBottom: 28 }}>
      <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: C.textMain }}>Validation Issues</span>
        <span style={{ background: "#fee2e2", color: "#be123c", borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>
          {allIssues.length}
        </span>
      </div>

      <div style={{ padding: "12px 20px", display: "flex", flexDirection: "column", gap: 8 }}>
        {allIssues.map((issue, idx) => {
          const chip = severityChip(issue.severity);
          return (
            <div
              key={idx}
              style={{
                display: "grid",
                gridTemplateColumns: "44px 64px 120px 1fr",
                gap: 12,
                alignItems: "start",
                padding: "10px 14px",
                background: idx % 2 === 0 ? "#fafafa" : C.card,
                borderRadius: 8,
                border: `1px solid ${C.border}`,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, paddingTop: 1 }}>Row {issue.rowNumber}</span>
              <span style={{ background: chip.bg, color: chip.color, borderRadius: 20, padding: "2px 8px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", textAlign: "center" }}>
                {issue.severity}
              </span>
              <span style={{ fontSize: 11, fontFamily: "monospace", color: C.textMuted, paddingTop: 2, wordBreak: "break-all" }}>
                {issue.field ?? "row-level"}
              </span>
              <div>
                <span style={{ fontSize: 11, fontFamily: "monospace", color: "#6b7280", marginRight: 6 }}>[{issue.code}]</span>
                <span style={{ fontSize: 13, color: C.textMain }}>{issue.message}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────


function StepIndicator() {
  const steps = [
    { label: 'Upload', status: 'done' },
    { label: 'Preview', status: 'active' },
    { label: 'Import', status: 'pending' },
  ];

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {steps.map((step, index) => (
        <div key={step.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: 999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 700,
              border: '1px solid #e5e7eb',
              background:
                step.status === 'done'
                  ? '#dcfce7'
                  : step.status === 'active'
                    ? '#dbeafe'
                    : '#ffffff',
              color:
                step.status === 'done'
                  ? '#166534'
                  : step.status === 'active'
                    ? '#1d4ed8'
                    : '#64748b',
            }}
          >
            {index + 1}
          </div>

          <span style={{ fontSize: 12, color: step.status === 'active' ? '#1d4ed8' : '#64748b', fontWeight: step.status === 'active' ? 700 : 500 }}>
            {step.label}
          </span>

          {index < steps.length - 1 && (
            <div style={{ width: 24, height: 1, background: '#e5e7eb' }} />
          )}
        </div>
      ))}
    </div>
  );
}

export default function PortfolioImportPreviewPage() {
  const contract = createDefaultPortfolioImportContract();

  const previewResult = createPortfolioImportPreviewResult({
    sourceType: "csv",
    entityType: "portfolio_project",
    mode:       "preview_only",
    mapping:    SAMPLE_MAPPING,
    rawRows:    SAMPLE_RAW_ROWS,
    rules:      contract.validationRules,
  });

  const { summary, rows } = previewResult;

  return (
    <div style={{ minHeight: "100vh", background: C.pageBg, padding: "32px 24px" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>

        {/* ── Header ── */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
            <div style={{ width: 4, height: 28, background: C.accent, borderRadius: 2 }} />
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: C.textMain }}>
              Portfolio Import Preview
            </h1>
            <span style={{ background: "#ede9fe", color: C.primary, borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>
              PREVIEW ONLY
            </span>
          </div>
          <p style={{ margin: "0 0 0 16px", fontSize: 13, color: C.textMuted }}>
            Import portfolio projects for review before committing. No data is written to Firestore in this step.
          </p>
        </div>

        {/* ── Preview-only notice ── */}
        <div style={{
          background: "#fffbeb",
          border: "1px solid #fcd34d",
          borderLeft: `4px solid ${C.accent}`,
          borderRadius: 8,
          padding: "12px 16px",
          marginBottom: 28,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}>
          <span style={{ fontSize: 18 }}>⚠️</span>
          <div>
            <span style={{ fontWeight: 700, color: "#92400e", fontSize: 13 }}>
              This screen is preview-only. No data is written to Firestore.
            </span>
            <span style={{ color: "#92400e", fontSize: 12, marginLeft: 8 }}>
              Commit functionality will be enabled in a future sprint after validation is stable.
            </span>
          </div>
        </div>

        {/* ── Step indicator ── */}
        <div style={{ background: C.card, borderRadius: 12, border: `1px solid ${C.border}`, padding: "20px 24px", marginBottom: 28 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
            Import Flow
          </div>
          <StepIndicator />
        </div>

        {/* ── Summary cards ── */}
        <SummaryCards summary={summary} />

        {/* ── Mock data notice ── */}
        <div style={{
          background: "#f0f9ff",
          border: "1px solid #7dd3fc",
          borderRadius: 8,
          padding: "10px 16px",
          marginBottom: 20,
          fontSize: 12,
          color: "#0369a1",
        }}>
          <strong>Note:</strong> Showing generic sample data only. File upload and real data parsing will be available in Sprint 3A-4.
          Validation logic is live — rows 2, 3 contain intentional errors for demonstration.
        </div>

        {/* ── Preview table ── */}
        <PreviewTable rows={rows} />

        {/* ── Issues panel ── */}
        <IssuesPanel rows={rows} />

        {/* ── Commit section ── */}
        <div style={{
          background: C.card,
          border: `1px solid ${C.border}`,
          borderRadius: 12,
          padding: "24px 28px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.textMain, marginBottom: 4 }}>
              Ready to commit?
            </div>
            <div style={{ fontSize: 12, color: C.textMuted }}>
              {summary.errorRows > 0
                ? `${summary.errorRows} row(s) have errors — resolve before committing.`
                : `${summary.validRows} valid row(s) ready. Commit will be enabled in a future sprint.`
              }
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              disabled
              style={{
                padding: "11px 28px",
                background: "#d1d5db",
                color: "#9ca3af",
                border: "1px solid #d1d5db",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 700,
                cursor: "not-allowed",
              }}
            >
              ← Back to Validation
            </button>
            <button
              disabled
              title="Commit functionality is not available in this sprint"
              style={{
                padding: "11px 28px",
                background: "#d1d5db",
                color: "#9ca3af",
                border: "1px solid #d1d5db",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 700,
                cursor: "not-allowed",
              }}
            >
              Commit to Firestore — Disabled (Future Sprint)
            </button>
          </div>
        </div>

        {/* ── Footer ── */}
        <div style={{ textAlign: "center", marginTop: 24, fontSize: 11, color: C.textMuted }}>
          Sprint 3A-3 · Preview shell · No writes · Generated: {previewResult.createdAt ?? "—"}
        </div>

      </div>
    </div>
  );
}




