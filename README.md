# منصة PMO — تنفيذ الاستراتيجية
## PMO Strategy Execution Platform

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

---

## Compliance Notes

- **PDPL**: All PII in `/users` collection, soft-delete only, audit trail on every write
- **NORA**: Data classification fields on every document, orgId isolation
- **NCA-ECC**: Security headers in `next.config.js`, no data in logs
- **Data Residency Gap**: Firebase has no KSA region — `lib/firebase/config.ts` has abstraction layer for future migration to STC Cloud / Alibaba Cloud KSA

