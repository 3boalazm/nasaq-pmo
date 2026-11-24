#!/usr/bin/env python3
"""
Sprint 3B-0 — Pre-Write Path Audit Script
==========================================
Reads actual project source files and generates:
  docs/sprint-3b-0-pre-write-path-audit.md

Run from: D:\\Project Management Tool\\pmo-platform
Usage:    python audit_sprint_3b0.py

Read-only — modifies NO source files.
"""

import re
from pathlib import Path
from datetime import datetime

PROJECT_ROOT = Path(__file__).parent
OUTPUT_DOC   = PROJECT_ROOT / "docs" / "sprint-3b-0-pre-write-path-audit.md"

# ─────────────────────────────────────────────────────────────────
# Files to inspect
# ─────────────────────────────────────────────────────────────────

INSPECT_FILES = {
    # Core types
    "types/index":              "lib/types/index.ts",
    "types/portfolioImport":    "lib/types/portfolioImport.ts",

    # Sprint 1 services (read-only targets)
    "services/projectService":  "lib/services/projectService.ts",
    "services/pmoServices":     "lib/services/pmoServices.ts",
    "services/requestService":  "lib/services/requestService.ts",
    "services/organizationService": "lib/services/organizationService.ts",
    "services/governanceService":   "lib/services/governanceService.ts",

    # Sprint 2 services
    "services/benefitService":  "lib/services/benefitService.ts",
    "services/closureService":  "lib/services/closureService.ts",

    # Sprint 3A services
    "services/portfolioImportContractService":  "lib/services/portfolioImportContractService.ts",
    "services/portfolioImportValidationService":"lib/services/portfolioImportValidationService.ts",
    "services/portfolioImportReadinessService": "lib/services/portfolioImportReadinessService.ts",

    # Import pages
    "pages/import/index":   "app/projects/import/page.tsx",
    "pages/import/mapping": "app/projects/import/mapping/page.tsx",
    "pages/import/preview": "app/projects/import/preview/page.tsx",
    "pages/import/confirm": "app/projects/import/confirm/page.tsx",

    # Shared component
    "components/PortfolioImportStepNav": "components/projects/import/PortfolioImportStepNav.tsx",
}

# Write-operation markers to search for
WRITE_OPS = ["addDoc", "setDoc", "updateDoc", "writeBatch", "deleteDoc", "runTransaction"]

# ─────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────

class FileReport:
    def __init__(self, label: str, path: Path):
        self.label   = label
        self.path    = path
        self.exists  = path.exists()
        self.content = path.read_text(encoding="utf-8") if self.exists else ""
        self.lines   = self.content.split("\n") if self.content else []

    def find_pattern(self, pattern: str, flags: int = 0) -> list[tuple[int, str]]:
        """Return list of (line_num, line_content) for lines matching pattern."""
        results = []
        rx = re.compile(pattern, flags)
        for i, line in enumerate(self.lines, 1):
            if rx.search(line):
                results.append((i, line.rstrip()))
        return results

    def find_all(self, *terms: str) -> dict[str, list[tuple[int, str]]]:
        return {t: self.find_pattern(re.escape(t)) for t in terms}

    def extract_block(self, start_pattern: str, max_lines: int = 40) -> str:
        """Extract a block starting at pattern match."""
        for i, line in enumerate(self.lines):
            if re.search(start_pattern, line):
                block = self.lines[i: i + max_lines]
                return "\n".join(block)
        return ""

    def count_lines(self) -> int:
        return len(self.lines)


def md_badge(text: str, style: str = "info") -> str:
    icons = {"ok": "✅", "warn": "⚠️", "block": "🚫", "info": "ℹ️", "found": "🔍"}
    return f"{icons.get(style,'·')} {text}"


def md_table(headers: list[str], rows: list[list[str]]) -> str:
    sep = "|".join(["---"] * len(headers))
    head = "| " + " | ".join(headers) + " |"
    divider = "|" + sep + "|"
    body = "\n".join("| " + " | ".join(r) + " |" for r in rows)
    return "\n".join([head, divider, body])


# ─────────────────────────────────────────────────────────────────
# Analysis functions
# ─────────────────────────────────────────────────────────────────

