#!/usr/bin/env python3
"""
Sprint 3A-8 — Portfolio Import Readiness Gate Patch
=====================================================
Step 1: Append 3 readiness types to lib/types/portfolioImport.ts
Step 2: Patch app/projects/import/confirm/page.tsx to:
          - Add imports for readiness service + types
          - Add MOCK_PREVIEW_RESULT_3A8 module-level constant
          - Compute readinessResult inside the component
          - Insert ReadinessGate JSX block before the checklist section

Run from: D:\\Project Management Tool\\pmo-platform
Usage:    python patch_sprint_3a8.py

Idempotent: safe to run multiple times.
Creates .bak backup before modifying each file.
"""

import re
import shutil
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).parent
TYPES_FILE   = PROJECT_ROOT / "lib" / "types" / "portfolioImport.ts"
CONFIRM_PAGE = PROJECT_ROOT / "app" / "projects" / "import" / "confirm" / "page.tsx"

# ─────────────────────────────────────────────────────────────────
# Types to append to portfolioImport.ts
# ─────────────────────────────────────────────────────────────────

READINESS_TYPES = '''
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
'''

# ─────────────────────────────────────────────────────────────────
# Confirm page: new imports to add
# ─────────────────────────────────────────────────────────────────

READINESS_IMPORTS = (
    'import { evaluatePortfolioImportReadiness } from '
    '"@/lib/services/portfolioImportReadinessService";\n'
    'import type { PortfolioImportPreviewResult } from '
    '"@/lib/types/portfolioImport";'
)

# ─────────────────────────────────────────────────────────────────
# Confirm page: mock preview result constant (module-level)
# ─────────────────────────────────────────────────────────────────

MOCK_RESULT_CONSTANT = '''
// ─────────────────────────────────────────────────────────────────
// Sprint 3A-8 — Mock preview result for readiness evaluation
// ─────────────────────────────────────────────────────────────────
const MOCK_PREVIEW_RESULT_3A8: PortfolioImportPreviewResult = {
  sourceType: "csv",
  entityType: "portfolio_project",
  mode:       "commit_later",
  mapping: [
    { sourceColumn: "Project ID",  targetField: "externalId",     required: true,  transform: "trim"   },
    { sourceColumn: "Name EN",     targetField: "projectNameEn",  required: true,  transform: "trim"   },
    { sourceColumn: "Name AR",     targetField: "projectNameAr",  required: true,  transform: "trim"   },
    { sourceColumn: "Department",  targetField: "ownerDepartment",required: true,  transform: "trim"   },
    { sourceColumn: "Start Date",  targetField: "startDate",      required: true,  transform: "date"   },
    { sourceColumn: "End Date",    targetField: "endDate",        required: true,  transform: "date"   },
    { sourceColumn: "Budget",      targetField: "budget",         required: false, transform: "number" },
    { sourceColumn: "Status",      targetField: "status",         required: true,  transform: "trim"   },
    { sourceColumn: "Priority",    targetField: "priority",       required: false, transform: "trim"   },
  ],
  rows:    [],
  summary: {
    totalRows:   5,
    validRows:   3,
    warningRows: 1,
    errorRows:   1,
    issuesCount: 4,
  },
  createdAt: "2024-05-15T10:30:00.000Z",
};
'''

# ─────────────────────────────────────────────────────────────────
# Confirm page: readiness gate JSX block (inserted before checklist)
# ─────────────────────────────────────────────────────────────────

