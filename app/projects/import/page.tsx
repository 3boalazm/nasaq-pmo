"use client";
/**
 * app/projects/import/page.tsx
 *
 * Sprint 3A-5 — Portfolio Import Source Selection UI Shell
 *
 * Entry point for the portfolio project import flow.
 *
 * DEMO ONLY:
 *   - No file uploads
 *   - No CSV / Excel parsing
 *   - No Firestore writes
 *   - Source cards are "Coming Soon"
 *   - Links to Sprint 3A-3 (preview) and 3A-4 (mapping) demos
 *
 * @see docs/sprint-3a-5-portfolio-import-source-selection-ui.md
 */

import { useState } from "react";
import Link from "next/link";
import PortfolioImportStepNav from "@/components/projects/import/PortfolioImportStepNav";

// ─────────────────────────────────────────────────────────────────
// Style tokens (shared with sprint 3A-3 / 3A-4)
// ─────────────────────────────────────────────────────────────────

const C = {
  primary:      "#3c3489",
  primaryLight: "#ede9fe",
  accent:       "#c9983a",
  accentLight:  "#fef9eb",
  pageBg:       "#f3f2fb",
  card:         "#ffffff",
  border:       "#e5e7eb",
  textMain:     "#1e1b4b",
  textMuted:    "#6b7280",
  disabled:     "#9ca3af",
  disabledBg:   "#f3f4f6",
} as const;
// ─────────────────────────────────────────────────────────────────
// Source type card data
// ─────────────────────────────────────────────────────────────────

interface SourceCardData {
  id:          string;
  icon:        string;
  title:       string;
  titleAr:     string;
  description: string;
  accepts:     string;
  accentColor: string;
  bgColor:     string;
}

const SOURCE_CARDS: SourceCardData[] = [
  {
    id:          "csv",
    icon:        "📄",
    title:       "CSV File",
    titleAr:     "ملف CSV",
    description: "Import portfolio projects from a comma-separated values file. Best for large datasets exported from spreadsheet applications.",
    accepts:     ".csv",
    accentColor: "#16a34a",
    bgColor:     "#f0fdf4",
  },
  {
    id:          "excel",
    icon:        "📊",
    title:       "Excel File",
    titleAr:     "ملف Excel",
    description: "Import directly from an Excel workbook (.xlsx). Supports multiple sheets and formatted numeric values.",
    accepts:     ".xlsx, .xls",
    accentColor: "#0369a1",
    bgColor:     "#f0f9ff",
  },
  {
    id:          "manual",
    icon:        "✏️",
    title:       "Manual Entry",
    titleAr:     "إدخال يدوي",
    description: "Enter a small number of portfolio projects manually using a structured form, without uploading any file.",
    accepts:     "—",
    accentColor: C.primary,
    bgColor:     C.primaryLight,
  },
];

// ─────────────────────────────────────────────────────────────────
// Source card component with hover state
// ─────────────────────────────────────────────────────────────────

