/**
 * lib/types/portfolioImport.ts
 *
 * Sprint 3A-1 — Portfolio Import Architecture Contract
 *
 * CONTRACT-ONLY FILE — No Firestore write path exists yet.
 * No CSV parsing. No bulk writes. Pure type definitions.
 *
 * Future import flow:
 *   Upload/Source Selection → Field Mapping → Validation
 *   → Preview → User Confirmation → Commit
 *
 * Imported projects must use entityType = "portfolio_project".
 * The platform implementation project remains "client_engagement".
 *
 * @see docs/sprint-3a-1-portfolio-import-contract.md
 */

// ─────────────────────────────────────────────
// A) Source type — where the data comes from
// ─────────────────────────────────────────────
export type PortfolioImportSourceType =
  | "csv"
  | "excel"
  | "manual";

// ─────────────────────────────────────────────
// B) Entity type — what is being imported
// ─────────────────────────────────────────────
export type PortfolioImportEntityType =
  | "portfolio_project";

// ─────────────────────────────────────────────
// C) Import mode — what the session does
// ─────────────────────────────────────────────
export type PortfolioImportMode =
  | "preview_only"   // show rows, never write
  | "validate_only"  // run validation, never write
  | "commit_later";  // validate + preview; user confirms before write

// ─────────────────────────────────────────────
// D) Per-row status after validation
// ─────────────────────────────────────────────
export type PortfolioImportRowStatus =
  | "valid"
  | "warning"
  | "error";

// ─────────────────────────────────────────────
// E) Issue severity level
// ─────────────────────────────────────────────
export type PortfolioImportSeverity =
  | "info"
  | "warning"
  | "error";

// ─────────────────────────────────────────────
// F) Safe expected field keys
// ─────────────────────────────────────────────
export type PortfolioImportFieldKey =
  | "externalId"
  | "projectName"
  | "projectNameAr"
  | "projectNameEn"
  | "description"
  | "ownerDepartment"
  | "sponsor"
  | "projectManager"
  | "startDate"
  | "endDate"
  | "budget"
  | "priority"
  | "status"
  | "strategicObjective"
  | "programName"
  | "portfolioName"
  | "benefits"
  | "risks"
  | "notes";

// ─────────────────────────────────────────────
// G) Column-to-field mapping descriptor
// ─────────────────────────────────────────────
export interface PortfolioImportFieldMapping {
  /** Column header as it appears in the source file */
  sourceColumn: string;
  /** Target field in the canonical import schema */
  targetField: PortfolioImportFieldKey;
  /** Whether this field must have a non-empty value */
  required?: boolean;
  /** Transformation to apply before validation */
  transform?: "trim" | "number" | "date" | "boolean" | "split" | "none";
}

// ─────────────────────────────────────────────
// H) Single validation issue on a row or field
// ─────────────────────────────────────────────
export interface PortfolioImportIssue {
  rowNumber: number;
  /** Undefined when the issue is row-level, not field-level */
  field?: PortfolioImportFieldKey | string;
  severity: PortfolioImportSeverity;
  /** Machine-readable code, e.g. "MISSING_REQUIRED", "INVALID_DATE" */
  code: string;
  /** Human-readable message (English; localize at display layer) */
  message: string;
}

// ─────────────────────────────────────────────
// I) A single parsed + validated row
// ─────────────────────────────────────────────
export interface PortfolioImportPreviewRow {
  rowNumber: number;
  status: PortfolioImportRowStatus;
  /** Raw values from the source, keyed by source column name */
  raw: Record<string, unknown>;
  /** Values after field mapping + transformation */
  normalized: Partial<Record<PortfolioImportFieldKey, unknown>>;
  issues: PortfolioImportIssue[];
}

// ─────────────────────────────────────────────
// J) Aggregate counts across all rows
// ─────────────────────────────────────────────
export interface PortfolioImportPreviewSummary {
  totalRows: number;
  validRows: number;
  warningRows: number;
  errorRows: number;
  issuesCount: number;
}

// ─────────────────────────────────────────────
// K) Full preview result for a single import session
// ─────────────────────────────────────────────
export interface PortfolioImportPreviewResult {
  sourceType: PortfolioImportSourceType;
  entityType: PortfolioImportEntityType;
  mode: PortfolioImportMode;
  mapping: PortfolioImportFieldMapping[];
  rows: PortfolioImportPreviewRow[];
  summary: PortfolioImportPreviewSummary;
  /** ISO 8601 timestamp — set by the caller, not by Firestore */
  createdAt?: string;
}

// ─────────────────────────────────────────────
// L) Rule for validating a single field
// ─────────────────────────────────────────────
export interface PortfolioImportValidationRule {
  field: PortfolioImportFieldKey;
  required?: boolean;
  type?: "string" | "number" | "date" | "boolean" | "array";
  maxLength?: number;
  min?: number;
  max?: number;
  /** If set, value must be one of these strings */
  allowedValues?: string[];
}

