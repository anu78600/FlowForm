# FormFlow: progress checklist

> Updated at the end of every phase. An item is ticked only when it works and has been verified, not when it has merely been written.
> `[x]` done and verified · `[~]` in progress · `[ ]` not started

**Last updated:** 8 Dec 2026 · **Current phase:** 0, awaiting your approval

---

## Phase 0: Architecture
- [x] Requirements analysis, gaps and assumptions ([01](01-architecture.md))
- [x] System architecture, key flows, design decisions, analytics method, security model ([01](01-architecture.md))
- [x] Database design, ERD, constraints, RLS model, functions, migration plan ([02](02-database.md))
- [x] Folder structure and conventions ([03](03-folder-structure.md))
- [x] Design system with measured colour tokens and wireframes ([04](04-design-system.md)), plus a visual preview ([design-preview.html](design-preview.html))
- [x] Development plan, credentials and decisions list ([05](05-development-plan.md))
- [ ] **Your approval and answers to the decisions list** ([05 §5](05-development-plan.md#5-decisions-needed-from-you))

## Phase 1: Foundation
- [ ] Next.js 16.5 scaffold, tooling, design tokens, base components
- [ ] Supabase dev project, with migrations 01–08 applied
- [ ] Generated database types
- [ ] Sign in, sign out, password reset
- [ ] MFA enrolment, challenge and the "Require MFA" switch
- [ ] `proxy.ts`, `requireAdmin()` and the super-admin bootstrap procedure
- [ ] Admin shell with every module (real empty states)
- [ ] Settings: organisation, regional, security
- [ ] Audit logging and a basic audit-log list
- [ ] RLS matrix tests pass
- [ ] Check that no secret key appears in client bundles
- [ ] GitHub repository and Vercel preview deployment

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
| 8 Dec 2026 | Architecture proposal v1 written | Awaiting approval |
| 8 Dec 2026 | Stack pinned: Next.js 16.5.1, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.5, Supabase JS 2.120.0 | Proposed |
| 8 Dec 2026 | Phase 3 and Phase 4 swapped (master data before the respondent experience) | Proposed |