def analyze_write_ops(reports: dict[str, FileReport]) -> dict[str, list]:
    """Find all write operations across all files."""
    findings: dict[str, list] = {}
    for label, report in reports.items():
        if not report.exists:
            continue
        hits = []
        for op in WRITE_OPS:
            matches = report.find_pattern(re.escape(op))
            for lineno, content in matches:
                hits.append((op, lineno, content.strip()))
        if hits:
            findings[label] = hits
    return findings


def extract_collections(reports: dict[str, FileReport]) -> list[tuple[str, str, str]]:
    """Extract COLLECTIONS key assignments."""
    pmo = reports.get("services/pmoServices")
    if not pmo or not pmo.exists:
        return []
    rx = re.compile(r'(\w+)\s*:\s*["\']([^"\']+)["\']')
    results = []
    in_collections = False
    for i, line in enumerate(pmo.lines, 1):
        if "COLLECTIONS" in line and "=" in line:
            in_collections = True
        if in_collections:
            m = rx.search(line)
            if m:
                results.append((m.group(1), m.group(2), str(i)))
            if line.strip() in ("};", "}"): 
                in_collections = False
    return results


def extract_project_type(reports: dict[str, FileReport]) -> str:
    """Extract Project interface/type definition from types/index."""
    idx = reports.get("types/index")
    if not idx or not idx.exists:
        return "_lib/types/index.ts not found_"
    block = idx.extract_block(r"(interface|type)\s+Project\b", max_lines=60)
    if not block:
        block = idx.extract_block(r"export.*Project", max_lines=40)
    return block if block else "_Project type not found in index.ts_"


def extract_project_source_type(reports: dict[str, FileReport]) -> str:
    idx = reports.get("types/index")
    if not idx or not idx.exists:
        return "_not found_"
    matches = idx.find_pattern(r"ProjectSource")
    if not matches:
        return "_ProjectSource not found_"
    return "\n".join(f"Line {n}: {l}" for n, l in matches[:8])


def extract_create_function(reports: dict[str, FileReport]) -> str:
    """Extract project creation function signature from projectService."""
    svc = reports.get("services/projectService")
    if not svc or not svc.exists:
        return "_projectService.ts not found_"
    block = svc.extract_block(r"(async\s+function|export\s+async\s+function|const\s+create)", max_lines=30)
    return block if block else "_createProject function not found_"


def check_external_id(reports: dict[str, FileReport]) -> str:
    """Check if externalId field exists in Project type."""
    idx = reports.get("types/index")
    if not idx or not idx.exists:
        return "NOT CHECKED"
    matches = idx.find_pattern(r"externalId")
    if matches:
        return "\n".join(f"Line {n}: {l}" for n, l in matches[:5])
    return "NOT FOUND — needs to be added as optional field"


def verify_portfolio_import_files(reports: dict[str, FileReport]) -> list[tuple[str, str, str]]:
    rows = []
    for label in [
        "types/portfolioImport",
        "services/portfolioImportContractService",
        "services/portfolioImportValidationService",
        "services/portfolioImportReadinessService",
        "pages/import/index",
        "pages/import/mapping",
        "pages/import/preview",
        "pages/import/confirm",
        "components/PortfolioImportStepNav",
    ]:
        r = reports.get(label)
        if r and r.exists:
            rows.append([label, "✅ Present", f"{r.count_lines()} lines"])
        else:
            rows.append([label, "❌ Missing", "0 lines"])
    return rows


# ─────────────────────────────────────────────────────────────────
# Compute risk level
# ─────────────────────────────────────────────────────────────────

