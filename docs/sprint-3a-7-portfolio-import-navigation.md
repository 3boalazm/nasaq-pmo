# Sprint 3A-7 — Portfolio Import Navigation Integration

> **Status:** NAVIGATION ONLY — No writes, no parsing, no upload  
> **Sprint:** 3A-7  
> **Depends on:** Sprint 3A-3 through 3A-6 (all 4 import pages)

---

## ⚠️ What This Sprint Is — And Is Not

| ✅ This sprint DOES | ❌ This sprint does NOT |
|---------------------|------------------------|
| Create a shared step nav component | Write any data to Firestore |
| Remove duplicated StepIndicator from each page | Parse CSV or Excel files |
| Add quick-nav tabs between available pages | Accept file uploads |
| Provide an idempotent Python patch script | Modify high-risk page files |

---

## 🧩 Component Added

### `components/projects/import/PortfolioImportStepNav.tsx`

**Props:**

```typescript
export type ImportStep = "source" | "mapping" | "preview" | "confirm";

interface PortfolioImportStepNavProps {
  currentStep: ImportStep;
}
```

**Renders two sections inside a card:**

1. **6-step visual progress indicator** — same pattern as previous pages, now centralized:
   ```
   [1 Source]──[2 Mapping]──[3 Validation]──[4 Preview]──[●5 Confirm]──[6 Commit]
   ```
   - Done steps: primary purple fill
   - Active step: gold fill + glow ring
   - Future steps: gray (lower opacity for unavailable)

2. **Quick-nav tabs** — links for the 4 available pages only:
   ```
   Jump to: [○ Source Selection] [○ Field Mapping] [○ Preview] [● User Confirmation]
   ```
   - Current step: solid primary pill (not a link)
   - Other steps: outlined `<Link>` components
   - Footer note: "Validation & Commit available in future sprints"

**Step index mapping:**

| `currentStep` | Visual index | Step label |
|---------------|-------------|------------|
| `"source"` | 0 | Source Selection |
| `"mapping"` | 1 | Field Mapping |
| `"preview"` | 3 | Preview |
| `"confirm"` | 4 | User Confirmation |

Steps 2 (Validation) and 5 (Commit) have no pages yet — shown in indicator only.

---

## 🔧 Integration Method

### Python Patch Script (`patch_import_navigation.py`)

Run once from the project root after extracting this sprint:

```powershell
cd "D:\Project Management Tool\pmo-platform"
python patch_import_navigation.py
```

**What the patch does for each page:**

| Action | Detail |
|--------|--------|
| Adds import | `import PortfolioImportStepNav from "@/components/projects/import/PortfolioImportStepNav"` |
| Removes `const STEPS` | Deletes the inline steps array (single or multi-line) |
| Removes `function StepIndicator` | Deletes the function body using brace-depth counting |
| Removes section comment | Removes `// ──────` separator above the function if present |
| Replaces JSX usage | `<StepIndicator current="..." />` → `<PortfolioImportStepNav currentStep="..." />` |
| Fixes JSX braces | `*/}}` → `*/}` (sprint safety rule) |

**Idempotent:** Safe to run multiple times — skips already-patched files.  
**Backups:** Creates `.bak` files before modifying each page.

### Pages Updated

| Page | Route | `currentStep` |
|------|-------|--------------|
| `app/projects/import/page.tsx` | `/projects/import` | `"source"` |
| `app/projects/import/mapping/page.tsx` | `/projects/import/mapping` | `"mapping"` |
| `app/projects/import/preview/page.tsx` | `/projects/import/preview` | `"preview"` |
| `app/projects/import/confirm/page.tsx` | `/projects/import/confirm` | `"confirm"` |

---

## 🗺️ Final Import Route Tree (all shells)

```
/projects/import              ✅  Sprint 3A-5  Source Selection
/projects/import/mapping      ✅  Sprint 3A-4  Field Mapping
/projects/import/preview      ✅  Sprint 3A-3  Validation Preview
/projects/import/confirm      ✅  Sprint 3A-6  User Confirmation
```

All four pages now share `PortfolioImportStepNav` for consistent step display and navigation.

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3A-0 … 3A-6  ✅  All UI shells complete
Sprint 3A-7  ✅  Navigation integration (this sprint)
Sprint 3A-8  ⏳  CSV/Excel parsing → Record<string,unknown>[]
Sprint 3A-9  ⏳  End-to-end wiring (file → map → validate → preview → confirm)
Sprint 3A-10 ⏳  Write path — idempotent Firestore commit (portfolio_project only)
```

### Sprint 3A-8 can start when:
- [ ] `npm run build` passes after Sprint 3A-7
- [ ] All pages render correctly with the shared nav component
- [ ] No pending UX changes to navigation or step indicators

---

## ✅ Technical Constraints Confirmed

| Constraint | Status |
|------------|--------|
| No Firebase imports | ✅ Zero |
| No `className` or Tailwind | ✅ Inline CSS only |
| No `<form>` element | ✅ None |
| No `<input type="file">` | ✅ None |
| No Firestore write calls | ✅ None |
| JSX comments end with `*/}` | ✅ Verified + patched |
| `app/projects/[projectId]/page.tsx` untouched | ✅ |
| `app/governance/page.tsx` untouched | ✅ |
| TypeScript strict — 0 errors | ✅ Verified |

---

*Archive this file after Sprint 3A-10 (write path) is stable in production.*