READINESS_JSX = r'''
        {/* Readiness Gate — Sprint 3A-8 */}
        <div style={{ background: "#ffffff", border: "1px solid #e5e7eb", borderLeft: `4px solid ${readinessResult.status === "ready" ? "#15803d" : readinessResult.status === "warning" ? "#c9983a" : "#be123c"}`, borderRadius: 12, padding: "20px 24px", marginBottom: 24 }}>

          {/* Gate header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#1e1b4b", marginBottom: 2 }}>
                Import Readiness Gate
              </div>
              <div style={{ fontSize: 12, color: "#6b7280" }}>
                Structural checks that must pass before committing.
              </div>
            </div>
            <div style={{
              padding: "6px 16px",
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.05em",
              background: readinessResult.status === "ready"   ? "#f0fdf4"
                        : readinessResult.status === "warning" ? "#fffbeb"
                        : "#fff1f2",
              color:      readinessResult.status === "ready"   ? "#15803d"
                        : readinessResult.status === "warning" ? "#92400e"
                        : "#be123c",
              border:     `1px solid ${readinessResult.status === "ready" ? "#86efac" : readinessResult.status === "warning" ? "#fcd34d" : "#fda4af"}`,
            }}>
              {readinessResult.status === "ready"   ? "✓ READY"
             : readinessResult.status === "warning" ? "⚠ WARNING"
             : "✗ BLOCKED"}
            </div>
          </div>

          {/* Checks list */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {readinessResult.checks.map((rc) => (
              <div
                key={rc.id}
                style={{
                  display: "flex", alignItems: "flex-start", gap: 12,
                  padding: "10px 14px", borderRadius: 8,
                  background: rc.status === "ready"   ? "#f0fdf4"
                            : rc.status === "warning" ? "#fffbeb"
                            : "#fff1f2",
                  border: `1px solid ${rc.status === "ready" ? "#86efac" : rc.status === "warning" ? "#fcd34d" : "#fda4af"}`,
                }}
              >
                <span style={{ fontSize: 18, flexShrink: 0, lineHeight: 1.2,
                  color: rc.status === "ready" ? "#15803d" : rc.status === "warning" ? "#92400e" : "#be123c",
                }}>
                  {rc.status === "ready" ? "✓" : rc.status === "warning" ? "⚠" : "✗"}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#1e1b4b", marginBottom: 2 }}>
                    {rc.label}
                  </div>
                  {rc.message && (
                    <div style={{ fontSize: 12, color: "#6b7280" }}>{rc.message}</div>
                  )}
                </div>
                <span style={{
                  flexShrink: 0, fontSize: 10, fontWeight: 800, letterSpacing: "0.04em",
                  padding: "2px 8px", borderRadius: 20,
                  background: rc.status === "ready" ? "#dcfce7" : rc.status === "warning" ? "#fef9c3" : "#fee2e2",
                  color:      rc.status === "ready" ? "#15803d" : rc.status === "warning" ? "#92400e" : "#be123c",
                }}>
                  {rc.status.toUpperCase()}
                </span>
              </div>
            ))}
          </div>

          {/* Gate footer note */}
          <div style={{ marginTop: 14, padding: "10px 14px", background: "#f8f7ff", border: "1px solid #c4b5fd", borderRadius: 8, fontSize: 12, color: "#3c3489" }}>
            <strong>Note:</strong> Commit is disabled in this sprint regardless of gate status.
            {readinessResult.blockingCount > 0 && (
              <span style={{ marginLeft: 6 }}>
                {readinessResult.blockingCount} blocking issue(s) must be resolved before committing.
              </span>
            )}
          </div>
        </div>

'''

# ─────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────

def backup(path: Path) -> None:
    bak = path.with_suffix(".tsx.bak") if path.suffix == ".tsx" else path.with_suffix(".ts.bak")
    shutil.copy2(path, bak)
    print(f"    backup → {bak.name}")


def fix_jsx_comment_braces(content: str) -> str:
    return content.replace("*/}}", "*/}")


# ─────────────────────────────────────────────────────────────────
# Step 1: Append readiness types to portfolioImport.ts
# ─────────────────────────────────────────────────────────────────

def patch_types_file() -> bool:
    print(f"\n  [1/2] Patching: lib/types/portfolioImport.ts")

    if not TYPES_FILE.exists():
        print(f"    ✗ File not found: {TYPES_FILE}")
        return False

    content = TYPES_FILE.read_text(encoding="utf-8")

    if "PortfolioImportReadinessStatus" in content:
        print("    ✓ Readiness types already present — skipping")
        return True

    backup(TYPES_FILE)
    content = fix_jsx_comment_braces(content)

    # Append to end of file
    if not content.endswith("\n"):
        content += "\n"
    content += READINESS_TYPES

    TYPES_FILE.write_text(content, encoding="utf-8")
    print("    ✓ Appended PortfolioImportReadinessStatus, PortfolioImportReadinessCheck, PortfolioImportReadinessResult")
    return True


# ─────────────────────────────────────────────────────────────────
# Step 2: Patch confirm/page.tsx
# ─────────────────────────────────────────────────────────────────

def add_imports_to_confirm(content: str) -> str:
    """Insert readiness imports after the last existing import line."""
    if "evaluatePortfolioImportReadiness" in content:
        return content  # already present

    lines = content.split("\n")
    last_import_idx = -1
    for i, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith("import "):
            last_import_idx = i

    if last_import_idx >= 0:
        lines.insert(last_import_idx + 1, READINESS_IMPORTS)
    else:
        # After "use client" directive
        for i, line in enumerate(lines):
            if '"use client"' in line or "'use client'" in line:
                lines.insert(i + 1, "\n" + READINESS_IMPORTS)
                break

    print("    ✓ Added readiness imports")
    return "\n".join(lines)


def add_mock_constant(content: str) -> str:
    """Insert MOCK_PREVIEW_RESULT_3A8 before the default export function."""
    if "MOCK_PREVIEW_RESULT_3A8" in content:
        return content

    # Find "export default function"
    marker = "export default function"
    idx = content.find(marker)
    if idx == -1:
        print("    ⚠ Could not find 'export default function' — mock constant not inserted")
        return content

    content = content[:idx] + MOCK_RESULT_CONSTANT + "\n" + content[idx:]
    print("    ✓ Inserted MOCK_PREVIEW_RESULT_3A8 constant")
    return content