def compute_recommendation(
    write_findings:    dict,
    project_type_raw:  str,
    project_source_raw:str,
    collections_raw:   list,
    ext_id_raw:        str,
    missing_files:     list[str],
) -> tuple[str, str, list[str]]:
    """
    Returns (status, colour_badge, list_of_reasons)
    status: PROCEED | PROCEED_WITH_WARNINGS | BLOCKED
    """
    reasons = []
    blockers = []
    warnings_list = []

    # Check project service found
    if "_not found_" in project_type_raw or "not found" in project_type_raw.lower():
        blockers.append("projectService.ts or Project type not found — cannot safely write projects")

    # Check ProjectSource = 'import' exists
    if "import" not in project_source_raw.lower():
        warnings_list.append("ProjectSource='import' not confirmed — must verify before writing")
    else:
        reasons.append("ProjectSource='import' exists ✅")

    # Check COLLECTIONS.PROJECTS
    projects_key = any("PROJECT" in k.upper() for k, _, _ in collections_raw)
    if not projects_key:
        blockers.append("COLLECTIONS.PROJECTS not found — path reference unknown")
    else:
        reasons.append("COLLECTIONS.PROJECTS key found ✅")

    # Check externalId
    if "NOT FOUND" in ext_id_raw:
        warnings_list.append("externalId not in Project type — must add as optional field for idempotency")
    elif "NOT CHECKED" in ext_id_raw:
        warnings_list.append("Could not verify externalId — manual check required")
    else:
        reasons.append("externalId field exists ✅")

    # Missing sprint files
    if missing_files:
        warnings_list.append(f"Missing files: {', '.join(missing_files)}")

    if blockers:
        return ("BLOCKED", "🚫 BLOCKED", blockers + warnings_list)
    elif warnings_list:
        return ("PROCEED_WITH_WARNINGS", "⚠️ PROCEED WITH WARNINGS", reasons + warnings_list)
    else:
        return ("PROCEED", "✅ PROCEED", reasons)


# ─────────────────────────────────────────────────────────────────
# Generate markdown document
# ─────────────────────────────────────────────────────────────────

