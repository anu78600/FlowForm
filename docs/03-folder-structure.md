# FormFlow: application folder structure

> **Status:** approved; updated as built · v1.1 · 8 Dec 2026
> The app is scaffolded **in this folder** (`Questionair/`) in Phase 1. `create-next-app` accepts an existing `docs/` folder.

---

## 1. Tree

```text
.
├── docs/                                   Architecture docs (this proposal) and PROGRESS.md
├── public/                                 Static files: favicon, app icons
├── src/
│   ├── proxy.ts                            Next 16 proxy: refresh admin session, gate /admin, request ID
│   ├── app/
│   │   ├── layout.tsx                      Root layout: Inter font, toaster, theme
│   │   ├── globals.css                     Tailwind v4 + design tokens (@theme)
│   │   ├── not-found.tsx · error.tsx · global-error.tsx
│   │   │
│   │   ├── (auth)/                         ── sign-in (no sidebar)
│   │   │   ├── login/page.tsx              Sign in (+ login-form.tsx)
│   │   │   ├── login/forgot/page.tsx       Request a password-reset email
│   │   │   ├── login/reset/page.tsx        Choose a new password (recovery session)
│   │   │   ├── login/mfa/page.tsx          TOTP challenge (Connect Supabase step)
│   │   │   ├── login/actions.ts            signIn, signOut, requestPasswordReset, updatePassword
│   │   │   └── auth/confirm/route.ts       Verifies emailed links (token_hash or code), sets the session
│   │   │
│   │   ├── (public)/                       ── respondent area (mobile-first, no admin code)
│   │   │   ├── layout.tsx                  Minimal shell: logo + form title
│   │   │   └── forms/[slug]/
│   │   │       ├── page.tsx                Loads live version → <FormRenderer/>, or a state page
│   │   │       ├── actions.ts              submitResponse · verifyAccessCode · exchangeAccessToken
│   │   │       ├── eligible-sites/route.ts GET: refreshes the site picker (cookie-scoped path)
│   │   │       ├── uploads/route.ts        POST: issues a signed upload URL
│   │   │       └── success/page.tsx        Confirmation receipt (signed, short-lived)
│   │   │
│   │   ├── admin/                          ── administrator area
│   │   │   ├── layout.tsx                  Suspense + AdminShell (requireAdmin, sidebar, top bar)
│   │   │   ├── page.tsx                    Overview (getting-started checklist until Phase 8)
│   │   │   ├── error.tsx                   Error state with a reference to the server log
│   │   │   ├── forms/
│   │   │   │   ├── page.tsx                Forms list
│   │   │   │   ├── create/page.tsx         New form (title, slug, category, template)
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx            Form overview: status, share (link, QR, access), versions
│   │   │   │       ├── edit/page.tsx       Form builder
│   │   │   │       ├── settings/page.tsx   Schedule, access, submission rules, analytics config
│   │   │   │       └── responses/page.tsx  Responses pre-filtered to this form
│   │   │   ├── responses/page.tsx          All responses: search, filters, export
│   │   │   ├── responses/[id]/page.tsx     Response detail, files, revisions, review
│   │   │   ├── periods/page.tsx            Reporting cycles and periods
│   │   │   ├── sites/page.tsx              Sites & locations
│   │   │   ├── sites/import/page.tsx       CSV/XLSX import: upload → preview → commit
│   │   │   ├── users/page.tsx              Respondents, assignments, personal links, administrators
│   │   │   ├── analytics/page.tsx
│   │   │   ├── audit-logs/page.tsx
│   │   │   └── settings/page.tsx           Organisation, regional, security (MFA), categories
│   │   │
│   │   └── api/
│   │       ├── admin/export/responses/route.ts   XLSX / CSV of the current filters
│   │       ├── admin/export/sites/route.ts
│   │       ├── admin/files/[id]/route.ts         Redirects to a 5-minute signed URL
│   │       ├── admin/forms/[id]/qr/route.ts      QR code as SVG or PNG
│   │       └── cron/cleanup/route.ts             Vercel Cron, protected by CRON_SECRET
│   │
│   ├── components/
│   │   ├── ui/                             shadcn/ui primitives (owned source, restyled with our tokens)
│   │   ├── layout/                         admin-shell, app-sidebar, nav-config, nav-main, top-bar, breadcrumbs, user-menu, page-header, preview-banner
│   │   ├── auth/                           auth-card
│   │   ├── data-table/                     data-table, toolbar, filter-bar, pagination, column-toggle
│   │   ├── feedback/                       empty-state, module-pending, error-state, notice, status-badge, skeletons, confirm-dialog
│   │   ├── charts/                         chart-card (with table-view twin), line, bar, meter, segmented-bar, kpi-tile
│   │   ├── form-builder/                   builder-shell, palette, canvas, question-card,
│   │   │   └── settings/                   one settings panel per question type + logic editor
│   │   └── form-renderer/                  form-renderer, site-picker, period-banner, review-dialog, receipt
│   │       └── fields/                     one field component per question type
│   │
│   ├── lib/                                Code that runs in both browser and server (pure, no secrets)
│   │   ├── forms/
│   │   │   ├── question-types/             Registry: index.ts + one module per type
│   │   │   ├── definition.ts               Zod schema of a form definition (builder ⇄ database)
│   │   │   ├── answers.ts                  buildAnswerSchema(definition) → Zod (browser and server)
│   │   │   ├── visibility.ts               Conditional-logic evaluator
│   │   │   ├── diff.ts                     Version change summary (added / removed / changed)
│   │   │   └── format.ts                   Answer → display text / export cell
│   │   ├── analytics/                      Simple and weighted aggregation (reference implementation)
│   │   ├── csv.ts                          CSV writer with formula-injection escaping
│   │   ├── dates.ts                        Timezone-aware formatting with Intl (no date library)
│   │   ├── safe-redirect.ts                Only /admin paths are accepted after sign-in
│   │   ├── validators/                     Shared Zod: auth, settings (slug from Phase 3; Site ID and phone from Phase 6)
│   │   └── utils.ts                        cn() and small helpers
│   │
│   ├── server/                             Server-only code: every file starts with `import 'server-only'`
│   │   ├── env.ts                          Environment variables validated with Zod at startup
│   │   ├── supabase/
│   │   │   ├── session-client.ts           Cookie-bound client for admins (RLS applies)
│   │   │   ├── public-rpc.ts               Secret-key client exposing only callPublicRpc(<allow-list>)
│   │   │   └── refresh-session.ts          Used by proxy.ts
│   │   ├── auth.ts                         getAdmin(), requireAdmin() (React cache per request)
│   │   ├── respondent-session.ts           HMAC-signed respondent cookie
│   │   ├── tokens.ts                       Random tokens, SHA-256, AES-256-GCM
│   │   ├── rate-limit.ts                   Key derivation (hashed IP, form, token)
│   │   ├── request-meta.ts                 IP, user agent, request ID
│   │   ├── audit.ts                        Named audit events
│   │   ├── queries/                        Admin read models: dashboard, forms, responses, sites, periods, analytics, audit
│   │   ├── actions/                        'use server' mutations: forms, versions, sites, respondents, periods, links, responses, settings
│   │   └── export/                         XLSX and CSV builders
│   │
│   ├── hooks/                              Client hooks: use-autosave, use-debounce, use-local-draft
│   └── types/
│       └── database.ts                     Generated by `supabase gen types` (never edited by hand)
│
├── supabase/
│   ├── config.jsonc                        Supabase CLI 3 configuration (local stack, auth settings)
│   ├── migrations/                         Timestamped SQL (see docs/02-database.md §10)
│   ├── seed.sql                            Development only
│   └── tests/                              pgTAP tests (run when a local stack is available)
│
├── tests/
│   ├── unit/                               Vitest: env, safe redirect, navigation, schemas (later: visibility, analytics, CSV, diff)
│   ├── db/                                 Vitest + PGlite: every migration applied offline; RLS matrix, grants, integrity, audit
│   ├── integration/                        Vitest against the dev Supabase project: race test, functions (Phase 5)
│   └── e2e/                                Playwright: admin and respondent smoke flows (mobile viewport)
│
├── .env.example                            Every variable, documented, no values
├── components.json                         shadcn configuration
├── eslint.config.mjs · next.config.ts · tsconfig.json · .prettierrc.json · .gitattributes
├── vitest.config.mts · playwright.config.ts (Phase 9)
├── vercel.json                             Cron schedule
└── README.md                               Install, environment, database, develop, deploy
```