function SourceCard({ card }: { card: SourceCardData }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background:    C.card,
        border:        `2px solid ${hovered ? card.accentColor : C.border}`,
        borderRadius:  14,
        padding:       28,
        display:       "flex",
        flexDirection: "column",
        gap:           12,
        position:      "relative",
        transition:    "border-color 0.15s ease, box-shadow 0.15s ease",
        boxShadow:     hovered ? `0 4px 20px ${card.accentColor}22` : "0 1px 4px rgba(0,0,0,0.05)",
        cursor:        "default",
        opacity:       0.82,
      }}
    >
      {/* Coming soon badge */}
      <div style={{
        position:     "absolute",
        top:          14,
        right:        14,
        background:   "#f3f4f6",
        color:        C.textMuted,
        borderRadius: 20,
        padding:      "3px 10px",
        fontSize:     10,
        fontWeight:   700,
        letterSpacing:"0.04em",
      }}>
        COMING SOON
      </div>

      {/* Icon + title */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{
          width: 48, height: 48, borderRadius: 12,
          background: card.bgColor,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 24, flexShrink: 0,
          border: `1px solid ${card.accentColor}33`,
        }}>
          {card.icon}
        </div>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: C.textMain }}>{card.title}</div>
          <div style={{ fontSize: 12, color: C.textMuted, direction: "rtl", fontFamily: "system-ui, sans-serif" }}>{card.titleAr}</div>
        </div>
      </div>

      {/* Description */}
      <p style={{ margin: 0, fontSize: 13, color: C.textMuted, lineHeight: 1.6 }}>
        {card.description}
      </p>

      {/* Accepts row */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
        <span style={{ fontSize: 11, color: C.textMuted }}>Accepts:</span>
        <code style={{ fontSize: 11, background: "#f3f4f6", color: card.accentColor, padding: "2px 8px", borderRadius: 4, fontWeight: 600 }}>
          {card.accepts}
        </code>
      </div>

      {/* Disabled select button */}
      <button
        disabled
        style={{
          marginTop:    8,
          padding:      "9px 0",
          width:        "100%",
          background:   C.disabledBg,
          color:        C.disabled,
          border:       `1px solid ${C.border}`,
          borderRadius: 8,
          fontSize:     13,
          fontWeight:   600,
          cursor:       "not-allowed",
        }}
      >
        Select {card.title} — Coming Soon
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// Demo navigation card with hover state
// ─────────────────────────────────────────────────────────────────

function DemoNavCard({
  href,
  sprint,
  title,
  description,
  stepLabel,
  stepColor,
}: {
  href:        string;
  sprint:      string;
  title:       string;
  description: string;
  stepLabel:   string;
  stepColor:   string;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <Link
      href={href}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display:       "block",
        textDecoration:"none",
        background:    hovered ? "#faf9ff" : C.card,
        border:        `1px solid ${hovered ? C.primary : C.border}`,
        borderRadius:  10,
        padding:       "16px 20px",
        transition:    "border-color 0.15s ease, background 0.15s ease",
        boxShadow:     hovered ? `0 2px 12px ${C.primary}18` : "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span style={{
              background: stepColor + "22", color: stepColor,
              borderRadius: 20, padding: "2px 10px",
              fontSize: 10, fontWeight: 700, letterSpacing: "0.04em",
            }}>
              {sprint}
            </span>
            <span style={{
              background: "#fef3c7", color: "#92400e",
              borderRadius: 20, padding: "2px 8px",
              fontSize: 10, fontWeight: 700,
            }}>
              DEMO ONLY
            </span>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.textMain, marginBottom: 4 }}>
            {title}
          </div>
          <div style={{ fontSize: 12, color: C.textMuted, lineHeight: 1.5 }}>
            {description}
          </div>
        </div>
        <div style={{
          flexShrink: 0,
          background: stepColor + "18",
          border: `1px solid ${stepColor}44`,
          borderRadius: 8,
          padding: "4px 10px",
          fontSize: 11, fontWeight: 700, color: stepColor,
          whiteSpace: "nowrap",
        }}>
          {stepLabel} →
        </div>
      </div>
    </Link>
  );
}

// ─────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────

