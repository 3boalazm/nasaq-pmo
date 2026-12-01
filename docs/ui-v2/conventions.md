# UI v2: how to build a page

Applies to every page and component in نسق PMO. Read `references.md` alongside it; it maps each reference image to a page.

## Rules

1. **Nothing from the old UI.**
   - Don't import from `components/layout`, `components/ui`, `components/dashboard`, `components/risks` or `components/roadmap`. These folders will be deleted.
   - Don't use the old CSS variables (`var(--color-*)`, `--navy`, `--gold`…) or the old classes (`card`, `btn`, `badge`, `form-input`, `data-table`, `kpi-card`…).
2. **The shell:** `import { AppShell } from '@/components/shell/Shell'`. It takes the same props as before: `pageTitle`, `requiredRoles`, plus `wide`.
3. **Components:** everything comes from `@/components/nq` (see `components/nq/index.ts`).
4. **Styling:** Tailwind with the v2 tokens only.
   - Colors: `bg-surface`, `bg-surface-2`, `text-ink`, `text-ink-2`, `text-ink-3`, `border-line`, `bg-brand`, `bg-brand-soft`, `bg-accent`, `text-accent-ink`, `bg-night`, `text-ok`/`warn`/`bad`/`info`/`violet`, with opacity like `/12`.
   - Avoid inline `style` color values and hex codes. For chart colors use `C.*` from `components/nq/charts`.
   - Lean on logical utilities (`ps-`, `pe-`, `ms-`, `start-`, `end-`, `text-start`) so RTL and LTR both work.
5. **Language:** the UI copy is formal Arabic (MSA), not dialect, and every string has an English version. Pick the language with `const { locale } = useAuth()`; `tx(value, lang)` handles LocalizedText.
6. **Statuses:** use the shared maps in `components/nq/status.ts` (`PROJECT_STATUS`, `RAG`, `PRIORITY`, `RISK_STATUS`, `DELIVERABLE_STATUS`, `DECISION_STATUS`, `REQUEST_STATUS`, `REPORT_STATUS`, `CLIENT_STATUS`, `GOAL_STATUS`, `BENEFIT_STATUS`, `ACTION_STATUS`, `BCG`, `ROLE`) with `<StatusChip map={…} value={…} lang={lang} />`. Don't write per-page color tables.
7. **Loading, errors and empty states:**
   - Load with `useLoad`.
   - While loading: `<PageSkeleton/>`.
   - On error: `<ErrorState onRetry/>`.
   - When there's no data: `<EmptyState title body action/>`, with an explanation and a next step.
8. **Motion:**
   - Wrap card groups in `<Stagger>`. Each card is a `<Rise>`, or a `KpiCard`, which rises on its own.
   - Numbers use `KpiCard`/`CountUp`. Lists and tables animate themselves.
   - Modals use `<Modal>` (also with `side` for a side panel).
   - Don't write CSS keyframes or new framer-motion transitions inside pages; use what's in `components/nq/motion.tsx` (`EASE`, `SPRING`).
9. **Logic stays exactly as it is:**
   - Same service calls and the same Firestore writes.
   - Same validation and permissions (`canWrite`, roles).
   - Same drafts (`useFormDraft` + `DraftNotice`/`SaveDraftButton`) and the same inline create (`QuickCreate`).
   - Change the presentation layer only.
10. **Page structure:**
    - `PageHeader` (title, subtitle, actions; `back` + `crumbs` on detail pages).
    - Then a KPI row if the page has numbers.
    - Then `FilterBar` + `PillTabs` for lists.
    - Then the content in `Card`.
    - Detail pages use `EntityHero` (ref 8) with tabs, and `JourneyStepper` (ref 11) for stages.
    - Forms use `FormSection` + `FormGrid` + `Field` + `Input/Select/Textarea` + `FormActions`.
11. **Reference pages:** `app/dashboard/page.tsx`, `app/projects/page.tsx` and `app/risks/page.tsx`. Copy their style.
