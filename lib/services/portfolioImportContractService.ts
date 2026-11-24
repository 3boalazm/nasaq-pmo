/**
 * lib/services/portfolioImportContractService.ts
 *
 * Sprint 3A-1 — Portfolio Import Architecture Contract
 *
 * PURE HELPERS ONLY:
 *   - No Firebase imports
 *   - No browser APIs
 *   - No file reading / CSV parsing
 *   - No Firestore write operations
 *   - Fully typed TypeScript
 *
 * These functions create default structures and compute summaries
 * from already-parsed preview rows. Actual parsing and writing
 * are handled in later sprints (3A-2 validation, 3A-4 write path).
 */

import type {
  PortfolioImportContract,
  PortfolioImportFieldKey,
  PortfolioImportPreviewRow,
  PortfolioImportPreviewSummary,
  PortfolioImportValidationRule,
} from "../types/portfolioImport";

// ─────────────────────────────────────────────────────────────────
// Default required fields for a portfolio_project import
// ─────────────────────────────────────────────────────────────────
const DEFAULT_REQUIRED_FIELDS: PortfolioImportFieldKey[] = [
  "externalId",
  "projectNameEn",
  "projectNameAr",
  "ownerDepartment",
  "startDate",
  "endDate",
  "status",
];

const DEFAULT_OPTIONAL_FIELDS: PortfolioImportFieldKey[] = [
  "projectName",
  "description",
  "sponsor",
  "projectManager",
  "budget",
  "priority",
  "strategicObjective",
  "programName",
  "portfolioName",
  "benefits",
  "risks",
  "notes",
];

// ─────────────────────────────────────────────────────────────────
// Default validation rules (structural only — no org-specific data)
// ─────────────────────────────────────────────────────────────────
const DEFAULT_VALIDATION_RULES: PortfolioImportValidationRule[] = [
  {
    field: "externalId",
    required: true,
    type: "string",
    maxLength: 100,
  },
  {
    field: "projectNameEn",
    required: true,
    type: "string",
    maxLength: 300,
  },
  {
    field: "projectNameAr",
    required: true,
    type: "string",
    maxLength: 300,
  },
  {
    field: "ownerDepartment",
    required: true,
    type: "string",
    maxLength: 200,
  },
  {
    field: "startDate",
    required: true,
    type: "date",
  },
  {
    field: "endDate",
    required: true,
    type: "date",
  },
  {
    field: "status",
    required: true,
    type: "string",
    allowedValues: [
      "planning",
      "active",
      "on_hold",
      "completed",
      "cancelled",
    ],
  },
  {
    field: "budget",
    required: false,
    type: "number",
    min: 0,
  },
  {
    field: "priority",
    required: false,
    type: "string",
    allowedValues: ["critical", "high", "medium", "low"],
  },
  {
    field: "sponsor",
    required: false,
    type: "string",
    maxLength: 200,
  },
  {
    field: "projectManager",
    required: false,
    type: "string",
    maxLength: 200,
  },
  {
    field: "description",
    required: false,
    type: "string",
    maxLength: 2000,
  },
  {
    field: "strategicObjective",
    required: false,
    type: "string",
    maxLength: 500,
  },
  {
    field: "programName",
    required: false,
    type: "string",
    maxLength: 300,
  },
  {
    field: "portfolioName",
    required: false,
    type: "string",
    maxLength: 300,
  },
  {
    field: "benefits",
    required: false,
    type: "string",
    maxLength: 2000,
  },
  {
    field: "risks",
    required: false,
    type: "string",
    maxLength: 2000,
  },
  {
    field: "notes",
    required: false,
    type: "string",
    maxLength: 2000,
  },
];

// ─────────────────────────────────────────────────────────────────
// createDefaultPortfolioImportContract
//
// Returns a safe default contract for importing portfolio_project
// records from a CSV source in preview_only mode.
//
// The caller may override any field before using the contract.
// This function never writes to Firestore.
// ─────────────────────────────────────────────────────────────────
export function createDefaultPortfolioImportContract(): PortfolioImportContract {
  return {
    entityType: "portfolio_project",
    sourceType: "csv",
    mode: "preview_only",
    requiredFields: [...DEFAULT_REQUIRED_FIELDS],
    optionalFields: [...DEFAULT_OPTIONAL_FIELDS],
    validationRules: DEFAULT_VALIDATION_RULES.map((r) => ({ ...r })),
    notes: [
      "Imported projects are represented as portfolio_project — not client_engagement.",
      "externalId must be unique within the organization to support idempotent re-imports.",
      "Dates must be ISO 8601 (YYYY-MM-DD) or locale-formatted strings; normalization occurs before validation.",
      "budget values are treated as SAR unless the source specifies otherwise.",
      "No Firestore write path is active in Sprint 3A-1. Mode is preview_only.",
    ],
  };
}

// ─────────────────────────────────────────────────────────────────
// summarizePortfolioImportPreview
//
// Computes aggregate row counts from an array of preview rows.
// Pure function — no side effects, no I/O.
// ─────────────────────────────────────────────────────────────────
export function summarizePortfolioImportPreview(
  rows: PortfolioImportPreviewRow[]
): PortfolioImportPreviewSummary {
  let validRows = 0;
  let warningRows = 0;
  let errorRows = 0;
  let issuesCount = 0;

  for (const row of rows) {
    switch (row.status) {
      case "valid":
        validRows++;
        break;
      case "warning":
        warningRows++;
        break;
      case "error":
        errorRows++;
        break;
    }
    issuesCount += row.issues.length;
  }

  return {
    totalRows: rows.length,
    validRows,
    warningRows,
    errorRows,
    issuesCount,
  };
}
