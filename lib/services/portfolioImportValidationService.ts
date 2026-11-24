/**
 * lib/services/portfolioImportValidationService.ts
 *
 * Sprint 3A-2 — Portfolio Import Validation Helpers
 *
 * PURE FUNCTIONS ONLY:
 *   - No Firebase / Firestore imports
 *   - No browser APIs
 *   - No file reading
 *   - No CSV / Excel parsing
 *   - No write operations
 *   - Fully typed TypeScript (strict)
 *
 * Input contract:
 *   Raw row objects are already parsed by the caller
 *   (future Sprint 3A-4 source parser).
 *   These helpers only validate and normalize.
 *
 * @see lib/types/portfolioImport.ts
 * @see lib/services/portfolioImportContractService.ts
 * @see docs/sprint-3a-2-portfolio-import-validation.md
 */

import type {
  PortfolioImportEntityType,
  PortfolioImportFieldKey,
  PortfolioImportFieldMapping,
  PortfolioImportIssue,
  PortfolioImportMode,
  PortfolioImportPreviewResult,
  PortfolioImportPreviewRow,
  PortfolioImportRowStatus,
  PortfolioImportSourceType,
  PortfolioImportValidationRule,
} from "../types/portfolioImport";

import { summarizePortfolioImportPreview } from "./portfolioImportContractService";

// ─────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────

/** Coerce any value to string for string-based transforms. */
function toStr(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

/**
 * Parse a value as a number.
 * Returns the number if valid, otherwise returns the original value.
 */
function parseNumber(value: unknown): unknown {
  if (typeof value === "number" && !Number.isNaN(value)) return value;
  const str = toStr(value).trim().replace(/,/g, ""); // strip thousands separators
  if (str === "") return value;
  const n = Number(str);
  return Number.isNaN(n) ? value : n;
}

/**
 * Parse a value as an ISO 8601 date string (YYYY-MM-DD).
 * Accepts:
 *   - ISO strings: "2024-03-15", "2024-03-15T00:00:00Z"
 *   - Slash/dot separated: "15/03/2024", "2024.03.15"
 *   - Excel serial date numbers (days since 1900-01-01)
 *
 * Returns ISO date string if parseable, otherwise the original value.
 */
function parseDate(value: unknown): unknown {
  if (value === null || value === undefined || toStr(value).trim() === "") {
    return value;
  }

  // Excel serial number (number type)
  if (typeof value === "number" && value > 0) {
    // Excel epoch: Jan 1 1900 = serial 1 (with off-by-one for Lotus bug)
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const ms = excelEpoch.getTime() + value * 86400000;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }

  const str = toStr(value).trim();

  // Already ISO: YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(str)) {
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) return str.slice(0, 10);
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmy = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    const d = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }

  // MM/DD/YYYY (US format)
  const mdy = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (mdy) {
    const d = new Date(Date.UTC(Number(mdy[3]), Number(mdy[1]) - 1, Number(mdy[2])));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }

  // Try native Date parse as last resort
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);

  return value; // unparseable — return original for error reporting
}

/** Arabic and English truthy/falsy string literals. */
const TRUTHY = new Set(["true", "1", "yes", "y", "نعم"]);
const FALSY = new Set(["false", "0", "no", "n", "لا"]);

/**
 * Parse a value as boolean.
 * Supports true/false, yes/no, 1/0, نعم/لا.
 * Returns boolean if recognized, otherwise original value.
 */
function parseBoolean(value: unknown): unknown {
  if (typeof value === "boolean") return value;
  if (value === 1) return true;
  if (value === 0) return false;
  const str = toStr(value).trim().toLowerCase();
  if (TRUTHY.has(str)) return true;
  if (FALSY.has(str)) return false;
  return value; // unrecognized
}

/**
 * Split a comma-separated string into a trimmed string array.
 * Non-string values are wrapped in a single-element array.
 */
