# Sprint 3B-1 — Portfolio Import Commit Service Draft

> **Status:** DRAFT — NOT CONNECTED TO UI — DRY RUN DEFAULT  
> **Sprint:** 3B-1  
> **Depends on:** Sprint 3A-8 (readiness gate), Sprint 3B-0 (audit)

---

## ╔══ CRITICAL STATUS ══╗

```
SERVICE EXISTS:        lib/services/portfolioImportCommitService.ts
CONNECTED TO UI:       ❌ NO — zero UI buttons call this function
ACTUAL FIRESTORE WRITE:❌ BLOCKED — returns blocked_missing_mapping
DRY RUN DEFAULT:       ✅ YES — dryRun: false must be set explicitly
READINESS GATE:        ✅ MANDATORY — always called first
CSV PARSING:           ❌ NOT ADDED
FILE UPLOAD:           ❌ NOT ADDED
BULK WRITES:           ❌ NOT ADDED
```

---

## 🛡️ Guard Layers (in execution order)

Every call to `commitPortfolioImportPreview()` passes through 4 guards:

```
[1] Readiness Gate
      evaluatePortfolioImportReadiness(preview)
      → If status === "blocked": return blocked_by_gate (hard stop)

[2] Warning Acknowledgment
      → If status === "warning" AND allowWarnings !== true: return blocked_by_gate

[3] Dry-Run Default
      → If dryRun !== false (the DEFAULT): return dry_run result — ZERO writes

[4] Write-Path Gate (Sprint 3B-1 guard)
      → Always returns blocked_missing_mapping
      → Will be removed in Sprint 3B-2 when write path is confirmed safe
```

---

## 📐 Types Added (appended to `lib/types/portfolioImport.ts`)

| Type | Kind | Description |
|------|------|-------------|
| `PortfolioImportCommitStatus` | `type` | dry_run / blocked_by_gate / blocked_missing_mapping / success / partial |
| `PortfolioImportCommitOptions` | `interface` | orgId (required), dryRun?, importedBy?, allowWarnings? |
| `PortfolioImportCommitRecordResult` | `interface` | Per-row outcome: written / skipped_duplicate / skipped_error / dry_run |
| `PortfolioImportCommitResult` | `interface` | Aggregated result with counts, records, blockedReason, readinessStatus |

### Key: `dryRun` option design

```typescript
interface PortfolioImportCommitOptions {
  orgId:          string;   // REQUIRED — from AuthContext, NEVER from import file
  dryRun?:        boolean;  // DEFAULT: true — must be false to write
  importedBy?:    string;   // user ID for audit trail
  allowWarnings?: boolean;  // must be true to proceed past warnings
}
```

`dryRun` is `undefined` (which evaluates to `!== false`) by default.  
This means: **you must explicitly pass `dryRun: false` to attempt a write.**  
Forgetting the option = dry run. This is intentional.

---

## 🛠️ Service: `lib/services/portfolioImportCommitService.ts`

### Function

```typescript
export async function commitPortfolioImportPreview(
  preview: PortfolioImportPreviewResult,
  options: PortfolioImportCommitOptions
): Promise<PortfolioImportCommitResult>
```

### No Firebase Imports

This sprint contains **zero Firebase imports**. The service is a pure TypeScript module.  
Firebase imports (`addDoc`, `setDoc`, `collection`, `serverTimestamp`) are documented in  
a commented `FUTURE Sprint 3B-2` placeholder block inside the function.

### No UI Connection

The function is not imported by any page or component.  
It has no `export default` (which would make it easier to accidentally wire to a route).  
The function signature includes a warning:
> "This function is NOT connected to any UI button. It must NEVER be called from onClick or form submit handlers."

---

## 🔄 Outcome Scenarios

| Scenario | Guard Hit | Status Returned |
|----------|-----------|-----------------|
| Readiness has blocking issues | [1] | `blocked_by_gate` |
| Readiness has warnings, allowWarnings=false | [2] | `blocked_by_gate` |
| dryRun not set (default) | [3] | `dry_run` — no writes |
| dryRun: true explicitly | [3] | `dry_run` — no writes |
| dryRun: false, readiness=ready | [4] | `blocked_missing_mapping` |
| dryRun: false, readiness=warning, allowWarnings=true | [4] | `blocked_missing_mapping` |

**Every scenario in Sprint 3B-1 results in zero Firestore writes.**

---

## 📋 What Must Happen in Sprint 3B-2

Guard [4] will be replaced with actual write logic when ALL of:

- [ ] `externalId?: string` added to `lib/types/index.ts` Project interface
- [ ] `importSessionId?: string` added to `lib/types/index.ts` Project interface
- [ ] `COLLECTIONS.PROJECTS` path confirmed from `pmoServices.ts`
- [ ] Firestore composite index `(orgId, externalId)` deployed in production
- [ ] `firestore.rules` verified to allow `portfolio_project` writes for `org_admin`
- [ ] `tsc --noEmit` = 0 errors after all type additions
- [ ] Sprint 3B-0 audit document Section 8 Gate Decision = PROCEED or PROCEED WITH WARNINGS
- [ ] Sprint 3B-2 implementation reviewed before merge

### Sprint 3B-2 write pattern (documented here for reference):

```typescript
// [A] Idempotency check — MANDATORY before every write
const existing = await getDocs(query(
  collection(db, COLLECTIONS.PROJECTS(orgId)),
  where("externalId", "==", externalId),
  where("orgId", "==", orgId),
  limit(1)
));
if (!existing.empty) return { status: "skipped_duplicate", ... };

// [B] Write — portfolio_project classification ALWAYS hardcoded
const docRef = await addDoc(collection(db, COLLECTIONS.PROJECTS(orgId)), {
  ...normalizedFields,
  orgId,                          // from AuthContext — NEVER from file
  projectSource:  "import",       // ALWAYS hardcoded
  isDeleted:      false,          // ALWAYS hardcoded
  createdAt:      serverTimestamp(),
  updatedAt:      serverTimestamp(),
});
```

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3A-0 … 3A-8  ✅  Import UI shells + readiness gate
Sprint 3B-0  ✅  Pre-write path audit
Sprint 3B-1  ✅  Commit service DRAFT (this sprint) — no writes, no UI
Sprint 3B-2  ⏳  Actual write path — after all Sprint 3B-1 requirements confirmed
Sprint 3B-3  ⏳  End-to-end integration + user confirmation wiring
```

---

## ✅ Technical Constraints Confirmed

| Constraint | Status |
|------------|--------|
| No Firebase imports | ✅ Zero active imports |
| No UI button connected | ✅ Not imported by any page |
| dryRun defaults to true | ✅ Guard [3] enforced |
| Readiness gate mandatory | ✅ Always called first |
| Actual Firestore write | ✅ BLOCKED by Guard [4] |
| No CSV parsing | ✅ None |
| No file upload | ✅ None |
| No bulk writes | ✅ None |
| `app/projects/[projectId]/page.tsx` untouched | ✅ |
| `app/governance/page.tsx` untouched | ✅ |
| TypeScript strict — 0 errors | ✅ Verified |
| onClick/form trigger | ✅ Not present (only in warning comment) |

---

*This draft service will be activated in Sprint 3B-2 after all safeguards are confirmed.*
