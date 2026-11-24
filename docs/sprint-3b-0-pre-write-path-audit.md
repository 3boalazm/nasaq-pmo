# Sprint 3B-0 — Pre-Write Path Audit

> **Generated:** 2026-05-19 23:28  
> **Sprint:** 3B-0 Pre-Write Path Audit  
> **Recommendation:** 🚫 BLOCKED

---
## 1. Portfolio Import Files — Status

| File | Status | Size |
|---|---|---|
| types/portfolioImport | ✅ Present | 205 lines |
| services/portfolioImportContractService | ✅ Present | 236 lines |
| services/portfolioImportValidationService | ✅ Present | 502 lines |
| services/portfolioImportReadinessService | ✅ Present | 149 lines |
| pages/import/index | ✅ Present | 422 lines |
| pages/import/mapping | ✅ Present | 420 lines |
| pages/import/preview | ✅ Present | 527 lines |
| pages/import/confirm | ✅ Present | 645 lines |
| components/PortfolioImportStepNav | ✅ Present | 260 lines |

## 2. Existing Write Operations Found

| File | Operation | Line | Snippet |
|---|---|---|---|
| services/projectService | addDoc | 13 | addDoc, updateDoc, serverTimestamp, |
| services/projectService | addDoc | 224 | const docRef = await addDoc(collection(db, COLLECTIONS.projects(orgId)), { |
| services/projectService | updateDoc | 13 | addDoc, updateDoc, serverTimestamp, |
| services/projectService | updateDoc | 304 | await updateDoc(doc(db, COLLECTIONS.projects(orgId), projectId), { |
| services/projectService | updateDoc | 319 | await updateDoc(doc(db, COLLECTIONS.projects(orgId), projectId), { |
| services/projectService | updateDoc | 334 | await updateDoc(doc(db, COLLECTIONS.projects(orgId), projectId), { |
| services/projectService | updateDoc | 347 | await updateDoc(doc(db, COLLECTIONS.projects(orgId), projectId), { |
| services/projectService | updateDoc | 427 | await updateDoc(ref, update); |
| services/requestService | addDoc | 10 | addDoc, updateDoc, serverTimestamp, |
| services/requestService | addDoc | 223 | const ref = await addDoc( |
| services/requestService | updateDoc | 10 | addDoc, updateDoc, serverTimestamp, |
| services/requestService | updateDoc | 247 | await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), { |
| services/requestService | updateDoc | 268 | await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), { |
| services/requestService | updateDoc | 290 | await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), { |
| services/requestService | updateDoc | 314 | await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), { |
| services/requestService | updateDoc | 327 | await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), { |
| services/requestService | updateDoc | 405 | await updateDoc(doc(db, COLLECTIONS.projectRequests(orgId), requestId), { |
| services/organizationService | addDoc | 19 | addDoc, updateDoc, query, where, orderBy, serverTimestamp, Timestamp, |
| services/organizationService | addDoc | 271 | await addDoc(collection(db, collPath), data); |
| services/organizationService | addDoc | 304 | const docRef = await addDoc(collection(db, COLLECTIONS.universityEntities(orgId) |
| services/organizationService | addDoc | 363 | const docRef = await addDoc(collection(db, COLLECTIONS.committees(orgId)), { |
| services/organizationService | addDoc | 399 | const docRef = await addDoc(collection(db, COLLECTIONS.vendors(orgId)), { |
| services/organizationService | addDoc | 436 | const docRef = await addDoc(collection(db, COLLECTIONS.slas(orgId)), { |
| services/organizationService | updateDoc | 19 | addDoc, updateDoc, query, where, orderBy, serverTimestamp, Timestamp, |
| services/organizationService | updateDoc | 344 | await updateDoc(doc(db, COLLECTIONS.universityEntities(orgId), entityId), patch) |
| services/governanceService | addDoc | 14 | collection, doc, addDoc, getDocs, updateDoc, |
| services/governanceService | addDoc | 146 | const ref = await addDoc( |
| services/governanceService | addDoc | 241 | const ref = await addDoc( |
| services/governanceService | updateDoc | 14 | collection, doc, addDoc, getDocs, updateDoc, |
| services/governanceService | updateDoc | 176 | await updateDoc( |
| services/benefitService | addDoc | 16 | collection, doc, addDoc, getDocs, updateDoc, |
| services/benefitService | addDoc | 256 | const docRef = await addDoc(collection(db, COLLECTIONS.benefits(orgId)), payload |
| services/benefitService | addDoc | 321 | const ref = await addDoc( |
| services/benefitService | updateDoc | 16 | collection, doc, addDoc, getDocs, updateDoc, |
| services/benefitService | updateDoc | 296 | await updateDoc(doc(db, COLLECTIONS.benefits(orgId), benefitId), patch); |
| services/closureService | addDoc | 16 | collection, doc, addDoc, getDocs, updateDoc, |
| services/closureService | addDoc | 185 | const ref = await addDoc( |
| services/closureService | updateDoc | 16 | collection, doc, addDoc, getDocs, updateDoc, |
| services/closureService | updateDoc | 158 | await updateDoc( |

## 3. COLLECTIONS Helper — Keys Found

_COLLECTIONS not found or pmoServices.ts missing._

## 4. Project Type Schema (lib/types/index.ts)

### Project interface/type:
```typescript
export interface Project extends AuditFields {
  id:     string;
  orgId:  string;
  ref:    string;

  /** Bilingual project name */
  name: LocalizedText;

  /** Bilingual description */
  description?: LocalizedText;

  /**
   * Required for new projects — every project belongs to a client.
   * Optional only for legacy seed data.
   */
  clientId?: string;

  /**
   * Required for new projects — must link to at least one active ClientGoal.
   * Optional only for legacy seed data.
   */
  linkedGoalIds?: string[];

  status:   ProjectStatus;
  priority: Priority;

  /** RAG health — set manually by PM */
  ragStatus?:  RAGStatus;
  ragReason?:  string;

  progressPercentage?: number;
  completionPercentage?: number;  // legacy alias

  startDate?: Date;
  endDate?:   Date;

  /** Must reference a Stakeholder.id from the client organisation */
  sponsorStakeholderId?: string;

  /** UserProfile.id of the assigned PM */
  projectManagerId?: string;

  // ── Financial ──
  budget?:     number;
  actualCost?: number;

  // ── Portfolio classification ──
  bcgCategory?:    BCGCategory;
  strategicScore?: StrategicScore;
  noraScore?:      number;

  // ── Roadmap (quarter indices) ──
  start?: number;
  end?:   number;
  color?: string;
  completion?: number;

  // ── Legacy / seed ──
  linkedObjectiveId?:  string;
  linkedInitiativeId?: string;
```

### ProjectSource values found:
```
Line 547: export type ProjectSource =
Line 669:   source?:            ProjectSource;
```

### externalId field:
```
NOT FOUND — needs to be added as optional field
```

### Project creation function (projectService.ts):
```typescript
export async function getProjects(orgId: string): Promise<Project[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.projects(orgId)),
      where('isDeleted', '==', false),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateProject(d.id, d.data()));
}

export async function getProjectsByClient(
  orgId: string,
  clientId: string
): Promise<Project[]> {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.projects(orgId)),
      where('isDeleted', '==', false),
      where('clientId', '==', clientId),
      orderBy('createdAt', 'desc')
    )
  );
  return snap.docs.map(d => hydrateProject(d.id, d.data()));
}

export async function getProject(
  orgId: string,
  projectId: string
): Promise<Project | null> {
```

## 5. Portfolio Project Representation Plan

### Current platform model:
- The platform uses a single `Project` entity with a `ProjectSource` discriminator field.
- `ProjectSource = 'import'` already exists in lib/types/index.ts ✅
- This is sufficient to represent imported portfolio projects **without** a new entity type.

### Proposed representation:
```typescript
// Existing Project fields used for portfolio_project import
{
  // Required
  projectNameEn:    string;                     // from projectNameEn mapping
  projectNameAr:    string;                     // from projectNameAr mapping
  ownerDepartment:  string;                     // from ownerDepartment mapping
  startDate:        Timestamp;                  // from startDate mapping
  endDate:          Timestamp;                  // from endDate mapping
  status:           ProjectStatus;              // from status mapping (must align enum)

  // Existing discriminator
  projectSource:    "import";                   // ← already in types ✅

  // New optional fields (add to Project with ? — backward compat)
  externalId?:      string;                     // idempotency key (CHECK BEFORE WRITE)
  importSessionId?: string;                     // traceability to the import batch
  portfolioName?:   string;                     // from portfolioName mapping
  programName?:     string;                     // from programName mapping
  sponsor?:         string;                     // from sponsor mapping
  budget?:          number;                     // from budget mapping

  // Audit
  isDeleted:        false;                      // soft delete — never hard delete
  orgId:            string;                     // always scoped to org
}
```

### Firestore path:
```
organizations/{orgId}/projects/{auto-id}
```
via `COLLECTIONS.PROJECTS` helper — NEVER hardcode the path.

### Key separation rule:
- `projectSource: "import"` → imported portfolio projects
- `projectSource: "client_engagement"` (if exists) → platform implementation
- These must NEVER be confused in queries or UI.

## 6. Risks Before Implementing Write Path

| # | Risk | Severity | Mitigation |
|---|------|----------|------------|
| 1 | Duplicate imports if externalId not checked first | HIGH | Always query `where("externalId", "==", id)` before `addDoc` |
| 2 | New optional fields might break existing Project consumers | HIGH | All new fields must be `optional (?)` with no default impact |
| 3 | ProjectStatus enum mismatch with import source values | MED | Normalize status values in validation layer before write |
| 4 | Missing Firestore composite indexes for new query patterns | MED | Deploy `firestore.indexes.json` before going live |
| 5 | orgId not scoped correctly | HIGH | Always derive orgId from AuthContext — never from import file |
| 6 | Rate limiting on bulk imports (Firestore 1 write/sec sustained) | MED | Use `writeBatch` max 500 ops, add delay between batches |
| 7 | `GovernanceSnapshot` unbound reads at scale | LOW | Already flagged in Sprint 3A-0 — add `limit()` before bulk data |
| 8 | Importing `client_engagement` project records accidentally | HIGH | `projectSource: "import"` check must be in readiness gate |
| 9 | Import interrupted mid-batch (partial write) | MED | Write idempotency: check externalId before every addDoc |
| 10 | `lib/types/index.ts` new fields cause tsc errors | HIGH | Run `tsc --noEmit` and `npm run build` before every push |

## 7. Required Safeguards for Sprint 3B-1

The following MUST be in place before the write path is implemented:

### 7.1 Type Safety
- [ ] All new Project fields added as `optional (?)` in `lib/types/index.ts`
- [ ] `externalId?: string` added to Project type
- [ ] `importSessionId?: string` added to Project type
- [ ] `tsc --noEmit` = 0 errors after type changes
- [ ] `npm run build` passes before any Firestore write code is written

### 7.2 Idempotency Guard
```typescript
// REQUIRED before every addDoc in import write path
const existing = await getDocs(
  query(
    collection(db, COLLECTIONS.PROJECTS(orgId)),
    where("externalId", "==", row.normalized.externalId),
    where("orgId", "==", orgId),
    limit(1)
  )
);
if (!existing.empty) {
  // skip — already imported
  return { status: "skipped", reason: "duplicate_externalId" };
}
```

### 7.3 Readiness Gate
- [ ] `evaluatePortfolioImportReadiness()` must return `"ready"` or `"warning"` before any write
- [ ] `blockingCount === 0` is a hard requirement

### 7.4 Transaction Safety
- [ ] Use `writeBatch` for batch imports (max 500 per batch)
- [ ] Each batch must be independent — failure of one batch must not corrupt others
- [ ] Log import session ID to each written document for traceability

### 7.5 Scope Guards
```typescript
// REQUIRED on every written document
const docData = {
  ...normalized,
  orgId,                          // always from AuthContext
  projectSource: "import",        // NEVER from import file
  isDeleted: false,               // NEVER from import file
  createdAt: serverTimestamp(),   // NEVER from import file
  updatedAt: serverTimestamp(),   // NEVER from import file
};
```

### 7.6 Firestore Rules
- [ ] `firestore.rules` allows write only for authenticated `org_admin` or `pmo_director`
- [ ] Verify rules permit `projectSource: "import"` documents
- [ ] Test in Firebase Rules Simulator before deploying

### 7.7 No Hardcoded Paths
- [ ] All Firestore paths via `COLLECTIONS` helper ONLY
- [ ] No string literals like `"projects"` or `"organizations"` in write code

## 8. Gate Decision — Sprint 3B-1

### Recommendation: 🚫 BLOCKED

**Reasons:**
- COLLECTIONS.PROJECTS not found — path reference unknown
- ProjectSource='import' not confirmed — must verify before writing
- externalId not in Project type — must add as optional field for idempotency

### Conditions to unlock Sprint 3B-1 (write path):
- [ ] All safeguards in Section 7 confirmed
- [ ] `npm run build` passes with 0 TypeScript errors
- [ ] `firebase deploy --only firestore:indexes` run in production
- [ ] `evaluatePortfolioImportReadiness()` tested with real preview data
- [ ] Sprint 3B-0 audit doc reviewed and approved by team

## 9. Files Reviewed in This Audit

| File | Found | Lines |
|---|---|---|
| PortfolioImportStepNav.tsx | ✅ | 260 |
| page.tsx | ✅ | 645 |
| page.tsx | ✅ | 422 |
| page.tsx | ✅ | 420 |
| page.tsx | ✅ | 527 |
| benefitService.ts | ✅ | 347 |
| closureService.ts | ✅ | 290 |
| governanceService.ts | ✅ | 247 |
| organizationService.ts | ✅ | 613 |
| pmoServices.ts | ✅ | 493 |
| portfolioImportContractService.ts | ✅ | 236 |
| portfolioImportReadinessService.ts | ✅ | 149 |
| portfolioImportValidationService.ts | ✅ | 502 |
| projectService.ts | ✅ | 429 |
| requestService.ts | ✅ | 415 |
| index.ts | ✅ | 1592 |
| portfolioImport.ts | ✅ | 205 |


---
*Generated by audit_sprint_3b0.py — Sprint 3B-0 Pre-Write Path Audit*
