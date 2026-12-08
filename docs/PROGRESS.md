# FormFlow: progress checklist

> Updated at the end of every phase. An item is ticked only when it works and has been verified, not when it has merely been written.
> `[x]` done and verified · `[~]` in progress · `[ ]` not started

**Last updated:** 8 Dec 2026 · **Current phase:** 1. Step 1a (offline foundation) is done; step 1b starts when the Supabase project exists.

---

## Phase 0: Architecture
- [x] Requirements analysis, gaps and assumptions ([01](01-architecture.md))
- [x] System architecture, key flows, design decisions, analytics method, security model ([01](01-architecture.md))
- [x] Database design, ERD, constraints, RLS model, functions, migration plan ([02](02-database.md))
- [x] Folder structure and conventions ([03](03-folder-structure.md))
- [x] Design system with measured colour tokens and wireframes ([04](04-design-system.md)), plus a visual preview ([design-preview.html](design-preview.html))
- [x] Development plan, credentials and decisions list ([05](05-development-plan.md))
- [x] **Your approval and answers to the decisions list** ([05 §5](05-development-plan.md#5-decisions-needed-from-you)): approved; the 10 decisions use the recommended defaults (see the decision log)

## Phase 1: Foundation
Step 1a, offline foundation (verified without credentials):
- [x] Next.js 16.5 scaffold, tooling (ESLint, Prettier, Vitest), design tokens, base components. Verified: `npm run check` passes, screens reviewed at desktop and phone sizes
- [x] Migrations 01–08 written and applied to an in-process PostgreSQL (PGlite): 170 database tests pass
- [x] RLS matrix tests pass (anon, signed-in non-admin, admin with and without MFA, service role)
- [x] Generated database types (offline generator; regenerate with `npm run db:types` after linking)
- [x] Admin shell with every module: sidebar (collapsible, phone slide-over), top bar, breadcrumbs, real empty states
- [x] `proxy.ts`: request IDs, session refresh, 503 for `/admin` in a production build without a database, preview mode only under `next dev`
- [x] Security headers (HSTS, nosniff, frame denial, referrer and permissions policies, baseline CSP)
- [x] Check that no secret key appears in client bundles (`npm run check:bundle`, also with fake secret values set)
- [x] GitHub repository (`anu78600/FlowForm`), pushed

Written and building; end-to-end verification needs the Supabase project (step 1b):
- [~] Sign in, sign out, password reset (`/login`, `/login/forgot`, `/login/reset`, `/auth/confirm`)
- [~] `requireAdmin()` against real sessions, and the super-admin bootstrap procedure (the bootstrap function itself is tested in PGlite)
- [~] Settings: organisation, regional, security (form and validation done; saving needs the database)
- [~] Audit logging (triggers and functions tested in PGlite) and the basic audit-log list (shows real entries once connected)

Step 1b, Connect Supabase:
- [ ] Supabase dev project created, migrations pushed, super administrator created
- [ ] MFA enrolment, challenge and the "Require MFA" switch
- [ ] Vercel project with a preview deployment

## Phase 2: Form builder
- [ ] Question-type registry (16 types)
- [ ] Forms list, create form, form overview
- [ ] Builder: palette, drag-and-drop canvas (mouse, touch, keyboard), inspector
- [ ] Validation rules and conditional-logic editor
- [ ] Autosave with conflict detection
- [ ] Preview using the real renderer
- [ ] Versioning: draft from live, publish with change summary, versions list
- [ ] Duplicate, unpublish, close and reopen, archive and restore
- [ ] Immutability and stale-revision integration tests pass

## Phase 3: Sites, in-charges and reporting periods
- [ ] Sites: list, filters, add and edit, deactivate with history, export
- [ ] CSV/XLSX import with preview and validation
- [ ] In-charges and site assignments (multi-site, transfers with history)
- [ ] Reporting cycles and period generator; extend, close early, cancel
- [ ] Form settings: cycle, one report per site per period, site scope, analytics configuration
- [ ] Your 260 sites imported

## Phase 4: Respondent experience and submission engine
- [ ] Dynamic renderer (16 types), mobile-first, conditional logic, shared validation
- [ ] Page states (not open, closed, no period, all sites done)
- [ ] Access: public, access code, restricted personal links (issue, export, revoke, rotate)
- [ ] Eligible-site picker with refresh
- [ ] File uploads with downscaling, retry and cleanup
- [ ] `public_submit_response`: atomic, unique rule, idempotency, late flag, rate limits
- [ ] Review dialog, confirmation page, "another site"
- [ ] Share card: link, native share, QR code, printable poster
- [ ] Race test (20 parallel submissions, 1 accepted) passes
- [ ] Tampering, rate-limit and revocation tests pass

## Phase 5: Response management and exports
- [ ] Responses table: search, filters, sorting, pagination, filters kept in the URL
- [ ] Response detail with its original version, files, revisions, review status
- [ ] Corrections: edit, move site, return for correction, void
- [ ] CSV and XLSX exports (injection-safe, merged across versions)

## Phase 6: Dashboard and analytics
- [ ] Overview dashboard from real data
- [ ] Analytics: completion, progress (simple and weighted), sites, in-charges, trends, issues
- [ ] Table views and CSV for every chart
- [ ] SQL analytics match the reference implementation

## Phase 7: Hardening and go-live
- [ ] Full permission test suite against a production-like project
- [ ] Security headers, CSP, dependency audit, secret scanning
- [ ] Backups and restore drill
- [ ] Performance and accessibility pass
- [ ] Production Supabase (Pro) and Vercel with your custom domain
- [ ] CI with Playwright smoke tests
- [ ] Runbook and final README

---

## Backlog (not scheduled)
- Automatic reminders by email, SMS or WhatsApp
- Offline-first app (PWA)
- Respondent portal (one link for all forms)
- More administrator roles
- Hindi interface
- "Other (please specify)" option
- Previous-week comparison for respondents

## Decision log
| Date | Decision | Status |
|---|---|---|
| 8 Dec 2026 | Architecture proposal v1 written | Approved |
| 8 Dec 2026 | Stack installed: Next.js 16.5.1, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.3, supabase-js 2.120.0, @supabase/ssr 0.12.7, Zod 4.6.7 | Done |
| 8 Dec 2026 | Phase 3 and Phase 4 swapped (master data before the respondent experience) | Agreed |
| 8 Dec 2026 | Proposal approved ("first you design the app"). Supabase, Vercel and GitHub are set up by you later, so Phase 1 is split into 1a (offline) and 1b (Connect Supabase) | Agreed |
| 8 Dec 2026 | Decisions 1–10 use the recommended defaults: restricted personal links; cumulative % progress; contract-value weights; Monday–Sunday weeks, due Sunday 23:59, late until Tuesday 12:00; Asia/Kolkata, en-IN, +91; links shared by WhatsApp export; English interface; Supabase Pro and Vercel Pro for production; TOTP MFA; dark mode deferred | Assumed, change any time |
| 8 Dec 2026 | Database tests run offline on PGlite (no Docker or Supabase project needed) | Done |
| 8 Dec 2026 | Code lives at github.com/anu78600/FlowForm; changes are committed and pushed to `main` automatically | Agreed |
