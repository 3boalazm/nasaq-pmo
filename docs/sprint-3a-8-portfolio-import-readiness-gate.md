# Sprint 3A-8 — Portfolio Import Readiness Gate

> **Status:** PURE LOGIC + UI INTEGRATION — No writes, no parsing  
> **Sprint:** 3A-8  
> **Depends on:** Sprint 3A-1 (types), Sprint 3A-2 (validation), Sprint 3A-6 (confirm page)

---

## ⚠️ What This Sprint Is — And Is Not

| ✅ This sprint DOES | ❌ This sprint does NOT |
|---------------------|------------------------|
| Add 3 readiness types to portfolioImport.ts | Write any data to Firestore |
| Create pure readiness evaluation service | Parse CSV or Excel files |
| Display readiness checks in confirm page | Enable the Commit button |
| Show per-check status (ready/warning/blocked) | Modify high-risk page files |
| Show overall gate status banner | Change existing type exports |

---

## 🔷 Types Added (appended to `lib/types/portfolioImport.ts`)

| Type | Kind | Description |
|------|------|-------------|
| `PortfolioImportReadinessStatus` | `type` | `"ready" \| "blocked" \| "warning"` |
| `PortfolioImportReadinessCheck` | `interface` | Single structural check with id, label, status, message |
| `PortfolioImportReadinessResult` | `interface` | Aggregated result: status, checks[], blockingCount, warningCount |

---

## 🛠️ Service Added

### `lib/services/portfolioImportReadinessService.ts`

**Function:** `evaluatePortfolioImportReadiness(preview: PortfolioImportPreviewResult): PortfolioImportReadinessResult`

**5 Checks Performed:**

| Check ID | Label | Blocked When | Warning When |
|----------|-------|-------------|--------------|
| `rows_present` | Rows present in import session | `totalRows === 0` | — |
| `no_errors` | No blocking validation errors | `errorRows > 0` | `warningRows > 0` (no errors) |
| `entity_type` | Entity type is portfolio_project | `entityType !== "portfolio_project"` | — |
| `import_mode` | Import mode is recognized | mode not in valid list | — |
| `mapping_present` | Field mapping is configured | `mapping.length === 0` | — |

**Overall Status Logic:**
```
any blocked  →  "blocked"
any warning  →  "warning"  (no blocked)
all ready    →  "ready"
```

**Pure function — no Firebase, no I/O, no side effects.**

---

## 🖥️ Confirm Page Integration

### What the patch adds to `app/projects/import/confirm/page.tsx`

**1. New imports:**
```typescript
import { evaluatePortfolioImportReadiness } from "@/lib/services/portfolioImportReadinessService";
import type { PortfolioImportPreviewResult } from "@/lib/types/portfolioImport";
```

**2. Module-level mock constant** (`MOCK_PREVIEW_RESULT_3A8`):
Uses the same values as `MOCK_SUMMARY` — 5 rows, 3 valid, 1 warning, 1 error.  
Mode is `"commit_later"` (valid mode for readiness evaluation).

**3. Computed in component body:**
```typescript
const readinessResult = evaluatePortfolioImportReadiness(MOCK_PREVIEW_RESULT_3A8);
```

**4. Readiness Gate JSX section** (before Safety Checklist):
- **Gate header**: title + overall status badge (READY / WARNING / BLOCKED)
- **Checks list**: one row per check, color-coded by status
- **Gate note**: "Commit is disabled in this sprint regardless of gate status"

### Expected Gate Result with Mock Data:

| Check | Status | Reason |
|-------|--------|--------|
| rows_present | ✅ ready | 5 rows |
| no_errors | ❌ blocked | 1 error row |
| entity_type | ✅ ready | portfolio_project |
| import_mode | ✅ ready | commit_later |
| mapping_present | ✅ ready | 9 fields |

**Overall: 🚫 BLOCKED** (demonstrates the gate in a realistic state)

---

## 🔧 Patch Script

```powershell
cd "D:\Project Management Tool\pmo-platform"
python patch_sprint_3a8.py
```

The script is **idempotent** — safe to run multiple times. Creates `.bak` backups before modifying each file.

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3A-0 … 3A-7  ✅  All shells + navigation complete
Sprint 3A-8  ✅  Readiness gate logic + UI integration (this sprint)
Sprint 3A-9  ⏳  CSV/Excel parsing → Record<string,unknown>[]
Sprint 3A-10 ⏳  End-to-end wiring (file → map → validate → preview → gate → confirm)
Sprint 3A-11 ⏳  Write path — idempotent Firestore commit (portfolio_project only)
```

### Sprint 3A-9 can start when:
- [ ] `npm run build` passes after Sprint 3A-8
- [ ] Readiness Gate displays correctly in `/projects/import/confirm`
- [ ] All 5 checks show expected status with mock data

---

## ✅ Technical Constraints Confirmed

| Constraint | Status |
|------------|--------|
| No Firebase imports | ✅ Zero |
| No `className` or Tailwind | ✅ Inline CSS only |
| No Firestore write calls | ✅ None — commit still disabled |
| No CSV/Excel parsing | ✅ None |
| JSX comments end with `*/}` | ✅ Verified + patched |
| `app/projects/[projectId]/page.tsx` untouched | ✅ |
| `app/governance/page.tsx` untouched | ✅ |
| `lib/types/index.ts` exports preserved | ✅ Append-only |
| TypeScript strict — 0 errors | ✅ Verified |

---

*Archive this file after Sprint 3A-11 (write path) is stable in production.*
