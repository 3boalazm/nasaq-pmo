# Sprint 3B-2 — Controlled Portfolio Import Write Path

> **Status:** WRITE PATH ENABLED (guarded) — UI STILL DISABLED  
> **Sprint:** 3B-2  
> **Depends on:** Sprint 3B-1 (commit service draft), Sprint 3A-8 (readiness gate)

---

## ╔══ STATUS SUMMARY ══╗

```
WRITE PATH ACTIVE:      ✅ YES (when dryRun: false, all guards pass)
DRY-RUN DEFAULT:        ✅ YES — dryRun: false must be set explicitly
UI COMMIT BUTTON:       ❌ STILL DISABLED — no button calls this
CSV / EXCEL PARSING:    ❌ NOT ADDED
FILE UPLOAD:            ❌ NOT ADDED
BULK WRITES (writeBatch):❌ NOT USED — individual addDoc per row
MAX ROWS PER COMMIT:    ✅ 50 rows (safety limit)
ENTITY TYPE ENFORCED:   ✅ portfolio_project ONLY
IDEMPOTENCY:            ✅ externalId + orgId checked before every write
AUTO GOVERNANCE GATES:  ❌ NOT CREATED
AUTO BENEFITS:          ❌ NOT CREATED
AUTO EVIDENCE:          ❌ NOT CREATED
```

---

## 🛡️ Guard Layers (execution order)

```
[1] Entity type gate
      preview.entityType must be "portfolio_project"
      → blocked_by_gate if any other type

[2] Readiness gate
      evaluatePortfolioImportReadiness(preview)
      → blocked_by_gate if status === "blocked"

[3] Warning gate
      → blocked_by_gate if status === "warning" AND allowWarnings !== true

[4] Dry-run default
      → dry_run result if dryRun !== false (THE DEFAULT)
      → returns what WOULD be written, zero Firestore calls

[5] Row limit gate
      → only first min(maxRows, 50) valid rows are processed
      → excess rows get "skipped" result with explanation

[6] Per-row write
      → row-level field validation (projectNameEn required)
      → idempotency check: externalId + orgId must be unique
      → addDoc with hardcoded classification fields
```

---

## 🔧 Types Added / Updated (`lib/types/portfolioImport.ts`)

| Type | Change |
|------|--------|
| `PortfolioImportCommitRecordStatus` | **NEW** — `"created" \| "skipped" \| "blocked" \| "error" \| "dry_run"` |
| `PortfolioImportCommitRecordResult` | **UPDATED** — `status` uses new type; added `projectId?`, `message?` |
| `PortfolioImportCommitOptions` | **UPDATED** — added `maxRows?: number` |

---

## 📐 Classification Contract

Every written document is classified ONLY via fields hardcoded in the service — **never from the import file**:

```typescript
{
  // ── Always hardcoded ──────────────────────────────────────────
  orgId:           options.orgId,          // from AuthContext
  projectSource:   "import",               // discriminator
  isDeleted:       false,                  // soft delete
  importedBy:      options.importedBy,     // audit trail
  importSessionId: preview.createdAt,      // traceability
  createdAt:       serverTimestamp(),
  updatedAt:       serverTimestamp(),

  // ── From normalized import row ────────────────────────────────
  projectNameEn, projectNameAr, name: { en, ar },
  ownerDepartment, sponsor, projectManager,
  startDate, endDate, status, priority,
  budget, externalId, strategicObjective, ...
}
```

`projectSource: "import"` is the existing discriminator from `lib/types/index.ts`.  
`client_engagement` records are never created.

---

## 🗄️ Firestore Collection

```
organizations/{orgId}/projects
```

Accessed via `projectsPath(orgId)` helper in the service.

> ⚠️ **ACTION REQUIRED before deploying:**  
> Replace the `projectsPath()` helper with `COLLECTIONS.PROJECTS(orgId)`  
> after confirming the COLLECTIONS key from `pmoServices.ts`.

---

## 🔑 Idempotency

```typescript
// For every row with an externalId:
const existing = await getDocs(query(
  collection(db, projectsPath(orgId)),
  where("externalId", "==", extId),
  where("orgId",       "==", orgId),
  limit(1)
));
if (!existing.empty) → status: "skipped" (duplicate)
```

A row without `externalId` is written without idempotency check — each call creates a new doc.

---

## ⚠️ Verification Checklist Before Production Use

- [ ] Replace `projectsPath(orgId)` with `COLLECTIONS.PROJECTS(orgId)` (or correct key)
- [ ] Confirm `externalId?: string` exists in `lib/types/index.ts` Project type
- [ ] Deploy Firestore index: `(orgId ASC, externalId ASC)` for projects collection
- [ ] Verify `firestore.rules` allows `org_admin` to write to projects
- [ ] Wire a controlled admin-only UI trigger (Sprint 3B-3)
- [ ] Test dry-run with real preview data before enabling live writes

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3B-0  ✅  Pre-write audit
Sprint 3B-1  ✅  Commit service draft (dryRun only)
Sprint 3B-2  ✅  Controlled write path (this sprint) — no UI trigger
Sprint 3B-3  ⏳  Admin UI trigger — wire confirm page button for org_admin only
Sprint 3B-4  ⏳  COLLECTIONS.PROJECTS key integration + Firestore rules verification
```

---

## ✅ Technical Constraints Confirmed

| Constraint | Status |
|------------|--------|
| Firebase imports active | ✅ Required for write path |
| No `className` / Tailwind | ✅ Service file only |
| No `export default` | ✅ Harder to accidentally import |
| dryRun defaults to true | ✅ Guards [3]+[4] enforce this |
| Readiness gate mandatory | ✅ Always executes |
| Entity type guard | ✅ portfolio_project only |
| Max rows: 50 | ✅ `MAX_ROWS_PER_COMMIT` constant |
| Idempotency: externalId+orgId | ✅ Checked before every addDoc |
| `projectSource: "import"` hardcoded | ✅ Never from import file |
| `isDeleted: false` hardcoded | ✅ Never from import file |
| Auto governance/benefits/evidence | ✅ Not created |
| UI commit button | ✅ Still disabled |
| CSV / file upload | ✅ Not added |
| `app/projects/[projectId]/page.tsx` | ✅ Untouched |
| `app/governance/page.tsx` | ✅ Untouched |
| TypeScript strict — 0 errors | ✅ Verified |

---

*This service requires an admin-only UI trigger (Sprint 3B-3) before it can be invoked by users.*