def add_readiness_call_in_component(content: str) -> str:
    """
    Insert:
        const readinessResult = evaluatePortfolioImportReadiness(MOCK_PREVIEW_RESULT_3A8);
    after the line containing `const allChecked`.
    Falls back to inserting after `const checkedCount` if allChecked not found.
    """
    if "readinessResult" in content:
        return content

    INSERT_LINE = (
        "  const readinessResult = "
        "evaluatePortfolioImportReadiness(MOCK_PREVIEW_RESULT_3A8);"
    )

    for anchor in ("const allChecked", "const checkedCount"):
        idx = content.find(anchor)
        if idx == -1:
            continue
        # Find end of this line
        eol = content.find("\n", idx)
        if eol == -1:
            continue
        content = content[:eol + 1] + INSERT_LINE + "\n" + content[eol + 1:]
        print(f"    ✓ Inserted readinessResult evaluation after '{anchor}' line")
        return content

    print("    ⚠ Could not find anchor for readiness call — insert manually:")
    print(f"      {INSERT_LINE}")
    return content


def insert_readiness_jsx(content: str) -> str:
    """
    Insert READINESS_JSX block before the Safety Checklist section.
    Tries multiple anchor strings, ordered by specificity.
    """
    if "Readiness Gate" in content:
        print("    ✓ Readiness gate JSX already present — skipping")
        return content

    # Ordered anchors — try each until one matches
    anchors = [
        "{/* Safety checklist */}",
        '"Safety Checklist"',
        ">Safety Checklist<",
        "Safety Checklist",
        "ChecklistProgress",
        "CHECKLIST_ITEMS.length",
    ]

    for anchor in anchors:
        idx = content.find(anchor)
        if idx == -1:
            continue

        # Find the start of the containing line
        line_start = content.rfind("\n", 0, idx)
        if line_start == -1:
            line_start = 0
        else:
            line_start += 1  # skip the \n itself

        # Walk backward over blank lines to find a clean insertion point
        # (insert after the previous section's closing tag)
        insert_at = line_start
        preceding = content[:insert_at].rstrip()
        # Prefer inserting after a </div> close
        last_div_close = preceding.rfind("</div>")
        if last_div_close != -1:
            insert_at = last_div_close + len("</div>") + 1
            # Include any whitespace/newline after </div>
            while insert_at < len(content) and content[insert_at] in (" ", "\t"):
                insert_at += 1
            if insert_at < len(content) and content[insert_at] == "\n":
                insert_at += 1

        content = content[:insert_at] + "\n" + READINESS_JSX + content[insert_at:]
        print(f"    ✓ Inserted readiness gate JSX (anchor: '{anchor}')")
        return content

    print("    ⚠ Could not find checklist section anchor — insert READINESS_JSX manually")
    print("      before the 'Safety Checklist' section in confirm/page.tsx")
    return content


def patch_confirm_page() -> bool:
    print(f"\n  [2/2] Patching: app/projects/import/confirm/page.tsx")

    if not CONFIRM_PAGE.exists():
        print(f"    ✗ File not found: {CONFIRM_PAGE}")
        print("      Ensure Sprint 3A-6 was extracted first.")
        return False

    content = CONFIRM_PAGE.read_text(encoding="utf-8")

    # Check idempotency
    if "Readiness Gate" in content and "readinessResult" in content:
        print("    ✓ Already patched — skipping")
        return True

    backup(CONFIRM_PAGE)
    content = fix_jsx_comment_braces(content)
    content = add_imports_to_confirm(content)
    content = add_mock_constant(content)
    content = add_readiness_call_in_component(content)
    content = insert_readiness_jsx(content)

    CONFIRM_PAGE.write_text(content, encoding="utf-8")
    print("    ✓ Confirm page patched")
    return True


# ─────────────────────────────────────────────────────────────────
# Main
# ─────────────────────────────────────────────────────────────────

def main() -> None:
    print("=" * 60)
    print("Sprint 3A-8 — Portfolio Import Readiness Gate Patch")
    print("=" * 60)

    ok1 = patch_types_file()
    ok2 = patch_confirm_page()

    print(f"\n{'=' * 60}")
    if ok1 and ok2:
        print("✓ Both files patched successfully.")
        print("\nNext:")
        print("  npm run build")
        print("  Verify app/projects/import/confirm shows the Readiness Gate section.")
    else:
        print("⚠ Some files were not found or not patched.")
        print("  Check the output above and apply missing changes manually.")
        sys.exit(1)


if __name__ == "__main__":
    main()