function parseSplit(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(toStr).map((s) => s.trim()).filter(Boolean);
  const str = toStr(value);
  return str
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// ─────────────────────────────────────────────────────────────────
// A) normalizePortfolioImportValue
// ─────────────────────────────────────────────────────────────────

/**
 * Apply a transform to a raw import value before validation.
 *
 * Supported transforms:
 *   "trim"    — whitespace trim (string coercion applied first)
 *   "number"  — parse as number; return original on failure
 *   "date"    — parse as ISO date string; return original on failure
 *   "boolean" — parse true/false, yes/no, 1/0, نعم/لا
 *   "split"   — comma-separated → string[]
 *   "none"    — return value as-is (default)
 */
export function normalizePortfolioImportValue(
  value: unknown,
  transform?: PortfolioImportFieldMapping["transform"]
): unknown {
  switch (transform) {
    case "trim":
      return toStr(value).trim();

    case "number":
      return parseNumber(value);

    case "date":
      return parseDate(value);

    case "boolean":
      return parseBoolean(value);

    case "split":
      return parseSplit(value);

    case "none":
    case undefined:
    default:
      return value;
  }
}

// ─────────────────────────────────────────────────────────────────
// Internal: field-level validation against a single rule
// ─────────────────────────────────────────────────────────────────

function validateField(
  rowNumber: number,
  field: PortfolioImportFieldKey,
  normalizedValue: unknown,
  rule: PortfolioImportValidationRule
): PortfolioImportIssue[] {
  const issues: PortfolioImportIssue[] = [];
  const isEmpty =
    normalizedValue === null ||
    normalizedValue === undefined ||
    normalizedValue === "" ||
    (Array.isArray(normalizedValue) && normalizedValue.length === 0);

  // Required check
  if (rule.required && isEmpty) {
    issues.push({
      rowNumber,
      field,
      severity: "error",
      code: "MISSING_REQUIRED",
      message: `Field "${field}" is required but has no value.`,
    });
    return issues; // skip further checks when value is absent
  }

  // Skip type/range checks if value is empty and field is optional
  if (isEmpty) return issues;

  // Type check
  if (rule.type) {
    switch (rule.type) {
      case "string": {
        if (typeof normalizedValue !== "string") {
          issues.push({
            rowNumber,
            field,
            severity: "warning",
            code: "TYPE_MISMATCH_STRING",
            message: `Field "${field}" expected a string, got ${typeof normalizedValue}.`,
          });
        }
        break;
      }
      case "number": {
        if (typeof normalizedValue !== "number" || Number.isNaN(normalizedValue)) {
          issues.push({
            rowNumber,
            field,
            severity: "error",
            code: "TYPE_MISMATCH_NUMBER",
            message: `Field "${field}" expected a number but could not be parsed.`,
          });
        }
        break;
      }
      case "date": {
        // After normalizePortfolioImportValue("date"), valid dates are ISO strings
        if (
          typeof normalizedValue !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(normalizedValue)
        ) {
          issues.push({
            rowNumber,
            field,
            severity: "error",
            code: "TYPE_MISMATCH_DATE",
            message: `Field "${field}" expected a valid date (YYYY-MM-DD) but got: ${String(normalizedValue)}.`,
          });
        }
        break;
      }
      case "boolean": {
        if (typeof normalizedValue !== "boolean") {
          issues.push({
            rowNumber,
            field,
            severity: "warning",
            code: "TYPE_MISMATCH_BOOLEAN",
            message: `Field "${field}" expected a boolean (true/false/yes/no/1/0/نعم/لا).`,
          });
        }
        break;
      }
      case "array": {
        if (!Array.isArray(normalizedValue)) {
          issues.push({
            rowNumber,
            field,
            severity: "warning",
            code: "TYPE_MISMATCH_ARRAY",
            message: `Field "${field}" expected an array (comma-separated values).`,
          });
        }
        break;
      }
    }
  }

  // maxLength check (string only)
  if (
    rule.maxLength !== undefined &&
    typeof normalizedValue === "string" &&
    normalizedValue.length > rule.maxLength
  ) {
    issues.push({
      rowNumber,
      field,
      severity: "warning",
      code: "EXCEEDS_MAX_LENGTH",
      message: `Field "${field}" exceeds maximum length of ${rule.maxLength} characters (got ${normalizedValue.length}).`,
    });
  }

  // min/max checks (number only)
  if (typeof normalizedValue === "number" && !Number.isNaN(normalizedValue)) {
    if (rule.min !== undefined && normalizedValue < rule.min) {
      issues.push({
        rowNumber,
        field,
        severity: "error",
        code: "BELOW_MINIMUM",
        message: `Field "${field}" value ${normalizedValue} is below minimum ${rule.min}.`,
      });
    }
    if (rule.max !== undefined && normalizedValue > rule.max) {
      issues.push({
        rowNumber,
        field,
        severity: "error",
        code: "EXCEEDS_MAXIMUM",
        message: `Field "${field}" value ${normalizedValue} exceeds maximum ${rule.max}.`,
      });
    }
  }

  // allowedValues check (string only)
  if (
    rule.allowedValues &&
    rule.allowedValues.length > 0 &&
    typeof normalizedValue === "string"
  ) {
    if (!rule.allowedValues.includes(normalizedValue)) {
      issues.push({
        rowNumber,
        field,
        severity: "error",
        code: "INVALID_ALLOWED_VALUE",
        message: `Field "${field}" value "${normalizedValue}" is not in the allowed list: [${rule.allowedValues.join(", ")}].`,
      });
    }
  }

  return issues;
}

// ─────────────────────────────────────────────────────────────────
// B) validatePortfolioImportRow
// ─────────────────────────────────────────────────────────────────

/**
 * Validate a single raw row.
 *
 * Steps:
 *   1. Apply field mapping: sourceColumn → targetField + transform
 *   2. Run validation rules on normalized values
 *   3. Compute row status:
 *        "error"   — at least one error-severity issue
 *        "warning" — no errors, at least one warning-severity issue
 *        "valid"   — no issues
 *
 * Returns a fully typed PortfolioImportPreviewRow.
 * Never writes to Firestore.
 */
export function validatePortfolioImportRow(
  rowNumber: number,
  raw: Record<string, unknown>,
  mapping: PortfolioImportFieldMapping[],
  rules: PortfolioImportValidationRule[]
): PortfolioImportPreviewRow {
  const issues: PortfolioImportIssue[] = [];
  const normalized: Partial<Record<PortfolioImportFieldKey, unknown>> = {};

  // ── Step 1: Apply mapping and normalize values ────────────────
  for (const m of mapping) {
    const rawValue = raw[m.sourceColumn];
    normalized[m.targetField] = normalizePortfolioImportValue(rawValue, m.transform);
  }

  // ── Step 2: Validate against rules ───────────────────────────
  const ruleMap = new Map<PortfolioImportFieldKey, PortfolioImportValidationRule>(
    rules.map((r) => [r.field, r])
  );

  for (const m of mapping) {
    const rule = ruleMap.get(m.targetField);
    if (!rule) continue;

    const normalizedValue = normalized[m.targetField];
    const fieldIssues = validateField(rowNumber, m.targetField, normalizedValue, rule);
    issues.push(...fieldIssues);
  }

  // ── Step 3: Check required fields that have no mapping entry ──
  for (const rule of rules) {
    if (!rule.required) continue;
    const isMapped = mapping.some((m) => m.targetField === rule.field);
    if (!isMapped) {
      issues.push({
        rowNumber,
        field: rule.field,
        severity: "error",
        code: "UNMAPPED_REQUIRED_FIELD",
        message: `Required field "${rule.field}" has no column mapping.`,
      });
    }
  }

  // ── Step 4: Compute status ────────────────────────────────────
  let status: PortfolioImportRowStatus = "valid";
  if (issues.some((i) => i.severity === "error")) {
    status = "error";
  } else if (issues.some((i) => i.severity === "warning")) {
    status = "warning";
  }

  return {
    rowNumber,
    status,
    raw,
    normalized,
    issues,
  };
}

// ─────────────────────────────────────────────────────────────────
// C) validatePortfolioImportRows
// ─────────────────────────────────────────────────────────────────

/**
 * Validate an array of raw rows.
 *
 * Row numbers start at 1 (matching typical spreadsheet row numbering).
 * Row 0 is treated as the header — raw rows passed here must already
 * exclude the header row.
 *
 * Returns PortfolioImportPreviewRow[] — one entry per input row.
 * Never writes to Firestore. Never reads files.
 */
export function validatePortfolioImportRows(
  rawRows: Record<string, unknown>[],
  mapping: PortfolioImportFieldMapping[],
  rules: PortfolioImportValidationRule[]
): PortfolioImportPreviewRow[] {
  return rawRows.map((raw, index) =>
    validatePortfolioImportRow(
      index + 1, // 1-based row number
      raw,
      mapping,
      rules
    )
  );
}

// ─────────────────────────────────────────────────────────────────
// D) createPortfolioImportPreviewResult
// ─────────────────────────────────────────────────────────────────

export interface CreatePortfolioImportPreviewResultParams {
  sourceType: PortfolioImportSourceType;
  entityType: PortfolioImportEntityType;
  mode: PortfolioImportMode;
  mapping: PortfolioImportFieldMapping[];
  rawRows: Record<string, unknown>[];
  rules: PortfolioImportValidationRule[];
}

/**
 * Create a complete PortfolioImportPreviewResult from raw rows.
 *
 * Composes:
 *   - validatePortfolioImportRows       (this file)
 *   - summarizePortfolioImportPreview   (portfolioImportContractService)
 *
 * Returns a fully typed preview result.
 * Does NOT write to Firestore.
 * Does NOT parse CSV or Excel.
 * Does NOT read files.
 */
export function createPortfolioImportPreviewResult(
  params: CreatePortfolioImportPreviewResultParams
): PortfolioImportPreviewResult {
  const { sourceType, entityType, mode, mapping, rawRows, rules } = params;

  const rows = validatePortfolioImportRows(rawRows, mapping, rules);
  const summary = summarizePortfolioImportPreview(rows);

  return {
    sourceType,
    entityType,
    mode,
    mapping,
    rows,
    summary,
    createdAt: new Date().toISOString(),
  };
}

// Re-export for convenience — consumers can import everything from one file
export type { PortfolioImportPreviewResult };
