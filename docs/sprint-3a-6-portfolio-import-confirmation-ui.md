# Sprint 3A-6 — Portfolio Import Confirmation UI Shell

> **Status:** SHELL ONLY — Interactive checklist, no Firestore writes, no commit  
> **Sprint:** 3A-6  
> **Depends on:** Sprint 3A-3 (preview), Sprint 3A-4 (mapping), Sprint 3A-5 (source selection)

---

## ⚠️ What This Sprint Is — And Is Not

| ✅ This sprint DOES | ❌ This sprint does NOT |
|---------------------|------------------------|
| Render the confirmation step (Step 5 of 6) | Write any data to Firestore |
| Show mock import session summary | Commit any records |
| Display interactive safety checklist (5 items) | Parse CSV or Excel files |
| Track checklist completion with progress bar | Accept file uploads |
| Update commit button label when all items checked | Modify high-risk page files |
| Show expandable detail for each checklist item | Enable the commit operation |

---

## 🗺️ Route Added

```
app/projects/import/confirm/page.tsx
```

Accessible at: `/projects/import/confirm`

Full import route tree (all shells now in place):

```
/projects/import              ✅  Sprint 3A-5  Source Selection
/projects/import/mapping      ✅  Sprint 3A-4  Field Mapping
/projects/import/preview      ✅  Sprint 3A-3  Validation Preview
/projects/import/confirm      ✅  Sprint 3A-6  Confirmation  ← this sprint
/projects/import/validation   ⏳  Sprint 3A-7  (future)
```

---

## 🖥️ UI Sections

### 1. Header + No-Write Notice
> ⚠️ This page does not write to Firestore.  
> Commit button is permanently disabled in Sprint 3A-6.

### 2. Step Indicator
```
Source Selection → Field Mapping → Validation → Preview → [User Confirmation] → Commit
```
Step 5 (**User Confirmation**) highlighted in gold.

### 3. Import Session Summary

**Summary Cards (5 cards):**
| Card | Mock Value |
|------|-----------|
| Total Rows | 5 |
| Valid | 3 |
| Warnings | 1 |
| Errors | 1 |
| Issues | 4 |

**Session Metadata Strip:**
Session ID · Source Type · Entity Type · Mapped Fields · Created date

**Error Callout** (when errorRows > 0):
Alert showing row count + link back to Preview step.

### 4. Safety Checklist (5 items, all interactive)

| # | Item | Risk | Required |
|---|------|------|----------|
| 1 | All rows have been reviewed | HIGH | ✅ |
| 2 | Errors acknowledged or resolved | HIGH | ✅ |
| 3 | Owner departments verified | MED | ✅ |
| 4 | Project classification confirmed as `portfolio_project` | HIGH | ✅ |
| 5 | No `client_engagement` records will be created | HIGH | ✅ |

Each item features:
- Interactive checkbox that updates progress bar
- Bilingual label (EN + AR)
- Risk level badge (HIGH / MED / LOW)
- Expandable detail panel (▼ button)
- Color transition: red border → green background when checked

### 5. Checklist Progress Bar
Animated progress bar showing N/5 items confirmed.  
Turns green and shows "✓ All items confirmed" when complete.

### 6. Commit Section (Footer)
**Back to Preview** — functional Link to `/projects/import/preview`  
**Commit button** — always `disabled`:
- When incomplete: `"Confirm All 5 Items to Proceed — Disabled (Future Sprint)"`
- When all checked: `"All Confirmed — Commit Disabled (Future Sprint)"`

Button background changes from gray to light green when all items checked —  
demonstrating that the UI is responsive, even though the action remains blocked.

---

## 🏛️ Entity Separation (Critical Rule — Reinforced Here)

The confirmation checklist explicitly requires the user to confirm:

> **Item 4:** "Project classification confirmed as `portfolio_project`"  
> **Item 5:** "No `client_engagement` records will be created"

This is a UX enforcement of the architectural rule:  
Imported portfolio projects (`portfolio_project`) are permanently separate from  
the platform implementation engagement (`client_engagement`).

---

## ⚡ State Management

```typescript
// Checklist state — one boolean per item ID
const [checked, setChecked] = useState<Record<string, boolean>>(
  Object.fromEntries(CHECKLIST_ITEMS.map(item => [item.id, false]))
);

// Derived state
const checkedCount = Object.values(checked).filter(Boolean).length;
const allChecked   = checkedCount === CHECKLIST_ITEMS.length;
```

No Firebase, no Firestore, no server state — fully local `useState`.

---

## 🔄 Sprint Sequencing Gate

```
Sprint 3A-0  ✅  Firestore indexes + safety guard
Sprint 3A-1  ✅  Type contracts
Sprint 3A-2  ✅  Validation helpers
Sprint 3A-3  ✅  Preview UI (/projects/import/preview)
Sprint 3A-4  ✅  Field mapping UI (/projects/import/mapping)
Sprint 3A-5  ✅  Source selection UI (/projects/import)
Sprint 3A-6  ✅  Confirmation UI (/projects/import/confirm) ← this sprint
Sprint 3A-7  ⏳  CSV/Excel parsing → Record<string,unknown>[]
Sprint 3A-8  ⏳  End-to-end flow wiring (upload → map → validate → preview → confirm)
Sprint 3A-9  ⏳  Write path — idempotent Firestore commit (portfolio_project only)
```

### Sprint 3A-7 can start when:
- [ ] `npm run build` passes after Sprint 3A-6
- [ ] All five UI shells (3A-3 through 3A-6) reviewed and approved
- [ ] No pending design changes to the confirmation or checklist UX

### Write Path (Sprint 3A-9) must NOT start until:
- [ ] Full round-trip (file → map → validate → preview → confirm) is working end-to-end
- [ ] Checklist items are validated server-side, not just client-side
- [ ] `firebase deploy --only firestore:indexes` confirmed in production
- [ ] `npm run build` passes with 0 TypeScript errors
- [ ] All 5 safety checklist items are required and enforced

---

## ✅ Technical Constraints Confirmed

| Constraint | Status |
|------------|--------|
| No Firebase imports | ✅ Zero |
| No `className` or Tailwind | ✅ Inline CSS only |
| No `<form>` element | ✅ None |
| No `<input type="file">` | ✅ None |
| No Firestore write calls | ✅ None — commit is disabled |
| No CSV/Excel parser libraries | ✅ None |
| JSX comments end with `*/}` (one brace) | ✅ Verified |
| `app/projects/[projectId]/page.tsx` untouched | ✅ |
| `app/governance/page.tsx` untouched | ✅ |
| No hardcoded client/university data | ✅ Generic mock data only |
| TypeScript strict — 0 errors | ✅ Verified |

---

*Archive this file after Sprint 3A-9 (write path) is stable in production.*
