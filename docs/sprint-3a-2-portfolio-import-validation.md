# Sprint 3A-2 — Portfolio Import Validation Helpers

> **Status:** VALIDATION ONLY — No Firestore writes, no file parsing  
> **Sprint:** 3A-2  
> **Depends on:** Sprint 3A-1 (type contracts + default contract service)

---

## ⚠️ What This Sprint Is — And Is Not

| ✅ This sprint DOES | ❌ This sprint does NOT |
|---------------------|------------------------|
| Normalize raw field values (trim/number/date/boolean/split) | Write any data to Firestore |
| Validate rows against PortfolioImportValidationRule[] | Parse CSV or Excel files |
| Compute per-row status (valid/warning/error) | Perform bulk writes |
| Assemble PortfolioImportPreviewResult | Create import UI |
| Compose with summarizePortfolioImportPreview | Modify high-risk page files |

---

## 📐 Input Contract

These helpers operate on **already-parsed** raw row objects.  
The raw rows are `Record<string, unknown>[]` — where keys are the **source column headers** as they appear in the original file.

```typescript
// Example raw row from future CSV parser (Sprint 3A-4)
const raw: Record<string, unknown> = {
  "Project ID":        "PRJ-001",
  "Project Name EN":   "  Digital Portal  ",
  "Project Name AR":   "بوابة رقمية",
  "Department":        "ICT",
  "Start Date":        "01/03/2024",
  "End Date":          "2024-12-31",
  "Budget":            "1500000",
  "Status":            "active",
  "Priority":          "high",
};
```

The **field mapping** tells the validator which source column maps to which canonical `PortfolioImportFieldKey` and what transform to apply before validation.

---

## 🔄 Transform Pipeline (normalizePortfolioImportValue)

| Transform | Input Example | Output |
|-----------|--------------|--------|
| `trim` | `"  Digital Portal  "` | `"Digital Portal"` |
| `number` | `"1,500,000"` | `1500000` |
| `date` | `"01/03/2024"` | `"2024-03-01"` |
| `date` | Excel serial `45352` | `"2024-03-01"` |
| `boolean` | `"نعم"` / `"yes"` / `"1"` | `true` |
| `boolean` | `"لا"` / `"no"` / `"0"` | `false` |
| `split` | `"risk1, risk2, risk3"` | `["risk1","risk2","risk3"]` |
| `none` | any | value as-is |

---

## 📋 Validation Rules Enforced

| Rule | Severity | Code |
|------|----------|------|
| Required field is missing or empty | `error` | `MISSING_REQUIRED` |
| Required field has no mapping | `error` | `UNMAPPED_REQUIRED_FIELD` |
| Value is not a valid number | `error` | `TYPE_MISMATCH_NUMBER` |
| Value is not a valid date | `error` | `TYPE_MISMATCH_DATE` |
| Value not in allowedValues list | `error` | `INVALID_ALLOWED_VALUE` |
| Number below min | `error` | `BELOW_MINIMUM` |
| Number above max | `error` | `EXCEEDS_MAXIMUM` |
| Value is not a string | `warning` | `TYPE_MISMATCH_STRING` |
| Value is not a boolean | `warning` | `TYPE_MISMATCH_BOOLEAN` |
| Value is not an array | `warning` | `TYPE_MISMATCH_ARRAY` |
| String exceeds maxLength | `warning` | `EXCEEDS_MAX_LENGTH` |

---

## 🔢 Row Status Logic

```
has any error-severity issue  →  status = "error"
no errors, has any warning    →  status = "warning"
no issues at all              →  status = "valid"
```

---

## 📁 Functions Added (`lib/services/portfolioImportValidationService.ts`)

| Function | Returns | Pure? |
|----------|---------|-------|
| `normalizePortfolioImportValue(value, transform?)` | `unknown` | ✅ |
| `validatePortfolioImportRow(rowNumber, raw, mapping, rules)` | `PortfolioImportPreviewRow` | ✅ |
| `validatePortfolioImportRows(rawRows, mapping, rules)` | `PortfolioImportPreviewRow[]` | ✅ |
| `createPortfolioImportPreviewResult(params)` | `PortfolioImportPreviewResult` | ✅ |

All functions: no Firebase, no browser APIs, no file I/O, no side effects.

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3A-0  ✅  Firestore indexes + safety guard
Sprint 3A-1  ✅  Type contracts + pure helpers
Sprint 3A-2  ✅  Validation helpers (this sprint)
Sprint 3A-3  ⏳  Preview UI — renders PortfolioImportPreviewResult (read-only)
Sprint 3A-4  ⏳  Source parsing — CSV/Excel → Record<string,unknown>[]
Sprint 3A-5  ⏳  Write path — after validation + preview are stable
```

### Sprint 3A-3 can start when:
- [ ] `npm run build` passes with 0 TypeScript errors after Sprint 3A-2
- [ ] `createPortfolioImportPreviewResult` is tested with fixture data

### Sprint 3A-4 can start when:
- [ ] Sprint 3A-3 preview UI renders correctly for fixture input
- [ ] No changes to validation logic are pending

### Sprint 3A-5 (Write Path) must NOT start until:
- [ ] Sprint 3A-4 source parsing produces correct `Record<string,unknown>[]`
- [ ] Full round-trip (parse → validate → preview) is stable
- [ ] `firebase deploy --only firestore:indexes` has been run in production
- [ ] `npm run build` passes with 0 TypeScript errors

---

## ✅ Confirmed: What Was NOT Added

- ❌ No Firestore write path
- ❌ No CSV parsing logic
- ❌ No Excel parsing logic
- ❌ No bulk write operations
- ❌ No import UI
- ❌ No modification to `app/projects/[projectId]/page.tsx`
- ❌ No modification to `app/governance/page.tsx`
- ❌ No deletion of existing type exports
- ❌ No change to existing COLLECTIONS keys
- ❌ No hardcoded client, university, or department data

---

*Archive this file after Sprint 3A-5 completes and the write path is stable.*
