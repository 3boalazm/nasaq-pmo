# Sprint 3A-3 — Portfolio Import Preview UI Shell

> **Status:** PREVIEW ONLY — No writes, no upload, no parsing  
> **Sprint:** 3A-3  
> **Depends on:** Sprint 3A-1 (types), Sprint 3A-2 (validation helpers)

---

## ⚠️ What This Sprint Is — And Is Not

| ✅ This sprint DOES | ❌ This sprint does NOT |
|---------------------|------------------------|
| Render import flow step indicator | Write any data to Firestore |
| Show validation summary cards | Accept file uploads |
| Show per-row preview table | Parse CSV or Excel files |
| Show all validation issues panel | Enable the Commit button |
| Call Sprint 3A-2 validation pipeline live | Modify high-risk page files |
| Use generic mock data only | Hardcode any client/university data |

---

## 🗺️ Route Added

```
app/projects/import/preview/page.tsx
```

Accessible at: `/projects/import/preview`

This route is **isolated** — it does not affect:
- `app/projects/[projectId]/page.tsx`
- `app/projects/page.tsx`
- `app/governance/page.tsx`
- Any existing import routes (if present)

---

## 🖥️ UI Sections

### 1. Header
Title: **Portfolio Import Preview**  
Subtitle with description of the preview-only nature.

### 2. Preview-Only Notice Banner
> ⚠️ This screen is preview-only. No data is written to Firestore.

### 3. Import Flow Step Indicator
```
Source Selection → Field Mapping → Validation → [Preview] → Confirmation → Commit
```
Current step (**Preview**) is highlighted in gold.  
Completed steps shown in primary purple.  
Future steps shown in gray.

### 4. Summary Cards (5 cards)
| Card | Value |
|------|-------|
| Total Rows | Count of all input rows |
| Valid | Rows with no issues |
| Warnings | Rows with warning-only issues |
| Errors | Rows with at least one error |
| Issues Found | Total issue count across all rows |

### 5. Preview Table
Columns: `#`, `Project ID`, `Name (EN)`, `Name (AR)`, `Department`, `Start`, `End`, `Status`, `Priority`, `Row Status`, `Issues`

Rows are color-coded:
- 🔴 Error rows: light red background
- 🟡 Warning rows: light amber background
- ✅ Valid rows: white background

### 6. Validation Issues Panel
Each issue shows: Row #, Severity badge, Field name, Code, Message.

### 7. Commit Section (Disabled)
```
[← Back to Validation — disabled]   [Commit to Firestore — Disabled (Future Sprint)]
```
Both buttons are `disabled` with gray styling and `cursor: not-allowed`.

---

## 🧪 Validation Pipeline (Live)

The page calls the full Sprint 3A-2 validation pipeline with mock data:

```typescript
const contract = createDefaultPortfolioImportContract();  // Sprint 3A-1

const previewResult = createPortfolioImportPreviewResult({ // Sprint 3A-2
  sourceType: "csv",
  entityType: "portfolio_project",
  mode:       "preview_only",
  mapping:    SAMPLE_MAPPING,
  rawRows:    SAMPLE_RAW_ROWS,
  rules:      contract.validationRules,
});
```

The mock data intentionally contains errors in rows 2 and 3 for UI demonstration:
- Row 2: invalid date, non-numeric budget
- Row 3: missing required fields (externalId, projectNameAr), invalid status value

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3A-0  ✅  Firestore indexes + safety guard
Sprint 3A-1  ✅  Type contracts
Sprint 3A-2  ✅  Validation helpers
Sprint 3A-3  ✅  Preview UI shell (this sprint)
Sprint 3A-4  ⏳  Source parsing — CSV/Excel → Record<string,unknown>[]
Sprint 3A-5  ⏳  Write path — after full round-trip is stable
```

### Sprint 3A-4 can start when:
- [ ] `npm run build` passes after Sprint 3A-3
- [ ] Preview UI renders correctly for mock fixture data
- [ ] No pending changes to the validation logic

### Sprint 3A-5 (Write Path) must NOT start until:
- [ ] Sprint 3A-4 real CSV/Excel parsing produces `Record<string,unknown>[]`
- [ ] Full round-trip (upload → parse → validate → preview) is stable and approved
- [ ] `firebase deploy --only firestore:indexes` confirmed in production
- [ ] `npm run build` passes with 0 TypeScript errors

---

## 🔒 Technical Constraints Confirmed

| Constraint | Status |
|------------|--------|
| No Firebase imports | ✅ Zero |
| No `className` or Tailwind | ✅ Inline CSS only |
| No `<form>` or `<input type="file">` | ✅ None |
| No Firestore write | ✅ Pure render |
| No CSV/Excel parsing | ✅ Mock data only |
| JSX comments end with `*/}` (one brace) | ✅ Verified |
| `app/projects/[projectId]/page.tsx` untouched | ✅ |
| `app/governance/page.tsx` untouched | ✅ |
| No hardcoded client/university data | ✅ Generic names only |

---

*Archive this file after Sprint 3A-5 (write path) is stable in production.*
