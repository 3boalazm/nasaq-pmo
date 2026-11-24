# Sprint 3A-5 — Portfolio Import Source Selection UI Shell

> **Status:** SHELL ONLY — No upload, no parsing, no Firestore writes  
> **Sprint:** 3A-5  
> **Depends on:** Sprint 3A-3 (preview), Sprint 3A-4 (field mapping)

---

## ⚠️ What This Sprint Is — And Is Not

| ✅ This sprint DOES | ❌ This sprint does NOT |
|---------------------|------------------------|
| Render the import flow entry point | Accept any file upload |
| Show source type cards (CSV / Excel / Manual) | Parse CSV or Excel files |
| Explain the 6-step import workflow | Write any data to Firestore |
| Link to Sprint 3A-3 and 3A-4 demo shells | Enable any source card button |
| Show architecture notes inline | Modify high-risk page files |
| Provide step indicator at Step 1 | Hardcode any client/university data |

---

## 🗺️ Route Added / Updated

```
app/projects/import/page.tsx        ← NEW (Sprint 3A-5)
app/projects/import/mapping/page.tsx  ← Sprint 3A-4 (existing)
app/projects/import/preview/page.tsx  ← Sprint 3A-3 (existing)
```

Full routing tree for the import flow:

```
/projects/import             ← Source Selection (this sprint)
/projects/import/mapping     ← Field Mapping    (Sprint 3A-4)
/projects/import/preview     ← Preview          (Sprint 3A-3)
/projects/import/validation  ← (future Sprint 3A-6)
/projects/import/confirm     ← (future Sprint 3A-7)
```

---

## 🖥️ UI Sections

### 1. Header
Title: **Portfolio Project Import**  
Subtitle explaining portfolio_project vs client_engagement separation.

### 2. Notice Banner
> ⚠️ No files are uploaded or saved in this sprint.

### 3. Import Flow Step Indicator
```
[Source Selection] → Field Mapping → Validation → Preview → Confirmation → Commit
```
Step 1 (**Source Selection**) highlighted in gold.

### 4. How It Works — Flow Explainer
6-step overview with colored numbered circles and descriptions.  
Helps the user understand the full pipeline before selecting a source.

### 5. Source Type Cards (3 cards)

| Card | Accepts | Status |
|------|---------|--------|
| 📄 CSV File | `.csv` | Coming Soon |
| 📊 Excel File | `.xlsx, .xls` | Coming Soon |
| ✏️ Manual Entry | — | Coming Soon |

Each card shows:
- Icon + bilingual title (EN / AR)
- Description of the source type
- Accepted file extensions
- Disabled "Select — Coming Soon" button
- Hover effect (border highlight + subtle shadow)

### 6. Available Demo Screens
Navigation cards linking to already-built Sprint 3A-3 and 3A-4 shells:
- **Sprint 3A-4 → Field Mapping UI** (`/projects/import/mapping`)
- **Sprint 3A-3 → Validation Preview UI** (`/projects/import/preview`)

Each nav card shows sprint badge + "DEMO ONLY" badge + step label.

### 7. Architecture Notes Panel
Displays key technical facts inline for developer reference:
- Entity type for imports
- Idempotency key (`externalId`)
- Write path sprint target (3A-8)
- Firestore collection scope
- Types source file
- Validation helpers service

---

## 🏛️ Entity Separation Rule

> Imported projects must use `entityType = "portfolio_project"`.  
> The PMO platform implementation engagement remains `client_engagement`.  
> These are separate entities and must never be merged in the data model.

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3A-0  ✅  Firestore indexes + safety guard
Sprint 3A-1  ✅  Type contracts (portfolioImport.ts)
Sprint 3A-2  ✅  Validation helpers
Sprint 3A-3  ✅  Preview UI shell (/projects/import/preview)
Sprint 3A-4  ✅  Field mapping UI shell (/projects/import/mapping)
Sprint 3A-5  ✅  Source selection UI shell (/projects/import) ← this sprint
Sprint 3A-6  ⏳  CSV/Excel parsing → Record<string,unknown>[]
Sprint 3A-7  ⏳  End-to-end flow wiring (upload → map → validate → preview)
Sprint 3A-8  ⏳  Write path — after full round-trip is stable
```

### Sprint 3A-6 can start when:
- [ ] `npm run build` passes after Sprint 3A-5
- [ ] All three UI shells (3A-3, 3A-4, 3A-5) reviewed and approved
- [ ] No pending design changes to the import flow

### Write Path (Sprint 3A-8) must NOT start until:
- [ ] Full round-trip (file → detect columns → map → validate → preview) is working
- [ ] User confirmation step is implemented and tested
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
| No Firestore write calls | ✅ None |
| No CSV/Excel parser libraries imported | ✅ Only UI label strings |
| JSX comments end with `*/}` (one brace) | ✅ Verified |
| `app/projects/[projectId]/page.tsx` untouched | ✅ |
| `app/governance/page.tsx` untouched | ✅ |
| No hardcoded client/university data | ✅ Generic labels only |
| TypeScript strict — 0 errors | ✅ Verified |

---

*Archive this file after Sprint 3A-8 (write path) is stable in production.*
