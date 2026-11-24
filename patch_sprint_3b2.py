#!/usr/bin/env python3
"""
Sprint 3B-2 — Controlled Portfolio Import Write Path Patch
===========================================================

Actions:
  1. Append PortfolioImportCommitRecordStatus to lib/types/portfolioImport.ts
  2. Inject maxRows?: number into PortfolioImportCommitOptions
  3. Refine PortfolioImportCommitRecordResult status union
  4. Replace lib/services/portfolioImportCommitService.ts with Sprint 3B-2 version

Run from: D:\\Project Management Tool\\pmo-platform
Usage:    python patch_sprint_3b2.py

Idempotent. Creates .bak backup before modifying each file.
"""

import re
import shutil
from pathlib import Path
import sys

PROJECT_ROOT   = Path(__file__).parent
TYPES_FILE     = PROJECT_ROOT / "lib" / "types" / "portfolioImport.ts"
COMMIT_SERVICE = PROJECT_ROOT / "lib" / "services" / "portfolioImportCommitService.ts"
NEW_SERVICE    = Path(__file__).parent / "_sprint3b2_commitService.ts"


# ─────────────────────────────────────────────────────────────────
# Sprint 3B-2 new/refined types to append
# ─────────────────────────────────────────────────────────────────

SPRINT_3B2_TYPES = '''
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
'''

MAXROWS_INJECTION = "  maxRows?:       number;"


def backup(path: Path) -> None:
    ext = "".join(path.suffixes) or path.suffix
    bak = path.with_name(path.name + ".bak")
    shutil.copy2(path, bak)
    print(f"    backup → {bak.name}")


def fix_jsx_brace(content: str) -> str:
    return content.replace("*/}}", "*/}")


# ─────────────────────────────────────────────────────────────────
# Step 1: Update lib/types/portfolioImport.ts
# ─────────────────────────────────────────────────────────────────

def patch_types(content: str) -> tuple[str, list[str]]:
    changes: list[str] = []

    # 1a. Append PortfolioImportCommitRecordStatus if missing
    if "PortfolioImportCommitRecordStatus" not in content:
        if not content.endswith("\n"):
            content += "\n"
        content += SPRINT_3B2_TYPES
        changes.append("Appended PortfolioImportCommitRecordStatus type")

    # 1b. Inject maxRows? into PortfolioImportCommitOptions if missing
    if "maxRows" not in content:
        # Find allowWarnings line inside PortfolioImportCommitOptions
        allow_rx = re.compile(r'(  allowWarnings\?:.*\n)', re.MULTILINE)
        m = allow_rx.search(content)
        if m:
            content = content[:m.end()] + MAXROWS_INJECTION + "\n" + content[m.end():]
            changes.append("Injected maxRows?: number into PortfolioImportCommitOptions")
        else:
            changes.append("⚠ Could not inject maxRows — add manually after allowWarnings in PortfolioImportCommitOptions")

    # 1c. Refine PortfolioImportCommitRecordResult.status to use the new union type
    # Replace inline status union with reference to PortfolioImportCommitRecordStatus
    old_status_union = re.compile(
        r'status:\s*\n\s*\|.*"written".*\n\s*\|.*"skipped_duplicate".*\n\s*\|.*"skipped_error".*\n\s*\|.*"dry_run".*;',
        re.MULTILINE,
    )
    if old_status_union.search(content):
        content = old_status_union.sub("status: PortfolioImportCommitRecordStatus;", content)
        changes.append("Replaced inline status union with PortfolioImportCommitRecordStatus")
    elif "PortfolioImportCommitRecordStatus" in content and \
         "status: PortfolioImportCommitRecordStatus" not in content:
        # Try simple replacement of the old union (single-line variant)
        simple_rx = re.compile(
            r'status:\s*"written"\s*\|[^;]+;',
            re.MULTILINE,
        )
        if simple_rx.search(content):
            content = simple_rx.sub("status: PortfolioImportCommitRecordStatus;", content)
            changes.append("Replaced inline status union (simple form) with PortfolioImportCommitRecordStatus")

    # 1d. Add projectId?: string to PortfolioImportCommitRecordResult if missing
    if "projectId?" not in content:
        firestoreid_rx = re.compile(r'(  firestoreId\?:.*\n)', re.MULTILINE)
        m = firestoreid_rx.search(content)
        if m:
            content = content[:m.start()] + "  projectId?:  string;\n" + content[m.start():]
            changes.append("Added projectId?: string to PortfolioImportCommitRecordResult")

    return content, changes


