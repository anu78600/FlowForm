# FormFlow: development plan

> **Status:** proposal for approval · v1 · 8 Dec 2026
> **Related:** [Architecture](01-architecture.md) · [Database](02-database.md) · [Folder structure](03-folder-structure.md) · [Design system](04-design-system.md) · [Progress checklist](PROGRESS.md)

---

## 1. How each phase runs

1. **Plan.** A short note listing the files, migrations and decisions in the phase.
2. **Build.** Migrations, then server code, then UI.
3. **Verify.** Type check, lint, unit and integration tests, production build, and a manual walkthrough. You get the actual test output, not a summary claim.
4. **Hand over.** What changed, setup steps, how to try it, known limitations, and an updated `PROGRESS.md`.
5. **Approve.** You review before the next phase starts.

### Definition of done (applies to every feature)

- Works end to end against the real database, with no mock or hardcoded data in components.
- Input is validated and authorisation is checked on the server, and the RLS behaviour is covered by a test.
- Every change to data is audit-logged.
- Has loading, empty and error states; is keyboard accessible and responsive.
- Type check, lint, tests and build all pass.
- Setup or behaviour changes are documented in the README or these docs.

---

## 2. Phases

The suggested roadmap is kept, with **one swap**: sites, in-charges and periods (originally Phase 4) now come before the respondent experience (originally Phase 3). The submission pipeline can then be built once, with site eligibility and duplicate prevention included from the start. Deployment also starts in Phase 1, not Phase 7, so every phase is tested on real infrastructure.

### Phase 0: Architecture (this proposal)

Delivered: docs 01–05 and the progress checklist. **Waiting for your approval and the answers in §5.**

### Phase 1: Foundation

**Goal:** a secure, deployed skeleton you can sign in to.

- Scaffold: Next.js 16.5 (TypeScript 5.9, Tailwind CSS 4, ESLint, `src/`, App Router), shadcn/ui, the Inter font, the design tokens from doc 04, base components, Prettier, Vitest, environment-variable validation, `.env.example`, README v1.
- Database:
  - A guide to setting up the dev Supabase project; the Supabase CLI as a dev dependency.
  - **Migrations 01–08:** every table, constraint, trigger, RLS policy, grant and storage bucket.
  - Generated TypeScript types, and seed data for development only.
- Authentication: sign in, sign out, password reset, `proxy.ts`, `requireAdmin()`, the super-admin bootstrap procedure, TOTP MFA enrolment and challenge, and a "Require MFA" switch.
- Admin shell: collapsible sidebar with every module, top bar, page header. Every module page exists with a real empty state.
- Settings: organisation, regional (timezone, locale, phone country code) and security (MFA).
- Audit: trigger-based row auditing, sign-in events and a basic audit-log list.
- Delivery: GitHub repository and a Vercel project with preview and production environments.

**Delivery in two steps.** The Supabase project, GitHub repository and Vercel project belong to you, so Phase 1 is delivered in two steps:
- **1a: Offline foundation** *(done 8 Dec 2026)*. Everything that can be built and verified without credentials: the scaffold, migrations 01–08 (tested offline on PGlite, an in-process PostgreSQL), the admin shell with every module, the sign-in, sign-out and password-reset code, settings, the audit-log list, the secret-bundle check and the README. In `next dev` without a database the admin area runs in a read-only **preview mode**; a production build without a database refuses `/admin` with a 503. The code is on GitHub (`anu78600/FlowForm`).
- **1b: Connect Supabase.** Create the dev project, push the migrations, create the super administrator, and verify sign-in, sign-out, password reset and audit entries end to end. Then build and verify TOTP enrolment and challenge, enable the "Require MFA" switch, and connect Vercel for preview deployments.

**Acceptance tests**
- [x] An automated RLS matrix shows that `anon` can't read or write any table or call any function, a signed-in non-admin sees nothing, and an administrator sees everything. *(PGlite, `npm run test:db`; repeated against the real project in step 1b.)*
- [x] An automated check of the build output confirms the secret key is in no client bundle. *(`npm run check:bundle`, also run with fake secret values set.)*
- [ ] Signed-out users and non-admins are redirected away from `/admin` and receive no data.
- [ ] Administrator sign-in works with and without MFA, and appears in the audit log.
- [ ] Build, type check, lint and tests pass, and the preview deployment is live on Vercel.

### Phase 2: Form builder

**Goal:** create, version and preview any questionnaire without changing code.