export default function PortfolioImportPage() {
  return (
    <div style={{ minHeight: "100vh", background: C.pageBg, padding: "32px 24px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <div style={{ width: 4, height: 28, background: C.accent, borderRadius: 2 }} />
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: C.textMain }}>
              Portfolio Project Import
            </h1>
            <span style={{ background: C.primaryLight, color: C.primary, borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>
              3A-5 SHELL
            </span>
          </div>
          <p style={{ margin: "0 0 0 16px", fontSize: 13, color: C.textMuted, maxWidth: 640 }}>
            Import portfolio projects from an external source into the platform.
            This is a staged workflow — each step must complete before the next begins.
            Imported projects are stored as <code style={{ fontSize: 12, background: C.primaryLight, color: C.primary, padding: "1px 6px", borderRadius: 4 }}>portfolio_project</code> entities,
            separate from the platform implementation engagement.
          </p>
        </div>

        {/* Notice banner */}
        <div style={{
          background:   "#fffbeb",
          border:       "1px solid #fcd34d",
          borderLeft:   `4px solid ${C.accent}`,
          borderRadius: 8,
          padding:      "12px 16px",
          marginBottom: 24,
          display:      "flex",
          alignItems:   "flex-start",
          gap:          10,
        }}>
          <span style={{ fontSize: 18, flexShrink: 0 }}>⚠️</span>
          <div>
            <span style={{ fontWeight: 700, color: "#92400e", fontSize: 13 }}>
              No files are uploaded or saved in this sprint.
            </span>
            <div style={{ color: "#92400e", fontSize: 12, marginTop: 3 }}>
              Source type selection, field mapping UI, and validation preview are available as demo shells.
              Real file parsing and Firestore commit will be enabled in future sprints after the full flow is validated.
            </div>
          </div>
        </div>

        <PortfolioImportStepNav currentStep="source" />

        {/* Import flow explanation */}
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "20px 24px", marginBottom: 28 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.textMain, marginBottom: 16 }}>
            How the import flow works
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8 }}>
            {[
              { step: "1", label: "Source Selection", desc: "Choose CSV, Excel, or manual entry", color: C.accent },
              { step: "2", label: "Field Mapping",    desc: "Map source columns to platform fields", color: C.primary },
              { step: "3", label: "Validation",       desc: "Check each row for errors and warnings", color: "#0369a1" },
              { step: "4", label: "Preview",          desc: "Review results before committing", color: "#16a34a" },
              { step: "5", label: "Confirmation",     desc: "Explicit user sign-off required", color: "#7c3aed" },
              { step: "6", label: "Commit",           desc: "Idempotent write to Firestore", color: "#b91c1c" },
            ].map((item) => (
              <div
                key={item.step}
                style={{
                  padding: "12px 10px",
                  borderRadius: 8,
                  background: "#fafafa",
                  border: `1px solid ${C.border}`,
                  textAlign: "center",
                }}
              >
                <div style={{ width: 24, height: 24, borderRadius: "50%", background: item.color, color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 8px" }}>
                  {item.step}
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, color: C.textMain, marginBottom: 4 }}>{item.label}</div>
                <div style={{ fontSize: 10, color: C.textMuted, lineHeight: 1.4 }}>{item.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Source type cards */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.textMain, marginBottom: 14 }}>
            Select Import Source
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
            {SOURCE_CARDS.map((card) => (
              <SourceCard key={card.id} card={card} />
            ))}
          </div>
        </div>

        {/* Demo navigation section */}
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "20px 24px", marginBottom: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.textMain }}>
              Available Demo Screens
            </div>
            <span style={{ fontSize: 11, color: C.textMuted }}>
              — Explore Sprint 3A-3 and 3A-4 shells independently
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <DemoNavCard
              href="/projects/import/mapping"
              sprint="Sprint 3A-4"
              title="Field Mapping UI"
              description="Interactive column-to-field mapping table. Change target fields, required flags, and transform types. Live summary sidebar."
              stepLabel="Step 2"
              stepColor={C.primary}
            />
            <DemoNavCard
              href="/projects/import/preview"
              sprint="Sprint 3A-3"
              title="Validation Preview UI"
              description="See the full validation pipeline in action with mock data. Rows 2 and 3 contain intentional errors to demonstrate the issues panel."
              stepLabel="Step 4"
              stepColor="#16a34a"
            />
          </div>
        </div>

        {/* Technical notes */}
        <div style={{ background: "#f8f7ff", border: `1px solid #c4b5fd`, borderRadius: 10, padding: "16px 20px", marginBottom: 24 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.primary, marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Architecture Notes
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {[
              { label: "Entity type for imports",    value: "portfolio_project (separate from client_engagement)" },
              { label: "Idempotency key",            value: "externalId — checked before each write"             },
              { label: "Write path sprint",          value: "Sprint 3A-8 — after full round-trip validated"      },
              { label: "Firestore collection scope", value: "organizations/{orgId}/projects"                      },
              { label: "Types source",               value: "lib/types/portfolioImport.ts (Sprint 3A-1)"         },
              { label: "Validation helpers",         value: "lib/services/portfolioImportValidationService.ts"   },
            ].map((note) => (
              <div key={note.label} style={{ display: "flex", gap: 8, padding: "6px 0", borderBottom: `1px solid #e9e8f8` }}>
                <span style={{ fontSize: 11, color: C.textMuted, flexShrink: 0, minWidth: 180 }}>{note.label}:</span>
                <code style={{ fontSize: 11, color: C.primary, wordBreak: "break-all" }}>{note.value}</code>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div style={{ textAlign: "center", fontSize: 11, color: C.textMuted }}>
          Sprint 3A-5 · Source selection shell · No upload · No parsing · No Firestore writes
        </div>

      </div>
    </div>
  );
}