// ─────────────────────────────────────────────
// M) Full import contract — describes a valid import session
// ─────────────────────────────────────────────
export interface PortfolioImportContract {
  entityType: PortfolioImportEntityType;
  sourceType: PortfolioImportSourceType;
  mode: PortfolioImportMode;
  requiredFields: PortfolioImportFieldKey[];
  optionalFields: PortfolioImportFieldKey[];
  validationRules: PortfolioImportValidationRule[];
  /** Human-readable notes for the import operator */
  notes?: string[];
}

// ─────────────────────────────────────────────────────────────────
// Sprint 3A-8 — Readiness Gate types
// ─────────────────────────────────────────────────────────────────

/** Overall readiness of an import session for commit. */
export type PortfolioImportReadinessStatus =
  | "ready"
  | "blocked"
  | "warning";

/** A single structural check performed by the readiness gate. */
export interface PortfolioImportReadinessCheck {
  /** Unique check identifier */
  id:       string;
  /** Human-readable check label */
  label:    string;
  /** Result of this check */
  status:   PortfolioImportReadinessStatus;
  /** Optional detail message */
  message?: string;
}

/** Aggregated result of all readiness checks for a preview session. */
export interface PortfolioImportReadinessResult {
  /** Worst status across all checks */
  status:        PortfolioImportReadinessStatus;
  checks:        PortfolioImportReadinessCheck[];
  blockingCount: number;
  warningCount:  number;
}

// ─────────────────────────────────────────────────────────────────
// Sprint 3B-1 — Commit Service types
// ─────────────────────────────────────────────────────────────────

/**
 * Overall outcome of a commit attempt.
 * "dry_run"               — dryRun=true; nothing was written
 * "blocked_by_gate"       — readiness gate or warning gate blocked the write
 * "blocked_missing_mapping" — write path not yet enabled (Sprint 3B-1 guard)
 * "success"               — all eligible rows written (Sprint 3B-2+)
 * "partial"               — some rows written, some skipped/errored (Sprint 3B-2+)
 */
export type PortfolioImportCommitStatus =
  | "dry_run"
  | "blocked_by_gate"
  | "blocked_missing_mapping"
  | "success"
  | "partial";

/**
 * Options passed to commitPortfolioImportPreview().
 *
 * dryRun defaults to TRUE — must be explicitly false to write.
 * orgId  must come from AuthContext — NEVER from the import file.
 */
export interface PortfolioImportCommitOptions {
  /** Organization ID — always from AuthContext, never from import file */
  orgId:           string;
  /**
   * When true (default), simulate the commit without writing to Firestore.
   * Must be EXPLICITLY set to false to trigger actual writes.
   */
  dryRun?:         boolean;
  /** User ID of the person triggering the commit — for audit trail */
  importedBy?:     string;
  /** If true, proceed even when readiness gate returns "warning" */
  allowWarnings?:  boolean;
  maxRows?:       number;
}

/** Result for a single row in a commit attempt. */
export interface PortfolioImportCommitRecordResult {
  rowNumber:   number;
  /** Value of the externalId field from the normalized row */
  externalId?: string;
  /** Outcome for this row */
  status: PortfolioImportCommitRecordStatus;           // dry-run mode — not written
  /** Firestore document ID if written */
  projectId?:  string;
  firestoreId?: string;
  /** Human-readable reason for the outcome */
  reason?:      string;
}

/** Aggregated result of a complete commit attempt. */
export interface PortfolioImportCommitResult {
  status:          PortfolioImportCommitStatus;
  /** Whether this was a dry run (no Firestore writes) */
  dryRun:          boolean;
  writtenCount:    number;
  skippedCount:    number;
  errorCount:      number;
  records:         PortfolioImportCommitRecordResult[];
  /** Human-readable explanation when status is blocked */
  blockedReason?:  string;
  /** Readiness gate status at time of commit attempt */
  readinessStatus: PortfolioImportReadinessStatus;
}

// ─────────────────────────────────────────────────────────────────
// Sprint 3B-2 — Refined commit types
// ─────────────────────────────────────────────────────────────────

/**
 * Per-row outcome status for a commit attempt.
 * "created"          — successfully written to Firestore
 * "skipped"          — skipped (duplicate externalId, row limit, or dry-run)
 * "blocked"          — blocked by row-level validation (missing required field)
 * "error"            — Firestore write threw an error
 * "dry_run"          — dry-run mode; nothing written (Sprint 3B-1 alias, kept for compat)
 */
export type PortfolioImportCommitRecordStatus =
  | "created"
  | "skipped"
  | "blocked"
  | "error"
  | "dry_run";