- Question-type registry with all 16 types: config and answer schemas, defaults and formatters.
- Forms list with search and filters by status and category. Create a form (title, auto-generated slug, category). A form overview page with status, versions and share placeholder.
- Builder:
  - Palette, and a canvas with drag-and-drop by mouse, touch and keyboard.
  - Inspector with Settings, Validation, Logic and Analytics tabs, including a conditional-logic editor.
  - Autosave with conflict detection; undo and redo as a stretch goal.
- Preview with the real renderer, in desktop and phone frames.
- Versioning: create a draft from the live version, a publish dialog with change summary, a versions list and a read-only view of old versions.
- Form actions: duplicate, unpublish, close and reopen, archive and restore, cover image upload.
- Migration 09: `save_form_draft`, `create_draft_version`, `publish_form_version`, `duplicate_form`, `set_form_status`.

**Acceptance tests**
- [ ] Unit tests: the definition schema; the answer-schema builder for every type; the logic evaluator, including rejection of conditions that refer to later questions; the change summary.
- [ ] Integration tests: published versions can't be changed, even through direct API calls; a stale autosave revision is rejected; a form can't have two drafts.
- [ ] Build a form using all 16 types and reorder it by mouse and by keyboard. After a reload it persists. Publish v1; editing creates a v2 draft while v1 stays live. Duplicate the form.

### Phase 3: Sites, in-charges and reporting periods

**Goal:** the master data that weekly reporting depends on.

- Sites:
  - A table with search and filters (status, region, in-charge); add, edit, deactivate and reactivate, with history kept; a weight attribute; CSV and XLSX export.
  - **Import:** upload CSV or XLSX, map columns, preview every row as new, updated or error, then commit in one transaction and see a summary. A downloadable template.
- In-charges:
  - List, add, edit, deactivate; assign multiple sites.
  - Transfer a site to a new in-charge from a chosen date, with history kept.
- Reporting cycles and periods:
  - Create a cycle and **generate periods**, for example 52 weeks of Monday to Sunday, opening Monday 00:00, deadline Sunday 23:59, optional late window.
  - Edit, extend a deadline, close early, cancel; state badges.
- Form settings:
  - Link a cycle; turn on "one report per site per period"; site scope (all active sites, or selected sites).
  - Analytics: choose the progress and issues questions and the aggregation method.
- Migration 10: `import_sites`, `generate_reporting_periods`.

**Acceptance tests**
- [ ] Import is tested with duplicate Site IDs in the file, unknown columns and invalid phone numbers, and importing again updates existing sites rather than duplicating them.
- [ ] Overlapping periods are rejected, two in-charges for one site on the same date are rejected, and deactivating a site keeps its history.
- [ ] **Your 260 sites import from Excel**, in-charges are assigned, weekly periods are generated, and Week 1 shows as open.

### Phase 4: Respondent experience and submission engine

**Goal:** in-charges submit weekly reports from their phones, and duplicates are impossible.

- Public page `/forms/[slug]`:
  - The renderer for all 16 types, built from the live version; mobile-first layout; conditional logic; validation with the shared schema.
  - Answers autosaved on the phone; a review-and-confirm dialog; a confirmation page with the reference number; "Submit report for another site".
- Page states: not yet open, closed, archived, no open period, and "All your sites have reported for Week 1".
- Access:
  - Public; optional access code.
  - **Restricted personal links:** generate per in-charge or in bulk, copy, export the list for WhatsApp or email, revoke, rotate, and see when each was last used.
- Site picker: lists only eligible sites, refreshed when opened and after each submission.
- File uploads: signed URLs, image downscaling, progress and retry, and a cleanup job.
- **Submission engine:** `public_submit_response` is atomic and uses the unique constraint, idempotency, the late flag, rate limits and audit logging. Errors are mapped to plain-language messages.
- Share card: copy the link, native share on phones, a QR code as SVG or PNG, and a printable A4 poster.
- Migration 11: public functions and the rate limiter.

**Acceptance tests**
- [ ] **Race test:** 20 simultaneous submissions for the same site and period result in exactly 1 accepted and 19 `SITE_ALREADY_SUBMITTED`.
- [ ] A retried submission returns the same reference number, and the same site is accepted again in the next period.
- [ ] Tampering is rejected:
  - A restricted respondent submitting for a site not assigned to them gets `SITE_NOT_ELIGIBLE`.
  - Answers to hidden questions are dropped.
  - Invalid answers are rejected by the server even if the browser check is bypassed.
- [ ] Rate limits trigger, and a revoked link stops working immediately.
- [ ] End-to-end test on a phone-sized screen: Rahul submits A1, A2, A3 and A4 separately; trying A1 again shows the clear duplicate message; in Week 2, A1 is accepted.

