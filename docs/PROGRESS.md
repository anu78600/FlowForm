# FormFlow: progress checklist

> Updated at the end of every step. An item is ticked only when it works and has been verified, not when it has merely been written.
> `[x]` done and verified · `[~]` in progress · `[ ]` not started

**Last updated:** 9 Dec 2026 · **Current phase:** 3, Form builder (steps 1 to 6 of 8 done). Supabase is set up at the end (your decision), so screens that save open in preview mode until then, and saving is tested automatically against the real database rules.

The plan has 10 phases ([05](05-development-plan.md)). It replaces plan v1 of 8 Dec 2026, whose Phases 0 and 1 are now Phase 1 below.

---

## Phase 1: Foundation and secure admin access
Architecture (8 Dec 2026):
- [x] Requirements analysis, gaps and assumptions ([01](01-architecture.md))
- [x] System architecture, key flows, design decisions, analytics method, security model ([01](01-architecture.md))
- [x] Database design, ERD, constraints, RLS model, functions, migration plan ([02](02-database.md))
- [x] Folder structure and conventions ([03](03-folder-structure.md))
- [x] Design system v1 with measured colour tokens and wireframes ([04](04-design-system.md)), plus a visual preview ([design-preview.html](design-preview.html))
- [x] Development plan, credentials and decisions list ([05](05-development-plan.md))
- [x] **Your approval and answers to the decisions list** ([05 §6](05-development-plan.md#6-decisions-made)): approved; the 10 decisions use the recommended defaults (see the decision log)

Offline foundation (verified without credentials):
- [x] Next.js 16.5 scaffold, tooling (ESLint, Prettier, Vitest), design tokens, base components. Verified: `npm run check` passes, screens reviewed at desktop and phone sizes
- [x] Migrations 01–08 written and applied to an in-process PostgreSQL (PGlite): 170 database tests pass
- [x] RLS matrix tests pass (anon, signed-in non-admin, admin with and without MFA, service role)
- [x] Generated database types (offline generator; regenerate with `npm run db:types` after linking)
- [x] Admin shell with every module: sidebar (collapsible, phone slide-over), top bar, breadcrumbs, real empty states
- [x] `proxy.ts`: request IDs, session refresh, 503 for `/admin` in a production build without a database, preview mode only under `next dev`
- [x] Security headers (HSTS, nosniff, frame denial, referrer and permissions policies, baseline CSP)
- [x] Check that no secret key appears in client bundles (`npm run check:bundle`, also with fake secret values set)
- [x] GitHub repository (`anu78600/FlowForm`), pushed

Written and building; end-to-end verification needs the Supabase project:
- [~] Sign in, sign out, password reset (`/login`, `/login/forgot`, `/login/reset`, `/auth/confirm`)
- [~] `requireAdmin()` against real sessions, and the super-admin bootstrap procedure (the bootstrap function itself is tested in PGlite)
- [~] Settings: organisation, regional, security (form and validation done; saving needs the database)
- [~] Audit logging (triggers and functions tested in PGlite) and the basic audit-log list (shows real entries once connected)

Waiting for your Supabase project (set up at the end):
- [ ] Supabase dev project created, migrations pushed, super administrator created
- [ ] MFA enrolment, challenge and the "Require MFA" switch
- [ ] Vercel project with a preview deployment (whenever you're ready)

## Phase 2: New look and general-purpose product
- [x] 1. Design tokens and fonts, with every colour pair checked for WCAG AA contrast by script
- [x] 2. Components restyled (buttons, inputs, selects, cards, badges, tabs, tables, menus, dialogs, tooltips, toasts)
- [x] 3. App shell: dark sidebar, new navigation groups, translucent top bar, ⌘K command palette
- [x] 4. Overview and empty states
- [x] 5. Sign-in, settings, People & access, audit log
- [x] 6. General-purpose wording, design-system doc v2 ([04](04-design-system.md)), a skip link, screenshots, all checks pass
- [x] 7. Version log (your request): every version and what changed, in the app under System, with links to the code changes on GitHub

## Phase 3: Form builder
Built in eight steps. Saving is tested against the real migrations in PGlite; clicking through saved forms waits for Supabase.
- [x] 1. Form model: the 16 question types with their rules and settings, question keys and link names, answer checks for every type, publish checks and the change summary. 85 new unit tests pass
- [x] 2. Migration 09: create a form, autosave with conflict detection, new draft from the live version, publish, duplicate and status changes. 24 database tests pass, including the acceptance tests: a published version can't change (even through direct table access), a stale autosave is refused, a form can't have two drafts
- [x] 3. Server actions: create a form, autosave, open a draft of a live form, publish, duplicate and change status, each checking the session, validating its input with the form model and giving plain messages (and a preview-mode message without a database). Publishing runs the builder's own checks on the draft as saved. A new database function loads a version for the builder; stored settings the model can't read are reset and named rather than blocking the form. Audit entries come from the database triggers tested in step 2. 51 new tests pass, 25 of them for the actions with the session and database faked
- [x] 4. Forms list: status tabs with counts, search by title or link name, category filter, four sort orders, pages of 25, and each form's menu (open, duplicate, unpublish, close, reopen, publish again, archive, restore), with a confirmation for each status change. Create a form: title, a link name that follows the title until edited, category and description. A form's page: status notices, key figures and every version with its change note. Migration 10 adds the two database reads behind them. 26 new tests pass. The status menu offers exactly the changes the database allows, which a database test checks. In preview mode these screens say plainly that nothing is stored; with sample rows, the list and the form page were checked at desktop, tablet and phone sizes
- [x] 5. Builder: question types on the left, the form in the middle and the selected question's settings on the right; on smaller screens the types are in a menu and the settings open in a sheet. Settings for all 16 types, an options editor that takes a pasted list, moving questions up and down, deleting with undo, and saving a moment after each change. Saving stops with a message rather than overwrite a newer save from another tab. What stops a save shows in red where it is; what only stops publishing is listed in amber. Without a database, "Try the builder" offers everything except saving, and says so. 28 new tests pass; checked in a browser at desktop, laptop, tablet and phone sizes, including where keyboard focus goes after each change
- [x] 6. Builder: drag and drop with a mouse, a finger on a card's move handle, or the keyboard, with each position read out to screen readers; question types dragged from the list onto the form, to just where they go. Duplicate (a section brings its questions), sections that fold, and undo and redo for every change (up to 100 steps, typing in one box counting as one). Shortcuts on the cards and in the builder, listed under ?. When another tab saved first, saving pauses and a dialog lists what differs and keeps the version you choose. A form near the 1,000 KB a save holds says so; one over it can't be saved and says what to shorten. 32 new tests pass. Checked in a browser at desktop, tablet and phone sizes (touch included), and with a 220-question form, where typing stays quick. The save-conflict screens were checked with the server's replies stubbed for the test; the two-tab check with a real database is below
- [ ] 7. Form renderer for all 16 types, and the preview in desktop and phone frames
- [ ] 8. Versions (publish with a change summary, history, read-only old versions), duplicate, unpublish, close, reopen, archive and restore; docs and screenshots

Live checks once Supabase is connected:
- [ ] Build a form with all 16 types and reorder it by mouse and by keyboard; it persists after a reload
- [ ] Edit a form in two tabs: each change saves on its own ("Saved" in the bar). When the other tab saved first, saving pauses, "Compare and choose" lists what differs, and either choice saves and carries on
- [ ] A form near the size limit saves; past it, saving stops with the message rather than a server error
- [ ] Publish v1; editing creates a v2 draft while v1 stays live; duplicate the form
- [ ] Create a form, find it by search, category and status tab, then close, reopen, archive, restore and duplicate it from its menu

## Phase 4: Question types, logic and form design
- [ ] 10 more question types: linear scale, NPS, matrix, ranking, slider, picture choice, signature, location, website link, hidden field
- [ ] "Other (please specify)" option
- [ ] Conditional logic (show and hide, branching), with evaluator tests
- [ ] Three formats: classic, step by step, one question at a time
- [ ] Form design (colours, font, logo, cover, background), welcome and thank-you screens
- [ ] Template gallery and "save as template"

## Phase 5: Sharing and collecting responses
- [ ] Public form page: every question type, every format, the form's design; mobile-first
- [ ] Page states and collection settings (dates, limit, access code, anonymous responses)
- [ ] Submission engine: server validation, idempotency, rate limits, reference numbers, one report per site per period
- [ ] File, photo and signature uploads (signed URLs, downscaling, retry, cleanup)
- [ ] Share panel: link, QR code, native and WhatsApp share, embed code, poster
- [ ] Pre-filled answers and hidden fields from the link
- [ ] Optional Turnstile spam protection
- [ ] Race test (20 parallel submissions, 1 accepted), idempotency, tampering and rate-limit tests pass

## Phase 6: People, personal links and recurring reports
- [ ] People: list, add, edit, deactivate, import
- [ ] Personal links: create (single and bulk), WhatsApp export, revoke, replace, last used
- [ ] Sites: list, filters, add and edit, deactivate with history, import with preview, export
- [ ] Site assignments, with transfers and history
- [ ] Reporting cycles and period generator; extend, close early, cancel
- [ ] Recurring-report form settings and the eligible-site picker
- [ ] Missing reports per period, with "Copy reminder"
- [ ] Your sites and people imported

## Phase 7: Responses and exports
- [ ] Responses inbox and per-form responses: search, filters, sorting, pagination, columns
- [ ] Response detail with its original version, files, revisions, review status, notes
- [ ] Corrections (edit, move site, return for correction, void) and bulk actions
- [ ] Excel and CSV exports (injection-safe, merged across versions); print a response

## Phase 8: Analytics and dashboards
- [ ] Per-form summary with a chart for every question type, including NPS and matrix
- [ ] Filter row and drill-down to responses
- [ ] Live overview dashboard
- [ ] Recurring-report dashboard: completion, progress (simple and weighted), sites, people, issues
- [ ] Table view and CSV for every chart
- [ ] SQL analytics match the reference implementation

## Phase 9: Automation, alerts and admin tools
- [ ] Scheduled jobs: future periods, audit retention, summaries
- [ ] Email alerts and summaries (optional)
- [ ] Audit-log viewer: filters, before-and-after view, export
- [ ] Workspace branding defaults
- [ ] Dark mode (optional)
- [ ] GitHub Actions: checks and the Playwright end-to-end suite on every push

## Phase 10: Security, performance and go-live
- [ ] Full permission test suite against a production-like project
- [ ] Security review: headers, CSP, dependency audit, secret scanning, rate limits
- [ ] Accessibility and performance pass
- [ ] Monitoring and structured logs
- [ ] Backups and restore drill
- [ ] Production Supabase (Pro) and Vercel with your domain
- [ ] Runbook, user guide and final README

---

## Later (not scheduled)
- Quiz mode with scores
- Calculated fields and answer piping
- Multi-language forms and a Hindi interface
- Webhooks and integrations (Google Sheets, Slack)
- Automatic reminders by email, SMS or WhatsApp
- Save and continue on another device; form views and drop-off rates
- Offline-first app (PWA)
- Respondent portal (one link for all forms)
- More administrator roles and team members
- Previous-value comparison for respondents

## Decision log
| Date | Decision | Status |
|---|---|---|
| 8 Dec 2026 | Architecture proposal v1 written | Approved |
| 8 Dec 2026 | Stack installed: Next.js 16.5.1, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.3, supabase-js 2.120.0, @supabase/ssr 0.12.7, Zod 4.6.7 | Done |
| 8 Dec 2026 | Phase 3 and Phase 4 swapped (master data before the respondent experience) | Superseded by plan v2 (9 Dec 2026) |
| 8 Dec 2026 | Proposal approved ("first you design the app"). Supabase, Vercel and GitHub are set up by you later, so Phase 1 is split into 1a (offline) and 1b (Connect Supabase) | Agreed |
| 8 Dec 2026 | Decisions 1–10 use the recommended defaults: restricted personal links; cumulative % progress; contract-value weights; Monday–Sunday weeks, due Sunday 23:59, late until Tuesday 12:00; Asia/Kolkata, en-IN, +91; links shared by WhatsApp export; English interface; Supabase Pro and Vercel Pro for production; TOTP MFA; dark mode deferred | Assumed, change any time |
| 8 Dec 2026 | Database tests run offline on PGlite (no Docker or Supabase project needed) | Done |
| 8 Dec 2026 | Code lives at github.com/anu78600/FlowForm; changes are committed and pushed to `main` automatically | Agreed |
| 9 Dec 2026 | Scope widened: FormFlow is a general-purpose form and survey platform (any survey, any question type, several formats). Construction site reporting stays as one use case and a template | Agreed (your request) |
| 9 Dec 2026 | Development plan v2: 10 phases, each split into small steps that are committed and pushed as they pass their checks | Agreed (your request) |
| 9 Dec 2026 | The interface is redesigned in Phase 2 (indigo brand colour, ink-dark sidebar, Plus Jakarta Sans), with every colour pair checked for contrast | Built: design system v2, "Iris & Ink" ([04](04-design-system.md)). Waiting for your review |
| 9 Dec 2026 | General forms first (sharing and responses in Phase 5), then recurring site reporting (Phase 6), on one submission engine | Proposed, change any time |
| 9 Dec 2026 | Question types grow from 16 to 26 in Phase 4 | Proposed, change any time |
| 9 Dec 2026 | An in-app Version log lists every version and what changed. Versions are numbered 0.phase.step until go-live (1.0.0), and each is tagged on GitHub | Version log: your request. Numbering: proposed, change any time |
| 9 Dec 2026 | Supabase is set up at the end of the project. Until then, screens that save open in preview mode without storing anything, and saving is tested automatically against the real database rules | Agreed (your decision) |
| 9 Dec 2026 | Form limits: up to 250 questions in a form and 250 options in a question; short answers up to 500 characters and long ones up to 5,000; ratings on a 3- to 10-point scale; up to 10 files per upload question, 10 MB each | Proposed, change any time |
| 9 Dec 2026 | A draft saves even when unfinished. Publishing also needs: a question people can answer, at least 2 options on single-choice and dropdown questions, no empty sections, and limits that agree (a minimum no higher than its maximum) | Proposed, change any time |
| 9 Dec 2026 | The forms list shows 25 forms a page, most recently edited first. Archived forms appear only in their own tab | Proposed, change any time |
| 9 Dec 2026 | The builder saves on its own a moment after each change; there's no Save button. Deleting a question doesn't ask first: the message that follows has Undo, and so does a type change that drops a question's options | Proposed, change any time |
| 9 Dec 2026 | A new question goes after the selected one; "Add question" at the end of the list adds it last | Proposed, change any time |
| 9 Dec 2026 | A section moves with its questions, by dragging or with its arrows, and only among sections. Deleting a section keeps its questions where they were | Proposed, change any time |
| 9 Dec 2026 | Undo and redo cover every change to the form, up to the last 100; typing in one box undoes as one step. In a text box, Ctrl+Z undoes the typing first | Proposed, change any time |
| 9 Dec 2026 | With a mouse the whole card can be dragged; on a touch screen only its move handle, so the page still scrolls under a finger | Proposed, change any time |
| 9 Dec 2026 | What was dropped or moved is selected. Folding a section never hides the selected question: the section is selected instead | Proposed, change any time |
| 9 Dec 2026 | A form's content can take up to 1,000 KB, which fits in one save request (the server's limit is 1 MB). A notice appears from 800 KB | Proposed, change any time |
| 9 Dec 2026 | When another tab or device saved the draft first, saving pauses until you choose which version to keep, after seeing what differs | Proposed, change any time |
