"use client";
/**
 * app/projects/import/mapping/page.tsx
 *
 * Sprint 3A-4 — Portfolio Import Field Mapping UI Shell
 *
 * DEMO ONLY:
 *   - No Firestore writes
 *   - No file upload
 *   - No CSV / Excel parsing
 *   - No bulk writes
 *   - "Continue" button is disabled
 *
 * @see docs/sprint-3a-4-portfolio-import-field-mapping-ui.md
 */

import { useState } from "react";
import type { PortfolioImportFieldKey } from "@/lib/types/portfolioImport";
import PortfolioImportStepNav from "@/components/projects/import/PortfolioImportStepNav";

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

const TARGET_FIELD_OPTIONS: { value: PortfolioImportFieldKey | ""; label: string }[] = [
  { value: "",                  label: "— skip this column —"    },
  { value: "externalId",        label: "External ID"             },
  { value: "projectName",       label: "Project Name"            },
  { value: "projectNameEn",     label: "Project Name (EN)"       },
  { value: "projectNameAr",     label: "Project Name (AR)"       },
  { value: "description",       label: "Description"             },
  { value: "ownerDepartment",   label: "Owner Department"        },
  { value: "sponsor",           label: "Sponsor"                 },
  { value: "projectManager",    label: "Project Manager"         },
  { value: "startDate",         label: "Start Date"              },
  { value: "endDate",           label: "End Date"                },
  { value: "budget",            label: "Budget"                  },
  { value: "priority",          label: "Priority"                },
  { value: "status",            label: "Status"                  },
  { value: "strategicObjective",label: "Strategic Objective"     },
  { value: "programName",       label: "Program Name"            },
  { value: "portfolioName",     label: "Portfolio Name"          },
  { value: "benefits",          label: "Benefits"                },
  { value: "risks",             label: "Risks"                   },
  { value: "notes",             label: "Notes"                   },
];

const TRANSFORM_OPTIONS: { value: TransformOption; label: string; hint: string }[] = [
  { value: "none",    label: "None",         hint: "Pass value as-is"                  },
  { value: "trim",    label: "Trim",         hint: "Remove leading/trailing whitespace" },
  { value: "number",  label: "Number",       hint: "Parse as numeric value"            },
  { value: "date",    label: "Date",         hint: "Parse as ISO date (YYYY-MM-DD)"    },
  { value: "boolean", label: "Boolean",      hint: "yes/no, 1/0, true/false, نعم/لا"   },
  { value: "split",   label: "Split (CSV)",  hint: "Split comma-separated into array"  },
];

const DEFAULT_MAPPING: MappingRow[] = [
  { sourceColumn: "Project Name",      targetField: "projectNameEn",     required: true,  transform: "trim"   },
  { sourceColumn: "Description",       targetField: "description",       required: false, transform: "trim"   },
  { sourceColumn: "Owner Department",  targetField: "ownerDepartment",   required: true,  transform: "trim"   },
  { sourceColumn: "Sponsor",           targetField: "sponsor",           required: false, transform: "trim"   },
  { sourceColumn: "Project Manager",   targetField: "projectManager",    required: false, transform: "trim"   },
  { sourceColumn: "Start Date",        targetField: "startDate",         required: true,  transform: "date"   },
  { sourceColumn: "End Date",          targetField: "endDate",           required: true,  transform: "date"   },
  { sourceColumn: "Budget",            targetField: "budget",            required: false, transform: "number" },
  { sourceColumn: "Priority",          targetField: "priority",          required: false, transform: "trim"   },
  { sourceColumn: "Status",            targetField: "status",            required: true,  transform: "trim"   },
  { sourceColumn: "Strategic Objective",targetField:"strategicObjective",required: false, transform: "trim"   },
];

// ─────────────────────────────────────────────────────────────────
// Style tokens
// ─────────────────────────────────────────────────────────────────

const C = {
  primary:   "#3c3489",
  accent:    "#c9983a",
  pageBg:    "#f3f2fb",
  card:      "#ffffff",
  border:    "#e5e7eb",
  textMain:  "#1e1b4b",
  textMuted: "#6b7280",
  inputBg:   "#f9fafb",
} as const;
// ─────────────────────────────────────────────────────────────────
// Mapping summary sidebar
// ─────────────────────────────────────────────────────────────────

