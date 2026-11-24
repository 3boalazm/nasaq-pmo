# Sprint 3 Safety Guard
> **Status:** ACTIVE — enforced for Sprint 3A-0 through Sprint 3D  
> **Owner:** PMO Platform Architecture  
> **Last updated:** Sprint 3A-0 Pre-Import Hardening

---

## 🔴 HIGH-RISK FILES — DO NOT TOUCH (unless direct TypeScript error)

| File | Size | Risk |
|------|------|------|
| `app/projects/[projectId]/page.tsx` | ~3,050 lines | Monolith — any edit risks cascading type errors |
| `app/governance/page.tsx` | ~1,321 lines | 8 sections tightly coupled |
| `app/requests/page.tsx` | ~1,027 lines | EntityPicker + conversion flow |

**Rule:** Sprint 3 must NOT modify these files unless there is a **direct, reproducible TypeScript error** that prevents `npm run build` from passing.

---

## 🔒 IMMUTABLE FILES — NEVER TOUCH

```
lib/firebase/config.ts
lib/firebase/service.ts
lib/auth/AuthContext.tsx
lib/types/index.ts          ← add-only, NEVER delete exports
data/seed.ts
data/seed-clients.ts
firestore.rules             ← add-only
```

---

## 🚧 SPRINT 3A-0 HARD CONSTRAINTS

| Constraint | Reason |
|------------|--------|
| ❌ No Portfolio Import Write Path | Not yet — Firestore indexes must be committed + build must pass first |
| ❌ No CSV parsing | Deferred to Sprint 3A proper |
| ❌ No bulk writes | Deferred to Sprint 3A proper |
| ❌ No destructive schema migrations | Backward compat is mandatory |
| ❌ No new COLLECTIONS key renames/deletions | Existing keys are stable contracts |
| ❌ No deletion of lib/types/index.ts exports | Type contracts must not break consumers |

---

## 🏛️ CLIENT ENGAGEMENT SEPARATION

- The **CITC-IAU platform implementation** is and remains a `client_engagement` project inside the PMO platform.
- University/ICT **operational and strategic projects** will be imported **later** as separate `portfolio_project` records.
- These are two **distinct entity types** — do not merge them in the data model.
- No hardcoded references to "Imam Abdulrahman Bin Faisal University", "ICT Center", or any client-specific identifiers in `app/` files.

---

## ✅ SPRINT 3 SEQUENCING GATE

```
Sprint 3A-0  → Firestore indexes committed + build PASS
     ↓
Sprint 3A    → Portfolio Import Write Path (portfolioImportService.ts)
     ↓
Sprint 3B    → Portfolio Governance Dashboard (app/portfolio/page.tsx)
     ↓
Sprint 3C    → Portfolio Reporting + CSV Export (app/portfolio/reports/page.tsx)
     ↓
Sprint 3D    → [projectId]/page.tsx refactor into components/projects/tabs/
```

**Sprint 3A must not start until:**
- [ ] `firestore.indexes.json` is committed to git
- [ ] `firebase deploy --only firestore:indexes` has been run successfully
- [ ] `npm run build` passes with 0 TypeScript errors

---

## 📋 IMPORT RULES FOR SPRINT 3A (future reference)

When Portfolio Import Write Path is implemented:
1. Use **existing COLLECTIONS keys** — do not create new keys without adding to `COLLECTIONS` helper
2. Use **existing type exports** from `lib/types/index.ts` — `ProjectSource = 'import'` already exists ✓
3. Import write path must be **idempotent** — check ref before write
4. `BCGCategory` type already exists in `lib/types` ✓
5. All new fields must be `optional (?)` for backward compatibility
6. No real IAU/university data hardcoded anywhere

---

## ⚠️ ACTIVE WARNINGS (carried from Sprint 2)

| Warning | Action |
|---------|--------|
| `GovernanceSnapshot.tsx` — 6 unbound org reads | Add `limit(50)` if safe without UI changes |
| 4 composite Firestore indexes missing | Fixed in Sprint 3A-0 ✓ |
| `StrategyTraceLink` never implemented | Backlog — not in Sprint 3 scope |

---

*This file must remain in `docs/` for the duration of Sprint 3. Remove or archive after Sprint 3D completes.*
