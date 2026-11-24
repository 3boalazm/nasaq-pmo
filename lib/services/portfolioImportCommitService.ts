/**
 * lib/services/portfolioImportCommitService.ts
 *
 * Sprint 3B-2 â€” Controlled Portfolio Import Write Path
 *
 * â•”â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•—
 * â•‘  STATUS: WRITE PATH ENABLED (guarded)                         â•‘
 * â•‘  dryRun defaults to TRUE â€” must set dryRun: false explicitly  â•‘
 * â•‘  UI commit button remains DISABLED â€” no button calls this     â•‘
 * â•‘  Max 50 rows per commit (safety limit)                        â•‘
 * â•‘  Imported records are portfolio_project ONLY                  â•‘
 * â•‘  Idempotency enforced via externalId + orgId check            â•‘
 * â•šâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
 *
 * Guard layers (executed in order):
 *   [1] Entity type gate      â€” preview.entityType must be "portfolio_project"
 *   [2] Readiness gate        â€” evaluatePortfolioImportReadiness must pass
 *   [3] Warning gate          â€” warnings require allowWarnings: true
 *   [4] Dry-run gate          â€” dryRun !== false returns dry_run (default)
 *   [5] Row limit gate        â€” max MAX_ROWS_PER_COMMIT valid rows
 *   [6] Per-row write         â€” idempotency check + addDoc
 *
 * Classification rule:
 *   Every written document gets: projectSource = "import"
 *   This is the existing discriminator in lib/types/index.ts.
 *   It is ALWAYS hardcoded here â€” never taken from the import file.
 *
 * âš ï¸  VERIFY BEFORE DEPLOYING:
 *   - COLLECTIONS.PROJECTS key name (check pmoServices.ts)
 *   - db export from lib/firebase/config.ts
 *   - Project required fields from lib/types/index.ts
 *   - externalId? added to Project type in lib/types/index.ts
 *   - Firestore rules permit org_admin write to projects collection
 *
 * @see docs/sprint-3b-2-controlled-import-write-path.md
 * @see lib/services/portfolioImportReadinessService.ts
 * @see lib/types/portfolioImport.ts
 */

import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
} from "firebase/firestore";

import { db } from "../firebase/config";
import { evaluatePortfolioImportReadiness } from "./portfolioImportReadinessService";

import type {
  PortfolioImportCommitOptions,
  PortfolioImportCommitRecordResult,
  PortfolioImportCommitRecordStatus,
  PortfolioImportCommitResult,
  PortfolioImportFieldKey,
  PortfolioImportPreviewResult,
  PortfolioImportReadinessStatus,
} from "../types/portfolioImport";

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Safety constants
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Maximum rows written per commit call.
 * Prevents accidental oversized imports from a single call.
 * Can be overridden downward via options.maxRows; never upward.
 */
const MAX_ROWS_PER_COMMIT = 50;

/**
 * Firestore collection path helper.
 *
 * âš ï¸ VERIFY: Confirm the COLLECTIONS key name from pmoServices.ts.
 *   Common patterns:
 *     COLLECTIONS.PROJECTS(orgId)        â† most likely
 *     COLLECTIONS.projects(orgId)
 *   Update this function to match your actual COLLECTIONS export.
 *
 * Fallback: direct path string used here for safety until verified.
 */