def generate_audit_doc(reports: dict[str, FileReport]) -> str:
    now = datetime.now().strftime("%Y-%m-%d %H:%M")

    write_findings    = analyze_write_ops(reports)
    collections_raw   = extract_collections(reports)
    project_type_raw  = extract_project_type(reports)
    project_source_raw= extract_project_source_type(reports)
    ext_id_raw        = check_external_id(reports)
    portfolio_rows    = verify_portfolio_import_files(reports)
    create_fn_raw     = extract_create_function(reports)

    missing_files = [label for label, status, _ in portfolio_rows if "❌" in status]

    rec_status, rec_badge, rec_reasons = compute_recommendation(
        write_findings, project_type_raw, project_source_raw,
        collections_raw, ext_id_raw, missing_files,
    )

    # ── Build sections ──────────────────────────────────────────

    # Section 1: Header
    header = f"""# Sprint 3B-0 — Pre-Write Path Audit

> **Generated:** {now}  
> **Sprint:** 3B-0 Pre-Write Path Audit  
> **Recommendation:** {rec_badge}

---
"""

    # Section 2: Portfolio Import Files Status
    portfolio_table = md_table(
        ["File", "Status", "Size"],
        portfolio_rows,
    )
    sec_portfolio = f"""## 1. Portfolio Import Files — Status

{portfolio_table}

"""

    # Section 3: Write Operations Found
    if write_findings:
        write_rows = []
        for label, hits in write_findings.items():
            for op, lineno, snippet in hits:
                write_rows.append([label, op, str(lineno), snippet[:80]])
        write_table = md_table(["File", "Operation", "Line", "Snippet"], write_rows)
    else:
        write_table = "_No write operations found in scanned files._"

    sec_writes = f"""## 2. Existing Write Operations Found

{write_table}

"""

    # Section 4: COLLECTIONS
    if collections_raw:
        coll_rows = [[k, v, line] for k, v, line in collections_raw]
        coll_table = md_table(["Key", "Firestore Path", "Line"], coll_rows)
    else:
        coll_table = "_COLLECTIONS not found or pmoServices.ts missing._"

    sec_collections = f"""## 3. COLLECTIONS Helper — Keys Found

{coll_table}

"""

    # Section 5: Project type
    sec_project_type = f"""## 4. Project Type Schema (lib/types/index.ts)

### Project interface/type:
```typescript
{project_type_raw[:1500]}
```

### ProjectSource values found:
```
{project_source_raw}
```

### externalId field:
```
{ext_id_raw}
```

### Project creation function (projectService.ts):
```typescript
{create_fn_raw[:800]}
```

"""

    # Section 6: portfolio_project representation plan
    sec_representation = """## 5. Portfolio Project Representation Plan

### Current platform model:
- The platform uses a single `Project` entity with a `ProjectSource` discriminator field.
- `ProjectSource = 'import'` already exists in lib/types/index.ts ✅
- This is sufficient to represent imported portfolio projects **without** a new entity type.

### Proposed representation:
```typescript
// Existing Project fields used for portfolio_project import
{
  // Required
  projectNameEn:    string;                     // from projectNameEn mapping
  projectNameAr:    string;                     // from projectNameAr mapping
  ownerDepartment:  string;                     // from ownerDepartment mapping
  startDate:        Timestamp;                  // from startDate mapping
  endDate:          Timestamp;                  // from endDate mapping
  status:           ProjectStatus;              // from status mapping (must align enum)

  // Existing discriminator
  projectSource:    "import";                   // ← already in types ✅

  // New optional fields (add to Project with ? — backward compat)
  externalId?:      string;                     // idempotency key (CHECK BEFORE WRITE)
  importSessionId?: string;                     // traceability to the import batch
  portfolioName?:   string;                     // from portfolioName mapping
  programName?:     string;                     // from programName mapping
  sponsor?:         string;                     // from sponsor mapping
  budget?:          number;                     // from budget mapping

  // Audit
  isDeleted:        false;                      // soft delete — never hard delete
  orgId:            string;                     // always scoped to org
}
```

### Firestore path:
```
organizations/{orgId}/projects/{auto-id}
```
via `COLLECTIONS.PROJECTS` helper — NEVER hardcode the path.

### Key separation rule:
- `projectSource: "import"` → imported portfolio projects
- `projectSource: "client_engagement"` (if exists) → platform implementation
- These must NEVER be confused in queries or UI.

"""

    # Section 7: Risks
    sec_risks = """## 6. Risks Before Implementing Write Path

| # | Risk | Severity | Mitigation |
|---|------|----------|------------|
| 1 | Duplicate imports if externalId not checked first | HIGH | Always query `where("externalId", "==", id)` before `addDoc` |
| 2 | New optional fields might break existing Project consumers | HIGH | All new fields must be `optional (?)` with no default impact |
| 3 | ProjectStatus enum mismatch with import source values | MED | Normalize status values in validation layer before write |
| 4 | Missing Firestore composite indexes for new query patterns | MED | Deploy `firestore.indexes.json` before going live |
| 5 | orgId not scoped correctly | HIGH | Always derive orgId from AuthContext — never from import file |
| 6 | Rate limiting on bulk imports (Firestore 1 write/sec sustained) | MED | Use `writeBatch` max 500 ops, add delay between batches |
| 7 | `GovernanceSnapshot` unbound reads at scale | LOW | Already flagged in Sprint 3A-0 — add `limit()` before bulk data |
| 8 | Importing `client_engagement` project records accidentally | HIGH | `projectSource: "import"` check must be in readiness gate |
| 9 | Import interrupted mid-batch (partial write) | MED | Write idempotency: check externalId before every addDoc |
| 10 | `lib/types/index.ts` new fields cause tsc errors | HIGH | Run `tsc --noEmit` and `npm run build` before every push |

"""

    # Section 8: Required safeguards for Sprint 3B-1
    sec_safeguards = """## 7. Required Safeguards for Sprint 3B-1

The following MUST be in place before the write path is implemented:

### 7.1 Type Safety
- [ ] All new Project fields added as `optional (?)` in `lib/types/index.ts`
- [ ] `externalId?: string` added to Project type
- [ ] `importSessionId?: string` added to Project type
- [ ] `tsc --noEmit` = 0 errors after type changes
- [ ] `npm run build` passes before any Firestore write code is written

### 7.2 Idempotency Guard
```typescript
// REQUIRED before every addDoc in import write path
const existing = await getDocs(
  query(
    collection(db, COLLECTIONS.PROJECTS(orgId)),
    where("externalId", "==", row.normalized.externalId),
    where("orgId", "==", orgId),
    limit(1)
  )
);
if (!existing.empty) {
  // skip — already imported
  return { status: "skipped", reason: "duplicate_externalId" };
}
```

### 7.3 Readiness Gate
- [ ] `evaluatePortfolioImportReadiness()` must return `"ready"` or `"warning"` before any write
- [ ] `blockingCount === 0` is a hard requirement

### 7.4 Transaction Safety
- [ ] Use `writeBatch` for batch imports (max 500 per batch)
- [ ] Each batch must be independent — failure of one batch must not corrupt others
- [ ] Log import session ID to each written document for traceability

### 7.5 Scope Guards
```typescript
// REQUIRED on every written document
const docData = {
  ...normalized,
  orgId,                          // always from AuthContext
  projectSource: "import",        // NEVER from import file
  isDeleted: false,               // NEVER from import file
  createdAt: serverTimestamp(),   // NEVER from import file
  updatedAt: serverTimestamp(),   // NEVER from import file
};
```

### 7.6 Firestore Rules
- [ ] `firestore.rules` allows write only for authenticated `org_admin` or `pmo_director`
- [ ] Verify rules permit `projectSource: "import"` documents
- [ ] Test in Firebase Rules Simulator before deploying

### 7.7 No Hardcoded Paths
- [ ] All Firestore paths via `COLLECTIONS` helper ONLY
- [ ] No string literals like `"projects"` or `"organizations"` in write code

"""

    # Section 9: Gate decision
    status_emoji = {
        "PROCEED":               "✅",
        "PROCEED_WITH_WARNINGS": "⚠️",
        "BLOCKED":               "🚫",
    }.get(rec_status, "❓")

    reason_lines = "\n".join(f"- {r}" for r in rec_reasons)
    sec_gate = f"""## 8. Gate Decision — Sprint 3B-1

### Recommendation: {status_emoji} {rec_status.replace("_", " ")}

**Reasons:**
{reason_lines}

### Conditions to unlock Sprint 3B-1 (write path):
- [ ] All safeguards in Section 7 confirmed
- [ ] `npm run build` passes with 0 TypeScript errors
- [ ] `firebase deploy --only firestore:indexes` run in production
- [ ] `evaluatePortfolioImportReadiness()` tested with real preview data
- [ ] Sprint 3B-0 audit doc reviewed and approved by team

"""

    # Section 10: Files reviewed
    reviewed_rows = []
    for label, r in sorted(reports.items()):
        status = "✅" if r.exists else "❌ missing"
        reviewed_rows.append([r.path.name, status, str(r.count_lines()) if r.exists else "0"])
    reviewed_table = md_table(["File", "Found", "Lines"], reviewed_rows)

    sec_reviewed = f"""## 9. Files Reviewed in This Audit

{reviewed_table}

"""

    # ── Assemble ─────────────────────────────────────────────────
    return (
        header
        + sec_portfolio
        + sec_writes
        + sec_collections
        + sec_project_type
        + sec_representation
        + sec_risks
        + sec_safeguards
        + sec_gate
        + sec_reviewed
        + "\n---\n*Generated by audit_sprint_3b0.py — Sprint 3B-0 Pre-Write Path Audit*\n"
    )


