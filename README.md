# نسق PMO — إدارة المحافظ وتنفيذ الاستراتيجية
## Nasaq PMO

> **Stack:** Next.js 14 · Firebase · Tailwind CSS · TypeScript · Vercel  
> **Compliance:** TOGAF ADM · NORA 2.0 · PDPL · NCA-ECC · NDMO

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env.local
# Fill in Firebase credentials (see Firebase Setup below)
```

### 3. Run Development Server
```bash
npm run dev
# Open http://localhost:3000
```

### 4. Run the Tests
```bash
npm test             # vitest, unit and route tests
npm run test:rules   # Firestore rules, against the Rules API
```

---

## Decision Intelligence — portfolio optimization (foundation; no page yet)

Merged in December 2026 (pull requests #5, #6 and #7). It prepares the PMO to ask the
engine (AI-DOS) which candidate projects to fund under a budget cap, and to receive the
answer. **Nothing in the product starts a run yet**: there is no page, no route that
creates a run, and no approve or apply step. What is in `main`:

**Data foundation — `lib/optimization/`**
- `money.ts`: the unit of `Project.budget` in one place. It is a decimal in millions;
  conversion to halalas rounds and never truncates. A missing budget or score is reported
  as missing, never read as zero.
- `snapshot.ts`: builds the frozen snapshot a run is solved from, or returns what blocks
  it (the eleven readiness codes). No names, people or free text leave the organization.
- `canonical.ts`: canonical JSON and its `sha256`, identical to what the engine computes.
  A shared fixture holds both sides to it.
- `limits.ts`: the builder refuses what the engine would refuse.

**Readiness — `POST /api/optimization/readiness`**
For the roles that may start a run. Answers *ready*, with the snapshot and its hash, or
*blocked*, with every blocker and the field each one is in. It writes nothing and does not
contact the engine. No value is ever filled in for a project.

**Run events — `POST /api/nasaq/events`**
The existing events route now also takes events with `target_type: "optimization_run"`
(envelope v2). Project events are handled exactly as before.
- Delivery is treated as at-least-once and unordered: an event is applied once, and a late
  one changes nothing.
- An event for another organization, or for a different snapshot, is refused (`409`) and
  audited.
- The result never comes from an event. It is fetched from the engine and checked again
  here against the stored snapshot; a result that fails is not kept and the run fails as
  `result_rejected`. `FEASIBLE` stays `FEASIBLE`; `INFEASIBLE` is its own outcome.
- It writes only under `optimizationRuns/{id}` and its `events` and `audit`
  subcollections. Nothing is approved or applied by an event.

The engine does not send run events yet, so this receiver has not handled a real one.

**Firestore**
`optimizationRuns` and `optimizationProfiles` are top-level collections, not under
`organizations/{orgId}`. The three management roles read their own organization's; nobody
writes from a client (the server writes with the Admin SDK); a run's events and audit are
closed. **Merging did not deploy the rules or the two new indexes** — that is a separate
step:
```bash
firebase deploy --only firestore:rules,firestore:indexes
```

**Environment**
| Variable | Meaning |
|---|---|
| `NASAQ_API_URL`, `NASAQ_API_KEY` | The engine. The production address is the default on the production deployment only; elsewhere there is no default. Never put the production key in Preview or Development |
| `NASAQ_PMO_WEBHOOK_SECRET` | Optional signing key for events, separate from the API key. With both set, either is accepted |
| `OPTIMIZATION_APPROVAL_WINDOW_DAYS` | How long a result waits for approval. Empty means no time limit; the length has not been decided |

**Also changed with this work**
Budget figures on the projects list, the client page, the dashboard and the report compare
card were passed in millions to a formatter that expects riyals. They now go through
`fmtBudget`.

**Rules that hold**
A language model never writes a value the solver uses. The solver never reads Firestore;
it receives a snapshot. Nothing missing is guessed. No result is applied to data that
differs from its snapshot, and nothing is applied automatically. The design and the
contracts with the engine are kept in the `NASAQ-OR` repository.

---

## Firebase Setup

### Create Firebase Project
1. Go to [console.firebase.google.com](https://console.firebase.google.com)
2. Create project → name it `pmo-platform`
3. Enable: **Authentication** (Email/Password), **Firestore**, **Storage**

### Get Config Keys
Firebase Console → Project Settings → General → Your Apps → Web App  
Copy values into `.env.local`:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

### Deploy Firestore Rules
```bash
npm install -g firebase-tools
firebase login
firebase init firestore   # select existing project
firebase deploy --only firestore:rules
```

### Create First Admin User
In Firebase Console → Authentication → Add User  
Then in Firestore → create document:
```
/users/{uid}
{
  "email": "admin@org.sa",
  "displayName": { "ar": "مدير النظام", "en": "System Admin" },
  "role": "pmo_director",
  "orgId": "org_001",
  "locale": "ar",
  "isActive": true
}
```

---

## Vercel Deployment

```bash
npm install -g vercel
vercel login
vercel --prod
```

Add Environment Variables in Vercel Dashboard → Settings → Environment Variables  
(same keys as `.env.local`)

---

## Project Structure

```
pmo-platform/
├── app/                        # Next.js 14 App Router
│   ├── (auth)/login/          # Login page
│   ├── dashboard/             # Executive dashboard
│   ├── strategy/              # Strategic objectives
│   ├── initiatives/           # Strategic initiatives
│   ├── projects/              # Project register
│   ├── portfolio/             # BCG analysis
│   ├── roadmap/               # Gantt timeline
│   ├── resources/             # Resource capacity
│   ├── benefits/              # Benefits realization
│   ├── risks/                 # Risk register + heatmap
│   ├── governance/            # Stage-gate framework
│   ├── decisions/             # Decision log
│   ├── lessons/               # Lessons learned
│   └── settings/              # RBAC + compliance
├── components/
│   └── layout/                # Sidebar, TopBar, AppShell
├── lib/
│   ├── auth/                  # Firebase Auth context + RBAC
│   ├── firebase/              # Config + generic service
│   ├── optimization/          # Portfolio optimization: snapshot, readiness, event receiver
│   ├── services/              # Domain-specific queries
│   ├── types/                 # Full TypeScript domain model
│   └── utils/                 # i18n (AR/EN) + formatters
├── data/
│   └── seed.ts                # Seed data from Excel workbooks
├── styles/
│   └── globals.css            # Design system + CSS variables
├── firestore.rules            # Security rules (multi-tenant)
├── next.config.js             # PWA + NCA-ECC headers
└── tailwind.config.ts         # Brand tokens
```

---

## Architecture Decisions

| # | Decision | Rationale |
|---|----------|-----------|
| 1 | Multi-tenant Firestore `orgs/{orgId}/*` | Data isolation per entity |
| 2 | BCG + 7-dim Strategic Score | Core ranking engine from Excel |
| 3 | RBAC 7 roles | Least privilege per NORA |
| 4 | Firebase abstraction layer | Future KSA data residency migration |
| 5 | RTL-first (Noto Kufi Arabic) | Primary audience is Arabic |
| 6 | PWA + Workbox | Offline capability for field use |
| 7 | Soft delete + audit log | Data governance / PDPL compliance |
| 8 | NCA-ECC security headers | Government security baseline |
| 9 | Optimization runs in top-level collections, written by the server only | Run data stays out of the general organization path and its catch-all rule |
| 10 | The engine's result is fetched and verified again here | The PMO is the system of record; it does not take a selection on trust |

---

## Compliance Notes

- **PDPL**: All PII in `/users` collection, soft-delete only, audit trail on every write
- **NORA**: Data classification fields on every document, orgId isolation
- **NCA-ECC**: Security headers in `next.config.js`, no data in logs
- **Data Residency Gap**: Firebase has no KSA region — `lib/firebase/config.ts` has abstraction layer for future migration to STC Cloud / Alibaba Cloud KSA

