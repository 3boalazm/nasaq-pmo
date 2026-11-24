/**
 * lib/services/portfolioImportReadinessService.ts
 *
 * Sprint 3A-8 — Portfolio Import Readiness Gate
 *
 * PURE FUNCTION ONLY:
 *   - No Firebase imports
 *   - No file I/O
 *   - No browser APIs
 *   - No write operations
 *
 * Evaluates whether a preview session is structurally ready for commit.
 * The caller decides whether to allow commit — this function only reports.
 *
 * @see lib/types/portfolioImport.ts
 * @see docs/sprint-3a-8-portfolio-import-readiness-gate.md
 */

import type {
  PortfolioImportPreviewResult,
  PortfolioImportReadinessCheck,
  PortfolioImportReadinessResult,
  PortfolioImportReadinessStatus,
} from "../types/portfolioImport";

// ─────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────

function check(
  id:      string,
  label:   string,
  status:  PortfolioImportReadinessStatus,
  message: string
): PortfolioImportReadinessCheck {
  return { id, label, status, message };
}

// ─────────────────────────────────────────────────────────────────
// evaluatePortfolioImportReadiness
//
// Runs 5 structural checks against a PortfolioImportPreviewResult.
// Returns a PortfolioImportReadinessResult — never writes to Firestore.
//
// Check logic:
//   blocked  — hard stop; commit must not proceed
//   warning  — soft stop; commit may proceed with acknowledgement
//   ready    — no issues found for this check
//
// Overall status:
//   blocked  — one or more checks are blocked
//   warning  — no blocked checks, one or more warnings
//   ready    — all checks pass with no warnings
// ─────────────────────────────────────────────────────────────────

export function evaluatePortfolioImportReadiness(
  preview: PortfolioImportPreviewResult
): PortfolioImportReadinessResult {
  const checks: PortfolioImportReadinessCheck[] = [];
  const { summary, entityType, mode, mapping } = preview;

  // ── Check 1: rows present ─────────────────────────────────────
  const hasRows = summary.totalRows > 0;
  checks.push(
    check(
      "rows_present",
      "Rows present in import session",
      hasRows ? "ready" : "blocked",
      hasRows
        ? `${summary.totalRows} row(s) loaded — ready for evaluation`
        : "Import session is empty — no rows to commit"
    )
  );

  // ── Check 2: no blocking validation errors ────────────────────
  const noErrors = summary.errorRows === 0;
  const errStatus: PortfolioImportReadinessStatus =
    noErrors ? (summary.warningRows > 0 ? "warning" : "ready") : "blocked";

  checks.push(
    check(
      "no_errors",
      "No blocking validation errors",
      errStatus,
      noErrors
        ? summary.warningRows > 0
          ? `${summary.warningRows} row(s) have warnings — review before committing`
          : "All rows passed validation with no issues"
        : `${summary.errorRows} row(s) have errors — must be resolved or excluded before commit`
    )
  );

  // ── Check 3: entity type is portfolio_project ─────────────────
  const correctEntity = entityType === "portfolio_project";
  checks.push(
    check(
      "entity_type",
      "Entity type confirmed as portfolio_project",
      correctEntity ? "ready" : "blocked",
      correctEntity
        ? "Records will be created as portfolio_project, separate from client_engagement"
        : `Entity type '${entityType}' is not supported — only portfolio_project may be imported`
    )
  );

  // ── Check 4: import mode is recognized ───────────────────────
  const VALID_MODES = ["preview_only", "validate_only", "commit_later"] as const;
  const modeOk = (VALID_MODES as readonly string[]).includes(mode);
  checks.push(
    check(
      "import_mode",
      "Import mode is recognized",
      modeOk ? "ready" : "blocked",
      modeOk
        ? `Mode: '${mode}'`
        : `Mode '${mode}' is not a recognized portfolio import mode`
    )
  );

  // ── Check 5: field mapping is configured ─────────────────────
  const hasMapping = mapping.length > 0;
  checks.push(
    check(
      "mapping_present",
      "Field mapping is configured",
      hasMapping ? "ready" : "blocked",
      hasMapping
        ? `${mapping.length} field(s) mapped to canonical import schema`
        : "No field mapping configured — return to the Field Mapping step"
    )
  );

  // ── Aggregate ─────────────────────────────────────────────────
  const blockingCount = checks.filter((c) => c.status === "blocked").length;
  const warningCount  = checks.filter((c) => c.status === "warning").length;

  const overallStatus: PortfolioImportReadinessStatus =
    blockingCount > 0 ? "blocked"
    : warningCount > 0 ? "warning"
    : "ready";

  return {
    status:       overallStatus,
    checks,
    blockingCount,
    warningCount,
  };
}