# ─────────────────────────────────────────────────────────────────
# Step 2: Replace commit service
# ─────────────────────────────────────────────────────────────────

def replace_commit_service(new_content: str) -> list[str]:
    changes: list[str] = []

    if not COMMIT_SERVICE.exists():
        print(f"    ✗ Commit service not found at: {COMMIT_SERVICE}")
        print("      Ensure Sprint 3B-1 tar.gz was extracted first.")
        return ["ERROR: portfolioImportCommitService.ts not found"]

    existing = COMMIT_SERVICE.read_text(encoding="utf-8")

    # Check if already Sprint 3B-2
    if "Sprint 3B-2" in existing and "controlled write path" in existing.lower():
        print("    ✓ Commit service already at Sprint 3B-2 — skipping replacement")
        return ["Already patched"]

    backup(COMMIT_SERVICE)
    new_content = fix_jsx_brace(new_content)
    COMMIT_SERVICE.write_text(new_content, encoding="utf-8")
    changes.append("Replaced portfolioImportCommitService.ts with Sprint 3B-2 version")
    return changes


# ─────────────────────────────────────────────────────────────────
# Main
# ─────────────────────────────────────────────────────────────────

def main() -> None:
    print("=" * 60)
    print("Sprint 3B-2 — Controlled Portfolio Import Write Path Patch")
    print("=" * 60)

    # ── Step 1: Types ─────────────────────────────────────────────
    print("\n  [1/2] Patching: lib/types/portfolioImport.ts")

    if not TYPES_FILE.exists():
        print(f"    ✗ Not found: {TYPES_FILE}")
        sys.exit(1)

    content = TYPES_FILE.read_text(encoding="utf-8")
    content = fix_jsx_brace(content)

    content, changes = patch_types(content)
    if changes:
        backup(TYPES_FILE)
        TYPES_FILE.write_text(content, encoding="utf-8")
        for c in changes:
            print(f"    ✓ {c}")
    else:
        print("    ✓ No changes needed")

    # ── Step 2: Commit service ────────────────────────────────────
    print("\n  [2/2] Replacing: lib/services/portfolioImportCommitService.ts")

    if not NEW_SERVICE.exists():
        print(f"    ✗ New service file not found: {NEW_SERVICE}")
        print("      Ensure _sprint3b2_commitService.ts is next to this script.")
        sys.exit(1)

    new_content = NEW_SERVICE.read_text(encoding="utf-8")
    svc_changes = replace_commit_service(new_content)
    for c in svc_changes:
        print(f"    ✓ {c}")

    print(f"\n{'=' * 60}")
    print("✓ Sprint 3B-2 patch complete.")
    print("\nNext steps:")
    print("  1. Review lib/services/portfolioImportCommitService.ts")
    print("  2. VERIFY: COLLECTIONS key in pmoServices.ts (projectsPath function)")
    print("  3. VERIFY: externalId? added to Project type in lib/types/index.ts")
    print("  4. VERIFY: Firestore rules allow org_admin write to projects")
    print("  5. npm run build")
    print("  6. git add .")
    print('  7. git commit -m "feat: Sprint 3B-2 — Controlled Portfolio Import Write Path"')
    print("  8. git push origin main")


if __name__ == "__main__":
    main()