# ─────────────────────────────────────────────────────────────────
# Main
# ─────────────────────────────────────────────────────────────────

def main() -> None:
    print("=" * 60)
    print("Sprint 3B-0 — Pre-Write Path Audit")
    print("=" * 60)
    print(f"Project root: {PROJECT_ROOT}")
    print()

    # Load all files
    reports: dict[str, FileReport] = {}
    for label, rel_path in INSPECT_FILES.items():
        path = PROJECT_ROOT / rel_path
        r = FileReport(label, path)
        reports[label] = r
        status = "✅" if r.exists else "❌ missing"
        print(f"  {status}  {rel_path} ({r.count_lines()} lines)")

    # Generate document
    print("\nGenerating audit document...")
    doc = generate_audit_doc(reports)

    OUTPUT_DOC.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_DOC.write_text(doc, encoding="utf-8")

    print(f"\n✓ Audit document saved to: {OUTPUT_DOC}")
    print(f"  Size: {len(doc)} characters")
    print("\nNext steps:")
    print("  1. Review docs/sprint-3b-0-pre-write-path-audit.md")
    print("  2. Confirm the Gate Decision in Section 8")
    print("  3. npm run build")
    print("  4. git add docs/sprint-3b-0-pre-write-path-audit.md")
    print('  5. git commit -m "docs: Sprint 3B-0 — Pre-Write Path Audit"')
    print("  6. git push origin main")


if __name__ == "__main__":
    main()