### Phase 5: Response management and exports

**Goal:** find, review, correct and export any response.

- Responses table across all forms:
  - Search by Site ID, respondent or reference.
  - Filters: form, version, period, date range, status, late, region, in-charge.
  - Sort by date or progress; server-side pagination; filters kept in the URL so they can be shared and survive the back button.
- A per-form responses page, with that form's questions available as columns.
- Response detail: shown with its original version, files with signed links and image previews, revision history, review status (reviewed or flagged) and notes.
- Corrections: edit answers with a required reason and the old values kept; move a report to the correct site; **return it for correction** on restricted forms, so the in-charge sees it reopened with the previous answers; void.
- Exports:
  - **CSV** with a UTF-8 BOM and formula-injection escaping.
  - **XLSX** with a frozen header, typed cells and column widths. One column per question key across versions, plus a version column.
  - Exports follow the current filters; sites can be exported too; every export is audit-logged.
- Migration 12: correction, move and status functions.

**Acceptance tests**
- [ ] Exporting a form that has v1, v2 and v3 puts each question key in a single column.
- [ ] Formula-injection test cases are escaped, and combined filters return the right rows.
- [ ] Corrections keep their history, and voiding a report keeps the site slot occupied.

### Phase 6: Dashboard and analytics

**Goal:** answers at a glance, calculated correctly.

- Overview: the current period card (completion, pending, late, deadline), six KPI tiles, completion trend, progress distribution, recent submissions and recent activity. Everything comes from the database and has an empty state.
- Analytics page:
  - One filter row: form, period range, region, in-charge. Summary tiles.
  - Completion and progress trends, on separate charts.
  - A site-by-site progress table with meters, plus the lowest 10 sites.
  - A meter list per in-charge, with their pending sites.
  - Issues as ranked bars, with the latest notes.
  - Every chart has a table view and a CSV download.
- Simple or weighted aggregation, configurable per form, with coverage always shown and stale values flagged.
- *(Optional)* A pending list per in-charge with "Copy reminder", producing text ready to paste into WhatsApp.
- Migration 13: analytics functions.

**Acceptance tests**
- [ ] The SQL analytics match a TypeScript reference implementation on fixed test datasets. The datasets cover simple and weighted averages, missing weights, sites that didn't report, deactivated sites, and an in-charge change partway through a period.

### Phase 7: Security hardening, quality and go-live

**Goal:** ready for production.

- Run the full permission test suite against a production-like project, and review every policy, function grant and storage rule.
- Security headers and CSP; dependency audit; GitHub secret scanning; tuning of rate limits; Cloudflare Turnstile for public-mode forms (optional).
- Audit-log viewer polish (filters, before-and-after view) and a retention setting.
- Error monitoring (optional Sentry) and structured logging.
- Backups: Supabase Pro daily backups, a decision on point-in-time recovery, a scheduled logical dump, and a **documented restore drill**.
- Performance (mobile Lighthouse on the respondent form) and accessibility (axe, keyboard, screen reader).
- Dark mode (optional).
- Production setup: a Supabase Pro project; Vercel production with your custom domain; environment variables; MFA enforced; sign-ups disabled; SMTP for password-reset emails.
- A Playwright smoke suite running in GitHub Actions on every pull request.
- A runbook: weekly operations (generating periods, following up pending sites), incident steps, and administrator recovery.

**Acceptance:** the production checklist is complete, the restore drill has been done, and you sign off.

> **Earliest real use:** weekly reporting can go live once Phase 4 is deployed to production. Phases 5–7 then add management, insight and hardening around a system that is already collecting data. If you want that, the production setup steps can be brought forward from Phase 7 to the end of Phase 4.

---

## 3. Credentials and accounts

**Never paste secret keys into the chat.** You put them into `.env.local` (which git ignores) and into Vercel; I only refer to the variable names.

| What | Needed in | Where to get it | Where it goes |
|---|---|---|---|
| Supabase dev project: project URL, publishable key, secret key | Phase 1 | supabase.com → New project. Then **Project Settings → API Keys** for the keys and **Data API** for the URL. | `.env.local` and Vercel environment variables |
| Database password and a personal access token (for the CLI) | Phase 1 | The password is set when you create the project and can be reset under **Database settings**. The token comes from **Account → Access Tokens**. | Your terminal session only, for `supabase link` and `supabase db push` |
| GitHub repository (empty, private) | Phase 1 | github.com → New repository, under a company account | Added as the git remote |
| Vercel account linked to GitHub | Phase 1 | vercel.com → Add New → Project → import the repository | Vercel |
| App secrets: `RESPONDENT_SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET` | Phase 1 | Generated on your machine with a one-line command I'll provide | `.env.local` and Vercel |
| Your site list (Excel or CSV) | Phase 3 | You | Imported through the app |
| Supabase production project (Pro plan) | Phase 7, or the end of Phase 4 | supabase.com | Vercel production environment |
| Custom domain DNS | Phase 7 | Your domain provider | Vercel |
| SMTP provider (optional) | Phase 7 | Company mail server, Resend or Amazon SES | Supabase Auth settings |
| Cloudflare Turnstile keys (optional) | Phase 7 | Cloudflare dashboard | Vercel |

