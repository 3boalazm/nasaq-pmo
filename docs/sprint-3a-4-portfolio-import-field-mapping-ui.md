# Sprint 3A-4 — Portfolio Import Field Mapping UI Shell

> **Status:** DEMO ONLY — No upload, no parsing, no Firestore writes  
> **Sprint:** 3A-4  
> **Depends on:** Sprint 3A-1 (PortfolioImportFieldKey types)

---

## ⚠️ What This Sprint Is — And Is Not

| ✅ This sprint DOES | ❌ This sprint does NOT |
|---------------------|------------------------|
| Render interactive column-to-field mapping table | Write any data to Firestore |
| Allow user to change target field via dropdown | Accept file uploads |
| Allow user to set required flag via checkbox | Parse CSV or Excel files |
| Allow user to set transform type per column | Perform bulk writes |
| Show live mapping summary sidebar | Detect columns from a real file |
| Show import flow step indicator | Enable Continue button |
| Use sample source columns only | Modify high-risk page files |

---

## 🗺️ Route Added

```
app/projects/import/mapping/page.tsx
```

Accessible at: `/projects/import/mapping`

This route is **isolated** — it does not affect:
- `app/projects/[projectId]/page.tsx`
- `app/projects/import/preview/page.tsx` (Sprint 3A-3)
- `app/governance/page.tsx`

---

## 🖥️ UI Sections

### 1. Header + Warning Banner
> ⚠️ No data is uploaded, parsed, or saved in this sprint.

### 2. Import Flow Step Indicator
```
Source Selection → [Field Mapping] → Validation → Preview → Confirmation → Commit
```
Current step (**Field Mapping**) highlighted in gold.

### 3. Transform Reference Legend
Shows all transform types inline:
`trim`, `number`, `date`, `boolean`, `split`

### 4. Interactive Mapping Table
| Column | Description |
|--------|-------------|
| `#` | Row index |
| Source Column | Fixed sample column name (from future file header) |
| Target Field | Dropdown — all `PortfolioImportFieldKey` values + "skip" option |
| Required | Checkbox — disabled when column is skipped |
| Transform | Dropdown — `trim/number/date/boolean/split/none` — disabled when skipped |
| Status | `MAPPED` or `SKIP` badge |

### 5. Live Mapping Summary Sidebar (sticky)
Shows live counts: Total / Mapped / Skipped / Required  
Lists all mapped columns with their target fields.  
Updates reactively as user changes dropdowns.

### 6. Footer Action Bar
```
[← Back to Source Selection — disabled]   [Continue to Validation — Demo Only — disabled]
```

---

## 📋 Sample Source Columns (Mock)

These 11 columns represent a typical portfolio import spreadsheet header row.  
No real file is parsed. No university/client data is hardcoded.

```
Project Name          → projectNameEn  (trim,    required)
Description           → description    (trim,    optional)
Owner Department      → ownerDepartment(trim,    required)
Sponsor               → sponsor        (trim,    optional)
Project Manager       → projectManager (trim,    optional)
Start Date            → startDate      (date,    required)
End Date              → endDate        (date,    required)
Budget                → budget         (number,  optional)
Priority              → priority       (trim,    optional)
Status                → status         (trim,    required)
Strategic Objective   → strategicObjective (trim, optional)
```

---

## ⚡ State Management

Uses React `useState` — client component (`"use client"`).

```typescript
// Local UI type — allows empty targetField for "skip" state
type MappingRow = {
  sourceColumn: string;
  targetField:  PortfolioImportFieldKey | "";
  required:     boolean;
  transform:    TransformOption;
};

const [mapping, setMapping] = useState<MappingRow[]>(DEFAULT_MAPPING);
```

No server state, no Firestore, no context — fully local.

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3A-0  ✅  Firestore indexes + safety guard
Sprint 3A-1  ✅  Type contracts
Sprint 3A-2  ✅  Validation helpers
Sprint 3A-3  ✅  Preview UI shell
Sprint 3A-4  ✅  Field mapping UI shell (this sprint)
Sprint 3A-5  ⏳  Source selection UI + file upload wiring
Sprint 3A-6  ⏳  CSV/Excel parsing → Record<string,unknown>[]
Sprint 3A-7  ⏳  End-to-end flow wiring (upload → map → validate → preview)
Sprint 3A-8  ⏳  Write path — after full round-trip is stable and approved
```

### Sprint 3A-5 can start when:
- [ ] `npm run build` passes after Sprint 3A-4
- [ ] Field mapping UI shell is reviewed and approved
- [ ] No pending design changes to the mapping table

### Write Path (Sprint 3A-8) must NOT start until:
- [ ] Full round-trip (file → detect columns → map → validate → preview) is stable
- [ ] User confirmation step is implemented
- [ ] `firebase deploy --only firestore:indexes` confirmed in production
- [ ] `npm run build` passes with 0 TypeScript errors

---

## ✅ Technical Constraints Confirmed

| Constraint | Status |
|------------|--------|
| No Firebase imports | ✅ Zero |
| No `className` or Tailwind | ✅ Inline CSS only |
| No `<form>` element | ✅ None |
| No `<input type="file">` | ✅ None |
| No Firestore write calls | ✅ Pure local state |
| No CSV/Excel parsing | ✅ Sample data only |
| JSX comments end with `*/}` (one brace) | ✅ Verified |
| `app/projects/[projectId]/page.tsx` untouched | ✅ |
| `app/governance/page.tsx` untouched | ✅ |
| No hardcoded client/university data | ✅ Generic names only |
| TypeScript strict — 0 errors | ✅ Verified |

---

*Archive this file after Sprint 3A-8 (write path) is stable in production.*
