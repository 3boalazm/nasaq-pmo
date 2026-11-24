# Sprint 3A-1 — Portfolio Import Architecture Contract

> **Status:** CONTRACT ONLY — No write path, no CSV parsing, no bulk writes  
> **Sprint:** 3A-1  
> **Depends on:** Sprint 3A-0 (Firestore indexes + safety guard)

---

## ⚠️ What This Sprint Is — And Is Not

| ✅ This sprint DOES | ❌ This sprint does NOT |
|---------------------|------------------------|
| Define type contracts for future import | Write any data to Firestore |
| Define field mapping descriptors | Parse CSV or Excel files |
| Define validation rule structures | Perform bulk writes |
| Define preview row/summary structures | Modify high-risk page files |
| Add pure helper functions | Change existing COLLECTIONS keys |
| Add documentation | Delete any existing type exports |

---

## 🏛️ Entity Type Separation — Critical Rule

| Entity | Type | Notes |
|--------|------|-------|
| CITC-IAU platform implementation | `client_engagement` | Remains unchanged — this is the PMO tool itself |
| University/department operational projects | `portfolio_project` | Future import via Sprint 3A-4+ |
| Strategic ICT initiatives | `portfolio_project` | Future import via Sprint 3A-4+ |
| Projects converted from requests | existing `ProjectSource = 'import'` | Already in types ✓ |

**Rule:** The platform implementation engagement and imported portfolio projects are **separate entity types**. Do not merge them in the data model. Do not hardcode any university or department names.

---

## 📐 Type Contracts Added (`lib/types/portfolioImport.ts`)

| Type | Kind | Purpose |
|------|------|---------|
| `PortfolioImportSourceType` | `type` | csv / excel / manual |
| `PortfolioImportEntityType` | `type` | portfolio_project |
| `PortfolioImportMode` | `type` | preview_only / validate_only / commit_later |
| `PortfolioImportRowStatus` | `type` | valid / warning / error |
| `PortfolioImportSeverity` | `type` | info / warning / error |
| `PortfolioImportFieldKey` | `type` | 19 canonical field keys |
| `PortfolioImportFieldMapping` | `interface` | sourceColumn → targetField mapping |
| `PortfolioImportIssue` | `interface` | Single validation issue |
| `PortfolioImportPreviewRow` | `interface` | Parsed + validated row |
| `PortfolioImportPreviewSummary` | `interface` | Aggregate row counts |
| `PortfolioImportPreviewResult` | `interface` | Full session preview |
| `PortfolioImportValidationRule` | `interface` | Field-level validation rule |
| `PortfolioImportContract` | `interface` | Complete import session descriptor |

---

## 🔄 Future Import Flow (Sprint 3A-2 onward)

```
Step 1 — Upload / Source Selection
  User selects file (CSV/Excel) or chooses manual entry.
  sourceType is set.

Step 2 — Field Mapping
  User maps source columns to PortfolioImportFieldKey values.
  PortfolioImportFieldMapping[] is built.

Step 3 — Validation  ← Sprint 3A-2 implements this
  Each row is checked against PortfolioImportValidationRule[].
  PortfolioImportPreviewRow[] is produced with status + issues.

Step 4 — Preview  ← Sprint 3A-3 implements this
  UI renders PortfolioImportPreviewResult.
  User reviews valid/warning/error rows.

Step 5 — User Confirmation
  User explicitly confirms before any write.
  mode must be "commit_later" or a new "commit_now" mode.

Step 6 — Commit  ← Sprint 3A-4 or later implements this
  Idempotent write: check externalId before inserting.
  Uses existing COLLECTIONS keys.
  Uses existing type exports from lib/types/index.ts.
```

---

## 📋 Sprint Sequencing Gate

```
Sprint 3A-0  ✅  Firestore indexes + safety guard
Sprint 3A-1  ✅  Type contracts + pure helpers (this sprint)
Sprint 3A-2  ⏳  Validation helpers (pure functions only, no UI)
Sprint 3A-3  ⏳  Preview UI (read-only, no Firestore writes)
Sprint 3A-4  ⏳  Write path (after validation is stable + build passes)
```

**Sprint 3A-4 must NOT start until:**
- [ ] Sprint 3A-2 validation helpers pass all unit-level type checks
- [ ] Sprint 3A-3 preview UI renders correctly for CSV fixture data
- [ ] `npm run build` passes with 0 TypeScript errors
- [ ] `firebase deploy --only firestore:indexes` has been successfully run

---

## 🔒 Import Write Path Rules (for Sprint 3A-4)

When the write path is implemented, it must follow these rules:

1. **Idempotent** — check `externalId` before inserting; do not create duplicates
2. **Use existing COLLECTIONS keys** — do not create new Firestore paths without updating `COLLECTIONS`
3. **Use existing type exports** — `ProjectSource = 'import'` already exists ✓
4. **All new fields must be `optional (?)`** — backward compatibility is mandatory
5. **Soft delete only** — `isDeleted` flag, never hard delete
6. **`orgId` scoped** — all writes under `organizations/{orgId}/...`
7. **No client-specific data hardcoded** — department/entity names come from the import file

---

## 🛠️ Pure Helpers Added (`lib/services/portfolioImportContractService.ts`)

| Function | Returns | Notes |
|----------|---------|-------|
| `createDefaultPortfolioImportContract()` | `PortfolioImportContract` | Default CSV preview_only contract |
| `summarizePortfolioImportPreview(rows)` | `PortfolioImportPreviewSummary` | Counts valid/warning/error rows |

Both functions are **pure** — no Firebase, no browser APIs, no I/O.

---

## ✅ Confirmed: What Was NOT Added

- ❌ No Firestore write path
- ❌ No CSV parsing logic
- ❌ No bulk write operations
- ❌ No modification to `app/projects/[projectId]/page.tsx`
- ❌ No modification to `app/governance/page.tsx`
- ❌ No deletion of existing type exports
- ❌ No change to existing COLLECTIONS keys
- ❌ No hardcoded client, university, or department data

---

*Archive this file after Sprint 3A-4 completes and the write path is stable.*