---

## 2. Conventions

### Where code goes

| You need to… | Put it in | Rule |
|---|---|---|
| Read data for an admin page | `server/queries/<domain>.ts`, called from a Server Component | Every query runs through the session client, so RLS applies |
| Change data (admin) | `server/actions/<domain>.ts` | Every action calls `requireAdmin()`, parses its input with Zod, calls the database, writes an audit event, revalidates the page, and returns `{ ok: true, data }` or `{ ok: false, error }` |
| Serve the public form | `app/(public)/forms/[slug]/*` | Uses `callPublicRpc()` only; never `supabase.from()` |
| Add logic shared by browser and server | `lib/` | Pure code: no environment variables, no I/O |
| Add a UI building block | `components/<area>/` | Client Components only where interaction needs them |

### Adding a question type

1. Add the new value to the `question_type` enum in a migration.
2. Create `lib/forms/question-types/<type>.ts` with its config schema, answer schema, defaults, export formatter and numeric projection.
3. Create `components/form-renderer/fields/<type>.tsx`, the respondent field.
4. Create `components/form-builder/settings/<type>.tsx`, the inspector panel.
5. Register the type in `question-types/index.ts`. The builder palette, renderer, validation, exports and analytics pick it up automatically.

### Safety rails

- Files under `server/` import `server-only`, so the build fails if one is pulled into browser code.
- `public-rpc.ts` exposes a typed allow-list of the `public_*` functions and nothing else.
- Respondent pages import nothing from `components/form-builder`, `components/charts` or `server/queries`, which keeps the public bundle small and admin code out of it. A lint rule enforces this.
- `.env.local` is git-ignored. `.env.example` lists every variable without values.
- Generated database types are regenerated after each migration (`npm run db:types`).

