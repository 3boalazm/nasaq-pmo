#!/usr/bin/env python3
"""
Sprint 3B-1 — Append commit types to lib/types/portfolioImport.ts

Adds:
  - PortfolioImportCommitStatus
  - PortfolioImportCommitOptions
  - PortfolioImportCommitRecordResult
  - PortfolioImportCommitResult

Run from: D:\\Project Management Tool\\pmo-platform
Usage:    python patch_sprint_3b1.py

Idempotent. Creates .ts.bak before modifying.
Does NOT touch any other file.
"""

import shutil
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).parent
TYPES_FILE   = PROJECT_ROOT / "lib" / "types" / "portfolioImport.ts"

COMMIT_TYPES = '''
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
}

/** Result for a single row in a commit attempt. */
export interface PortfolioImportCommitRecordResult {
  rowNumber:   number;
  /** Value of the externalId field from the normalized row */
  externalId?: string;
  /** Outcome for this row */
  status:
    | "written"            // successfully written to Firestore
    | "skipped_duplicate"  // externalId already exists in org — skipped
    | "skipped_error"      // row had validation errors — skipped
    | "dry_run";           // dry-run mode — not written
  /** Firestore document ID if written */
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
'''


def main() -> None:
    print("=" * 60)
    print("Sprint 3B-1 — Append commit types to portfolioImport.ts")
    print("=" * 60)

    if not TYPES_FILE.exists():
        print(f"\n✗ File not found: {TYPES_FILE}")
        sys.exit(1)

    content = TYPES_FILE.read_text(encoding="utf-8")

    if "PortfolioImportCommitStatus" in content:
        print("\n✓ Commit types already present — nothing to do.")
        sys.exit(0)

    # Backup
    bak = TYPES_FILE.with_suffix(".ts.bak")
    shutil.copy2(TYPES_FILE, bak)
    print(f"\n  backup → {bak.name}")

    # Fix JSX brace safety (sprint rule)
    content = content.replace("*/}}", "*/}")

    # Append
    if not content.endswith("\n"):
        content += "\n"
    content += COMMIT_TYPES

    TYPES_FILE.write_text(content, encoding="utf-8")
    print("  ✓ Appended PortfolioImportCommitStatus")
    print("  ✓ Appended PortfolioImportCommitOptions")
    print("  ✓ Appended PortfolioImportCommitRecordResult")
    print("  ✓ Appended PortfolioImportCommitResult")
    print("\nNext: npm run build")


if __name__ == "__main__":
    main()
