"use client";
/**
 * components/projects/import/PortfolioImportStepNav.tsx
 *
 * Sprint 3A-7 — Shared navigation component for the portfolio import flow.
 *
 * Renders:
 *   1. A 6-step visual progress indicator
 *   2. Quick-nav tabs for the 4 available import pages
 *
 * Props:
 *   currentStep: "source" | "mapping" | "preview" | "confirm"
 *
 * Rules:
 *   - No Firebase imports
 *   - No browser-only APIs
 *   - Inline CSS only — no className, no Tailwind
 *   - Used in import pages only
 *
 * @see docs/sprint-3a-7-portfolio-import-navigation.md
 */

import Link from "next/link";
import type { CSSProperties } from "react";

// ─────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────

export type ImportStep = "source" | "mapping" | "preview" | "confirm";

// ─────────────────────────────────────────────────────────────────
// Flow configuration
// ─────────────────────────────────────────────────────────────────

interface FlowStepConfig {
  readonly key:       string;
  readonly label:     string;
  readonly stepNum:   number;
  readonly href:      string | null;
  readonly available: boolean;
  readonly navKey:    ImportStep | null;
}

const FLOW_STEPS: FlowStepConfig[] = [
  { key: "source",     label: "Source Selection",  stepNum: 1, href: "/projects/import",         available: true,  navKey: "source"  },
  { key: "mapping",    label: "Field Mapping",      stepNum: 2, href: "/projects/import/mapping", available: true,  navKey: "mapping" },
  { key: "validation", label: "Validation",         stepNum: 3, href: null,                       available: false, navKey: null      },
  { key: "preview",    label: "Preview",            stepNum: 4, href: "/projects/import/preview", available: true,  navKey: "preview" },
  { key: "confirm",    label: "User Confirmation",  stepNum: 5, href: "/projects/import/confirm", available: true,  navKey: "confirm" },
  { key: "commit",     label: "Commit",             stepNum: 6, href: null,                       available: false, navKey: null      },
];

// Maps ImportStep key → visual index in the 6-step flow
const STEP_INDEX: Record<ImportStep, number> = {
  source:  0,
  mapping: 1,
  preview: 3,
  confirm: 4,
};

// ─────────────────────────────────────────────────────────────────
// Style tokens
// ─────────────────────────────────────────────────────────────────

const C = {
  primary:      "#3c3489",
  primaryLight: "#ede9fe",
  accent:       "#c9983a",
  card:         "#ffffff",
  border:       "#e5e7eb",
  textMain:     "#1e1b4b",
  textMuted:    "#6b7280",
} as const;

// ─────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────

interface PortfolioImportStepNavProps {
  currentStep: ImportStep;
}

// ─────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────

export default function PortfolioImportStepNav({ currentStep }: PortfolioImportStepNavProps) {
  const currentIdx  = STEP_INDEX[currentStep];
  const currentNum  = FLOW_STEPS[currentIdx].stepNum;
  const totalSteps  = FLOW_STEPS.length;

  // ── Step indicator ──────────────────────────────────────────────
  function renderStepIndicator() {
    return (
      <div style={{ display: "flex", alignItems: "center" }}>
        {FLOW_STEPS.map((step, i) => {
          const done   = i < currentIdx;
          const active = i === currentIdx;
          const future = i > currentIdx;

          const circle: CSSProperties = {
            width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 11, fontWeight: 700,
            background: done   ? C.primary
                      : active ? C.accent
                      : "#d1d5db",
            color: done || active ? "#fff" : C.textMuted,
            boxShadow: active ? `0 0 0 3px ${C.accent}44` : "none",
            opacity: future && !step.available ? 0.55 : 1,
          };
          const label: CSSProperties = {
            fontSize: 10, fontWeight: active ? 700 : 500,
            marginTop: 4, whiteSpace: "nowrap",
            color: done   ? C.primary
                 : active ? C.accent
                 : C.textMuted,
          };
          const connector: CSSProperties = {
            flex: 1, height: 2, margin: "0 4px", marginBottom: 14,
            background: done ? C.primary : "#d1d5db",
          };

          return (
            <div
              key={step.key}
              style={{
                display:  "flex",
                alignItems: "center",
                flex: i < FLOW_STEPS.length - 1 ? 1 : "unset",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div style={circle}>{step.stepNum}</div>
                <span style={label}>{step.label}</span>
              </div>
              {i < FLOW_STEPS.length - 1 && <div style={connector} />}
            </div>
          );
        })}
      </div>
    );
  }

  // ── Navigation tabs (available pages only) ──────────────────────
  const navTabs = FLOW_STEPS.filter((s) => s.available && s.navKey !== null);

  function renderNavTabs() {
    return (
      <div style={{
        display:       "flex",
        gap:           6,
        marginTop:     18,
        paddingTop:    16,
        borderTop:     `1px solid ${C.border}`,
        flexWrap:      "wrap",
      }}>
        <span style={{
          fontSize:    11,
          color:       C.textMuted,
          fontWeight:  600,
          alignSelf:   "center",
          marginRight: 4,
          whiteSpace:  "nowrap",
        }}>
          Jump to:
        </span>

        {navTabs.map((step) => {
          const isCurrent = step.navKey === currentStep;

          if (isCurrent) {
            return (
              <span
                key={step.key}
                style={{
                  display:      "inline-flex",
                  alignItems:   "center",
                  gap:          5,
                  padding:      "5px 14px",
                  background:   C.primary,
                  color:        "#fff",
                  borderRadius: 20,
                  fontSize:     12,
                  fontWeight:   700,
                  border:       `1px solid ${C.primary}`,
                  userSelect:   "none",
                }}
              >
                <span style={{ fontSize: 10 }}>●</span>
                {step.label}
              </span>
            );
          }

          return (
            <Link
              key={step.key}
              href={step.href as string}
              style={{
                display:        "inline-flex",
                alignItems:     "center",
                gap:            5,
                padding:        "5px 14px",
                background:     "transparent",
                color:          C.textMuted,
                borderRadius:   20,
                fontSize:       12,
                fontWeight:     600,
                border:         `1px solid ${C.border}`,
                textDecoration: "none",
                transition:     "border-color 0.12s ease, color 0.12s ease",
              }}
            >
              <span style={{ fontSize: 10, color: C.accent }}>○</span>
              {step.label}
            </Link>
          );
        })}

        <span style={{
          marginLeft:  "auto",
          fontSize:    10,
          color:       C.textMuted,
          alignSelf:   "center",
          fontStyle:   "italic",
        }}>
          Validation &amp; Commit available in future sprints
        </span>
      </div>
    );
  }

  // ── Wrapper card ────────────────────────────────────────────────
  return (
    <div style={{
      background:    C.card,
      borderRadius:  12,
      border:        `1px solid ${C.border}`,
      padding:       "20px 24px",
      marginBottom:  24,
    }}>
      <div style={{
        fontSize:      11,
        fontWeight:    700,
        color:         C.textMuted,
        textTransform: "uppercase",
        letterSpacing: "0.08em",
        marginBottom:  16,
      }}>
        Import Flow — Step {currentNum} of {totalSteps}
      </div>

      {renderStepIndicator()}
      {renderNavTabs()}
    </div>
  );
}