function MappingSummary({ rows }: { rows: MappingRow[] }) {
  const mapped   = rows.filter(r => r.targetField !== "");
  const skipped  = rows.filter(r => r.targetField === "");
  const required = rows.filter(r => r.required && r.targetField !== "");

  const pill = (bg: string, color: string, label: string, val: number) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 12px", background: bg, borderRadius: 8, marginBottom: 6 }}>
      <span style={{ fontSize: 12, color, fontWeight: 600 }}>{label}</span>
      <span style={{ fontSize: 16, fontWeight: 800, color }}>{val}</span>
    </div>
  );

  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20, position: "sticky", top: 20 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: C.textMain, marginBottom: 16 }}>Mapping Summary</div>
      {pill("#ede9fe", C.primary,  "Total Columns", rows.length)}
      {pill("#f0fdf4", "#15803d",  "Mapped",        mapped.length)}
      {pill("#fff1f2", "#be123c",  "Skipped",       skipped.length)}
      {pill("#fffbeb", "#92400e",  "Required",      required.length)}

      <div style={{ marginTop: 20, borderTop: `1px solid ${C.border}`, paddingTop: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Mapped Fields
        </div>
        {mapped.map(r => (
          <div key={r.sourceColumn} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: `1px solid #f3f4f6` }}>
            <span style={{ fontSize: 11, color: C.textMuted, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {r.sourceColumn}
            </span>
            <span style={{ fontSize: 11, color: C.primary, fontWeight: 600, marginLeft: 8, flexShrink: 0 }}>
              → {r.targetField}
            </span>
          </div>
        ))}
        {skipped.length > 0 && (
          <div style={{ marginTop: 10, fontSize: 11, color: "#9ca3af" }}>
            + {skipped.length} skipped column{skipped.length > 1 ? "s" : ""}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// Mapping table row
// ─────────────────────────────────────────────────────────────────

function MappingTableRow({
  row,
  idx,
  onChange,
}: {
  row:      MappingRow;
  idx:      number;
  onChange: (idx: number, field: keyof MappingRow, value: unknown) => void;
}) {
  const skipped = row.targetField === "";

  const selectStyle: React.CSSProperties = {
    width: "100%", padding: "7px 10px", fontSize: 12,
    border: `1px solid ${C.border}`, borderRadius: 6,
    background: skipped ? "#f9fafb" : C.card,
    color: skipped ? C.textMuted : C.textMain,
    cursor: "pointer", outline: "none",
  };

  const tdBase: React.CSSProperties = {
    padding: "10px 14px", fontSize: 13,
    borderBottom: `1px solid ${C.border}`,
    verticalAlign: "middle",
    background: skipped ? "#fafafa" : idx % 2 === 0 ? C.card : "#fcfbff",
  };

  return (
    <tr>
      <td style={{ ...tdBase, width: 36, color: C.textMuted, textAlign: "center", fontSize: 11 }}>
        {idx + 1}
      </td>

      <td style={{ ...tdBase, fontWeight: 600, color: skipped ? C.textMuted : C.textMain }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", flexShrink: 0, background: skipped ? "#d1d5db" : C.accent, display: "inline-block" }} />
          {row.sourceColumn}
        </div>
      </td>

      <td style={{ ...tdBase, minWidth: 200 }}>
        <select
          value={row.targetField}
          onChange={(e) => onChange(idx, "targetField", e.target.value as PortfolioImportFieldKey | "")}
          style={selectStyle}
        >
          {TARGET_FIELD_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </td>

      <td style={{ ...tdBase, textAlign: "center", width: 90 }}>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, cursor: skipped ? "not-allowed" : "pointer" }}>
          <input
            type="checkbox"
            checked={row.required}
            disabled={skipped}
            onChange={(e) => onChange(idx, "required", e.target.checked)}
            style={{ width: 14, height: 14, cursor: skipped ? "not-allowed" : "pointer", accentColor: C.primary }}
          />
          <span style={{ fontSize: 11, color: row.required && !skipped ? C.primary : C.textMuted, fontWeight: row.required && !skipped ? 700 : 400 }}>
            {row.required && !skipped ? "Yes" : "No"}
          </span>
        </label>
      </td>

      <td style={{ ...tdBase, minWidth: 160 }}>
        <select
          value={row.transform}
          disabled={skipped}
          onChange={(e) => onChange(idx, "transform", e.target.value as TransformOption)}
          style={{ ...selectStyle, opacity: skipped ? 0.5 : 1, cursor: skipped ? "not-allowed" : "pointer" }}
        >
          {TRANSFORM_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value} title={opt.hint}>{opt.label}</option>
          ))}
        </select>
      </td>

      <td style={{ ...tdBase, width: 80, textAlign: "center" }}>
        {skipped ? (
          <span style={{ background: "#f3f4f6", color: "#9ca3af", borderRadius: 20, padding: "2px 10px", fontSize: 10, fontWeight: 700 }}>SKIP</span>
        ) : (
          <span style={{ background: "#ede9fe", color: C.primary, borderRadius: 20, padding: "2px 10px", fontSize: 10, fontWeight: 700 }}>MAPPED</span>
        )}
      </td>
    </tr>
  );
}

// ─────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────

export default function PortfolioImportMappingPage() {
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

  const thStyle: React.CSSProperties = {
    padding: "10px 14px", textAlign: "left", fontSize: 11,
    fontWeight: 700, color: C.textMuted, textTransform: "uppercase",
    letterSpacing: "0.05em", borderBottom: `2px solid ${C.border}`,
    background: "#fafafa", whiteSpace: "nowrap",
  };

  return (
    <div style={{ minHeight: "100vh", background: C.pageBg, padding: "32px 24px" }}>
      <div style={{ maxWidth: 1280, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
            <div style={{ width: 4, height: 28, background: C.accent, borderRadius: 2 }} />
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: C.textMain }}>
              Portfolio Import — Field Mapping
            </h1>
            <span style={{ background: "#fef3c7", color: "#92400e", borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>
              DEMO ONLY
            </span>
          </div>
          <p style={{ margin: "0 0 0 16px", fontSize: 13, color: C.textMuted }}>
            Map source file columns to canonical import fields before validation.
          </p>
        </div>

        {/* Warning banner */}
        <div style={{
          background: "#fffbeb", border: "1px solid #fcd34d",
          borderLeft: `4px solid ${C.accent}`, borderRadius: 8,
          padding: "12px 16px", marginBottom: 24,
          display: "flex", alignItems: "flex-start", gap: 10,
        }}>
          <span style={{ fontSize: 18, flexShrink: 0 }}>⚠️</span>
          <div>
            <span style={{ fontWeight: 700, color: "#92400e", fontSize: 13 }}>
              No data is uploaded, parsed, or saved in this sprint.
            </span>
            <div style={{ color: "#92400e", fontSize: 12, marginTop: 3 }}>
              This is a UI shell for Sprint 3A-4. Sample source columns are shown for demonstration.
              File upload and real column detection will be implemented in a future sprint.
            </div>
          </div>
        </div>

        <PortfolioImportStepNav currentStep="mapping" />

        {/* Transform legend */}
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "14px 20px", marginBottom: 24 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>
            Transform Reference
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {TRANSFORM_OPTIONS.filter(o => o.value !== "none").map(opt => (
              <div key={opt.value} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 12px", background: "#f3f2fb", borderRadius: 20, border: `1px solid #c4b5fd` }}>
                <code style={{ fontSize: 11, fontWeight: 700, color: C.primary }}>{opt.value}</code>
                <span style={{ fontSize: 11, color: C.textMuted }}>— {opt.hint}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Main layout: table + sidebar */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 260px", gap: 20, alignItems: "start" }}>

          {/* Mapping table */}
          <div style={{ background: C.card, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: C.textMain }}>Column Mapping</span>
                <span style={{ fontSize: 11, color: C.textMuted }}>
                  {mappedCount} of {mapping.length} columns mapped
                </span>
              </div>
              <button
                onClick={resetMapping}
                style={{
                  padding: "5px 14px", fontSize: 11, fontWeight: 600,
                  background: "transparent", border: `1px solid ${C.border}`,
                  borderRadius: 6, color: C.textMuted, cursor: "pointer",
                }}
              >
                Reset to Defaults
              </button>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    {["#", "Source Column", "Target Field", "Required", "Transform", "Status"].map(h => (
                      <th key={h} style={h === "#" ? { ...thStyle, width: 36, textAlign: "center" } : thStyle}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mapping.map((row, idx) => (
                    <MappingTableRow key={row.sourceColumn} row={row} idx={idx} onChange={updateMapping} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Sidebar summary */}
          <MappingSummary rows={mapping} />
        </div>

        {/* Footer action bar */}
        <div style={{
          background: C.card, border: `1px solid ${C.border}`, borderRadius: 12,
          padding: "20px 24px", marginTop: 20,
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.textMain, marginBottom: 3 }}>
              Mapping Configuration
            </div>
            <div style={{ fontSize: 12, color: C.textMuted }}>
              {mappedCount} column{mappedCount !== 1 ? "s" : ""} mapped ·{" "}
              {requiredMet} required field{requiredMet !== 1 ? "s" : ""} assigned ·{" "}
              {mapping.filter(r => r.targetField === "").length} skipped
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              disabled
              style={{
                padding: "11px 22px", fontSize: 13, fontWeight: 600,
                background: "#f3f4f6", color: "#9ca3af",
                border: `1px solid #e5e7eb`, borderRadius: 8, cursor: "not-allowed",
              }}
            >
              ← Back to Source Selection
            </button>
            <button
              disabled
              title="Validation step will be enabled in a future sprint"
              style={{
                padding: "11px 28px", fontSize: 13, fontWeight: 700,
                background: "#d1d5db", color: "#9ca3af",
                border: `1px solid #d1d5db`, borderRadius: 8, cursor: "not-allowed",
              }}
            >
              Continue to Validation — Demo Only
            </button>
          </div>
        </div>

        {/* Footer note */}
        <div style={{ textAlign: "center", marginTop: 20, fontSize: 11, color: C.textMuted }}>
          Sprint 3A-4 · Field mapping shell · No upload · No parsing · No Firestore writes
        </div>

      </div>
    </div>
  );
}