function projectsPath(orgId: string): string {
  // TODO Sprint 3B-3: Replace with COLLECTIONS.PROJECTS(orgId)
  // after verifying COLLECTIONS key from pmoServices.ts audit output.
  // For now, use the documented Firestore data path directly.
  return `organizations/${orgId}/projects`;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Field mapping â€” PortfolioImportFieldKey â†’ Project document fields
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Extract safe, typed project fields from a normalized import row.
 *
 * Only maps fields that are safe to write.
 * Classification, audit, and system fields are NOT taken from here.
 *
 * Required fields (row is skipped if missing):
 *   - projectNameEn OR projectName
 *
 * âš ï¸ VERIFY: Align these field names with lib/types/index.ts Project interface.
 */
function extractProjectFields(
  normalized: Partial<Record<PortfolioImportFieldKey, unknown>>
): {
  fields: Record<string, unknown>;
  valid:  boolean;
  reason: string;
} {
  const get = (key: PortfolioImportFieldKey): unknown => normalized[key];
  const str = (key: PortfolioImportFieldKey): string | undefined => {
    const v = get(key);
    if (v === null || v === undefined || v === "") return undefined;
    return String(v).trim() || undefined;
  };

  // â”€â”€ Required: at least one name field â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const nameEn  = str("projectNameEn") ?? str("projectName");
  const nameAr  = str("projectNameAr");

  if (!nameEn) {
    return {
      fields: {},
      valid:  false,
      reason: "Missing required field: projectNameEn (or projectName)",
    };
  }

  // â”€â”€ Build document fields â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const fields: Record<string, unknown> = {
    // Name fields â€” stored in LocalizedText pattern {ar, en}
    name: {
      en: nameEn,
      ar: nameAr ?? nameEn,  // fallback to EN if AR not provided
    },

    // Raw string fields (backward-compatible with existing Project type)
    projectName:   nameEn,
    projectNameEn: nameEn,
    ...(nameAr     ? { projectNameAr: nameAr }                 : {}),

    // Optional project fields
    ...(str("description")        ? { description:        str("description")        } : {}),
    ...(str("ownerDepartment")    ? { ownerDepartment:    str("ownerDepartment")    } : {}),
    ...(str("sponsor")            ? { sponsor:            str("sponsor")            } : {}),
    ...(str("projectManager")     ? { projectManager:     str("projectManager")     } : {}),
    ...(str("strategicObjective") ? { strategicObjective: str("strategicObjective") } : {}),
    ...(str("programName")        ? { programName:        str("programName")        } : {}),
    ...(str("portfolioName")      ? { portfolioName:      str("portfolioName")      } : {}),
    ...(str("priority")           ? { priority:           str("priority")           } : {}),
    ...(str("status")             ? { status:             str("status")             } : {}),
    ...(str("notes")              ? { notes:              str("notes")              } : {}),

    // Date fields â€” already normalized to ISO string by validation service
    ...(str("startDate") ? { startDate: str("startDate") } : {}),
    ...(str("endDate")   ? { endDate:   str("endDate")   } : {}),

    // Numeric fields
    ...(typeof get("budget") === "number" && !isNaN(get("budget") as number)
      ? { budget: get("budget") }
      : {}),

    // Idempotency key â€” stored for deduplication queries
    ...(str("externalId") ? { externalId: str("externalId") } : {}),
  };

  return { fields, valid: true, reason: "" };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Internal helpers
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function blockedResult(
  reason:  string,
  isDryRun: boolean,
  readinessStatus: PortfolioImportReadinessStatus
): PortfolioImportCommitResult {
  return {
    status:          "blocked_by_gate",
    dryRun:          isDryRun,
    writtenCount:    0,
    skippedCount:    0,
    errorCount:      0,
    records:         [],
    blockedReason:   reason,
    readinessStatus,
  };
}

function recordResult(
  rowNumber:   number,
  status:      PortfolioImportCommitRecordStatus,
  projectId?:  string,
  reason?:    string,
  externalId?: string
): PortfolioImportCommitRecordResult {
  return { rowNumber, status, projectId, reason, externalId };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// commitPortfolioImportPreview â€” main entry point
//
// NOT connected to any UI.
// NOT exported as default â€” intentional; harder to accidentally import.
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function commitPortfolioImportPreview(
  preview: PortfolioImportPreviewResult,
  options: PortfolioImportCommitOptions
): Promise<PortfolioImportCommitResult> {

  const isDryRun = options.dryRun !== false;

  // â”€â”€ GUARD [1]: Entity type â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Only portfolio_project imports are allowed through this service.
  if (preview.entityType !== "portfolio_project") {
    return blockedResult(
      `Entity type '${preview.entityType}' is not allowed. ` +
      "Only portfolio_project imports may use this commit service. " +
      "client_engagement records must never be created from the import path.",
      isDryRun,
      "blocked"
    );
  }

  // â”€â”€ GUARD [2]: Readiness gate â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const readiness = evaluatePortfolioImportReadiness(preview);

  if (readiness.status === "blocked") {
    return blockedResult(
      `Readiness gate blocked (${readiness.blockingCount} issue(s)). ` +
      "Resolve all blocking checks before committing.",
      isDryRun,
      readiness.status
    );
  }

  // â”€â”€ GUARD [3]: Warning gate â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (readiness.status === "warning" && !options.allowWarnings) {
    return blockedResult(
      `Readiness gate has ${readiness.warningCount} warning(s). ` +
      "Set allowWarnings: true to proceed despite warnings. " +
      "Review all warnings in the Preview step first.",
      isDryRun,
      readiness.status
    );
  }

  // â”€â”€ GUARD [4]: Dry-run default â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // dryRun defaults to TRUE. Must be explicitly false to write.
  if (isDryRun) {
    const eligibleRows = preview.rows.filter((r) => r.status === "valid");
    const dryRunRecords: PortfolioImportCommitRecordResult[] = eligibleRows.map((row) =>
      recordResult(
        row.rowNumber,
        "skipped",
        undefined,
        "Dry run â€” no data written. Set dryRun: false to commit.",
        row.normalized["externalId"] !== undefined ? String(row.normalized["externalId"]) : undefined
      )
    );

    return {
      status:          "dry_run",
      dryRun:          true,
      writtenCount:    0,
      skippedCount:    dryRunRecords.length,
      errorCount:      preview.summary.errorRows,
      records:         dryRunRecords,
      readinessStatus: readiness.status,
      blockedReason: [
        `Dry run complete. ${eligibleRows.length} valid row(s) eligible.`,
        `Error rows (skipped): ${preview.summary.errorRows}`,
        `Warning rows (skipped): ${preview.summary.warningRows}`,
        "Set dryRun: false to commit.",
      ].join("\n"),
    };
  }

  // â”€â”€ GUARD [5]: Row limit â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const validRows  = preview.rows.filter((r) => r.status === "valid");
  const maxRows    = Math.min(options.maxRows ?? MAX_ROWS_PER_COMMIT, MAX_ROWS_PER_COMMIT);

  if (validRows.length === 0) {
    return blockedResult(
      "No valid rows to commit. All rows have errors or warnings.",
      false,
      readiness.status
    );
  }

  const rowsToProcess = validRows.slice(0, maxRows);
  const limitWarning  = validRows.length > maxRows
    ? ` Only first ${maxRows} of ${validRows.length} valid rows will be written this batch.`
    : "";

  // â”€â”€ WRITE PATH â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const records: PortfolioImportCommitRecordResult[] = [];
  let   writtenCount = 0;
  let   skippedCount = 0;
  let   errorCount   = 0;

  // Skip rows beyond the limit
  for (const skippedRow of validRows.slice(maxRows)) {
    records.push(recordResult(
      skippedRow.rowNumber,
      "skipped",
      undefined,
      `Row limit reached (max ${maxRows} per commit). Re-run to import remaining rows.`
    ));
    skippedCount++;
  }

  const orgId = options.orgId;

  for (const row of rowsToProcess) {
    const extIdRaw  = row.normalized["externalId"];
    const extId     = extIdRaw !== null && extIdRaw !== undefined
                      ? String(extIdRaw).trim()
                      : undefined;

    try {
      // â”€â”€ Row-level guard: extract project fields â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
      const { fields, valid: fieldsValid, reason: fieldReason } =
        extractProjectFields(row.normalized);

      if (!fieldsValid) {
        records.push(recordResult(row.rowNumber, "blocked", undefined, fieldReason, extId));
        errorCount++;
        continue;
      }

      // â”€â”€ Idempotency check â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
      // ALWAYS check before writing to prevent duplicate imports.
      if (extId) {
        const existingSnap = await getDocs(
          query(
            collection(db, 'organizations', orgId, 'projects'),
            where("externalId", "==", extId),
            where("orgId",       "==", orgId),
            limit(1)
          )
        );
        if (!existingSnap.empty) {
          records.push(recordResult(
            row.rowNumber,
            "skipped",
            existingSnap.docs[0].id,
            `Duplicate externalId '${extId}' â€” already imported. Skipped.`,
            extId
          ));
          skippedCount++;
          continue;
        }
      }

      // â”€â”€ Write â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
      // Classification fields are ALWAYS hardcoded â€” never from import file.
      const docRef = await addDoc(collection(db, 'organizations', orgId, 'projects'), {
        // Import data fields
        ...fields,

        // â”€â”€ System fields â€” ALWAYS hardcoded â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        orgId,                              // from AuthContext â€” never from file
        projectSource:  "import",           // classification discriminator
        isDeleted:      false,              // soft delete â€” never from file

        // â”€â”€ Import traceability â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        importedBy:     options.importedBy ?? null,
        importSessionId: preview.createdAt ?? null,

        // â”€â”€ Timestamps â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      records.push(recordResult(
        row.rowNumber,
        "created",
        docRef.id,
        `Project created successfully.${limitWarning}`,
        extId
      ));
      writtenCount++;

    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      records.push(recordResult(
        row.rowNumber,
        "error",
        undefined,
        `Write failed: ${msg}`,
        extId
      ));
      errorCount++;
    }
  }

  // â”€â”€ Aggregate status â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const finalStatus =
    writtenCount === 0 && errorCount > 0  ? "partial"
    : writtenCount > 0  && errorCount > 0  ? "partial"
    : writtenCount > 0                     ? "success"
    : "partial";

  return {
    status:          finalStatus,
    dryRun:          false,
    writtenCount,
    skippedCount,
    errorCount,
    records,
    readinessStatus: readiness.status,
    blockedReason:   limitWarning || undefined,
  };
}
 
// Backward-compatible alias for confirm import page.
// Sprint 3B-3 expects commitPortfolioImport, while the service currently exposes commitPortfolioImportPreview.
export const commitPortfolioImport = commitPortfolioImportPreview;