### Naming

- Files and folders: `kebab-case`. React components: `PascalCase`. Hooks: `use-…` files exporting `useX`.
- Server actions are named as verbs: `publishVersion`, `importSites`, `revokeAccessLink`.
- Database objects: `snake_case`. Public functions are prefixed `public_`; private helpers live in the `private` schema.

---

## 3. Dependencies

| Purpose | Packages |
|---|---|
| Framework | `next`, `react`, `react-dom` |
| Styling and UI | `tailwindcss`, `@tailwindcss/turbopack` (Tailwind's Turbopack loader; no PostCSS), shadcn/ui (pulls in `radix-ui`, `class-variance-authority`, `cn`, `sonner`, and later `cmdk` and `react-day-picker` as components are added), `lucide-react` |
| Data | `@supabase/supabase-js`, `@supabase/ssr` |
| Forms and validation | `zod`, `react-hook-form`, `@hookform/resolvers` |
| Builder | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` |
| Tables and charts | `@tanstack/react-table`, `recharts` (+ `react-is`) |
| Files | `write-excel-file`, `read-excel-file`, `papaparse`, `qrcode` |
| Guard | `server-only` |
| Development | `typescript`, `@types/*`, `eslint`, `eslint-config-next`, `prettier`, `prettier-plugin-tailwindcss`, `vitest`, `@electric-sql/pglite` (offline database tests), `@playwright/test` (Phase 9), `supabase` (CLI) |

The following are deliberately **not** used:
- A global state library: the builder uses a reducer.
- A date library: `Intl` covers display, and Postgres does the period arithmetic.
- A Markdown library: information blocks use a small, safe subset written in-house.
- Redis: rate limiting runs in Postgres.
- An ORM: supabase-js, generated types and SQL functions are enough.