### Environment variables (`.env.example`)

```bash
# Supabase: server-side only. Nothing in the browser talks to Supabase directly.
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...            # bypasses RLS: server only, never NEXT_PUBLIC_

# Application
APP_URL=http://localhost:3000                # base for share links and QR codes
RESPONDENT_SESSION_SECRET=                   # 32+ random bytes, base64
TOKEN_ENCRYPTION_KEY=                        # exactly 32 random bytes, base64 (AES-256-GCM)
CRON_SECRET=                                 # random string; Vercel Cron sends it as a bearer token
```

---

## 4. Testing strategy

| Level | Tool | What it covers | Runs against |
|---|---|---|---|
| Unit | Vitest | Schemas, the answer-schema builder, the logic evaluator, analytics maths, CSV escaping, the change summary | Nothing external |
| Integration and security | Vitest + supabase-js | The RLS matrix for `anon`, signed-in non-admins and administrators; function grants; constraints; the race test; idempotency | **The dev Supabase project** (never production). A local stack works too if Docker is installed. |
| End-to-end | Playwright | Administrator: build, publish, export. Respondent: submit on a phone-sized screen, duplicate rejection. Includes axe accessibility checks. | Local build or Vercel preview |
| Continuous integration | GitHub Actions | Type check, lint, unit tests and build on every pull request; integration and end-to-end tests from Phase 7 | GitHub |

Docker isn't installed on this machine. It isn't required, but installing Docker Desktop later lets the whole stack run locally (`supabase start`), which makes integration tests faster and fully isolated.

---

## 5. Decisions needed from you

Reply **"approve with defaults"** to accept every recommendation, or answer only the ones you want to change.

| # | Question | Recommendation (the default) |
|---|---|---|
| 1 | Access mode for the weekly construction report | **Restricted, with personal links.** Each in-charge sees only their own sites and every report is attributed. |
| 2 | What does the progress question record? | **Cumulative % complete** of the site (0–100) |
| 3 | Basis for the weighted average | **Contract value** per site. Alternatively, start with the simple average only and add weights later. |
| 4 | Reporting week and deadlines | **Monday to Sunday**; opens Monday 00:00; deadline Sunday 23:59; late reports accepted until Tuesday 12:00 |
| 5 | Timezone, locale and phone code | **Asia/Kolkata, en-IN, +91** |
| 6 | How in-charges receive their links | **WhatsApp:** an export of name, phone and link, plus a ready-to-send message |
| 7 | Respondent interface language | **English now**; Hindi later if needed |
| 8 | Hosting plans | **Supabase Pro + Vercel Pro** for production (about US$45+ a month); Supabase Free for development |
| 9 | Administrator MFA | **Enforce TOTP** on your account, with two authenticators enrolled |
| 10 | Dark mode | Postpone to Phase 7 (optional) |

---

## 6. Risks

| Risk | Mitigation |
|---|---|
| A report is submitted for the wrong site | Restricted mode; a review dialog showing the site and period in large type; "move to correct site" for the administrator |
| Poor connectivity at sites | Autosave, safe retries, image downscaling, an offline banner |
| Only one administrator (key-person risk) | MFA with two authenticators; company-owned Supabase, Vercel and GitHub accounts; a documented recovery procedure |
| Scope growth | Phase gates with acceptance tests; new ideas go to the backlog in `PROGRESS.md` |
| Next.js or Supabase changes break something | Pinned versions, Dependabot pull requests, tests in CI |
| Data-entry mistakes (450 instead of 45) | Range validation (0–100). A "lower than last week" warning is in the backlog. |

## 7. Out of scope for now (backlog)

- Automatic email, SMS or WhatsApp reminders (Phase 6 has a manual "copy reminder")
- An offline-first app (PWA) with background sync
- A respondent portal: one link that lists every form for that person
- More administrator roles (viewer, manager)
- A Hindi interface
- An "Other (please specify)" choice option
- Showing respondents their previous week's values
