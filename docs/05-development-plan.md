# FormFlow: development plan

> **Status:** v2 · 9 Dec 2026. Replaces v1 (8 Dec 2026), which had eight phases numbered 0–7.
> **Why v2:** FormFlow is now a general-purpose form and survey platform: any kind of survey, any question type, several form formats. Weekly site reporting for construction stays as one use case and becomes a ready-made template. The work is re-cut into 10 phases, and each phase into small steps.
> **Related:** [Architecture](01-architecture.md) · [Database](02-database.md) · [Folder structure](03-folder-structure.md) · [Design system](04-design-system.md) · [Progress checklist](PROGRESS.md)

---

## 1. How each phase runs

1. **Plan.** A short note listing the steps, files, migrations and decisions in the phase.
2. **Build in small steps.** Migrations, then server code, then screens. Each step is checked on its own, then committed and pushed to GitHub, so progress is always visible and easy to review.
3. **Verify.** Type check, lint, unit and database tests, production build, the secret-bundle check, screenshots at desktop and phone sizes, and a walkthrough. You get the actual results, not a summary claim.
4. **Hand over.** What changed, how to try it, known limitations, and an updated `PROGRESS.md`.
5. **Review.** You look at the result before the next phase starts.

### Definition of done (applies to every feature)

- Works end to end against the real database, with no mock or hardcoded data in components.
- Input is validated and authorisation is checked on the server, and the RLS behaviour is covered by a test.
- Every change to data is audit-logged.
- Has loading, empty and error states; is keyboard accessible and responsive.
- Type check, lint, tests and build all pass.
- Setup or behaviour changes are documented in the README or these docs.

---

## 2. The 10 phases at a glance

| # | Phase | What you get | Status |
|---|---|---|---|
| 1 | Foundation and secure admin access | Architecture, a database with security rules, the admin area, sign-in, settings, the audit log | Built; live checks wait for Supabase (set up at the end) |
| 2 | New look and general-purpose product | A polished, modern interface, worded for any kind of form | Done |
| 3 | Form builder | Create, edit, preview, publish and version forms with 16 core question types | **In progress** |
| 4 | Question types, logic and form design | 10 more question types, conditional logic, three form formats, themes, templates | Planned |
| 5 | Sharing and collecting responses | Public form pages, links, QR codes, embed code, secure submissions, uploads | Planned |
| 6 | People, personal links and recurring reports | Respondents, personal links, sites, reporting periods, one report per site per period | Planned |
| 7 | Responses and exports | A responses inbox, response detail, corrections, Excel and CSV export | Planned |
| 8 | Analytics and dashboards | A chart for every question type, NPS, completion tracking, a live dashboard | Planned |
| 9 | Automation, alerts and admin tools | Scheduled jobs, email alerts, an audit-log viewer, dark mode, end-to-end tests in CI | Planned |
| 10 | Security, performance and go-live | Security review, accessibility and speed, backups, production setup, handover | Planned |

**Order.** General forms come first: from Phase 5 any form can be shared and can collect responses. Recurring site reporting (Phase 6) uses the same submission engine, which is built once in Phase 5 with the site and period rules already inside.

**First real use.** Ordinary surveys can go live after Phase 5, and weekly site reporting after Phase 6, if the production setup from Phase 10 is brought forward. Phases 7–10 then add management, insight and hardening around a system that is already collecting data.

**Database.** You'll set up Supabase at the end (your decision, 9 Dec 2026). Until then every feature is built and tested automatically, saving included: the database tests run the real migrations in an in-process PostgreSQL. Screens that save open in preview mode, where you can try them without anything being stored. Checks that need a live database are listed under each phase in [PROGRESS](PROGRESS.md) and run once it's connected.

---

## 3. Phases in detail

### Phase 1: Foundation and secure admin access

**Goal:** a secure skeleton you can sign in to.

**Built on 8 Dec 2026, verified without credentials:**
- Architecture, database design, folder structure, design system and plan (docs 01–05).
- Next.js 16.5 scaffold: TypeScript 5.9, Tailwind CSS 4, shadcn/ui, ESLint, Prettier, Vitest, checked environment variables, `.env.example` and the README.
- Migrations 01–08: every table, constraint, trigger, row level security (RLS) policy, grant and storage bucket, tested offline on PGlite (an in-process PostgreSQL).
- The admin area with every module; sign-in, sign-out and password-reset screens; settings (organisation, regional, security); audit logging and the audit-log list.
- Security headers, `proxy.ts`, a check that no secret key reaches the browser, and a read-only **preview mode** under `next dev` when no database is connected. A production build without a database refuses `/admin` with a 503.
- Code on GitHub (`anu78600/FlowForm`).

**Remaining, needs your Supabase project:**
- Create the dev project, push the migrations and create your super-administrator account.
- Verify sign-in, sign-out, password reset and audit entries end to end.
- TOTP MFA: enrolment, challenge and the "Require MFA" switch.
- A Vercel preview deployment, whenever you're ready (at the latest in Phase 10).

**Acceptance tests**
- [x] An automated RLS matrix shows that `anon` can't read or write any table or call any function, a signed-in non-admin sees nothing, and an administrator sees everything. *(PGlite, `npm run test:db`; repeated against the real project once it exists.)*
- [x] An automated check of the build output confirms the secret key is in no client bundle. *(`npm run check:bundle`, also run with fake secret values set.)*
- [ ] Signed-out users and non-admins are redirected away from `/admin` and receive no data.
- [ ] Administrator sign-in works with and without MFA, and appears in the audit log.
- [ ] Build, type check, lint and tests pass, and the preview deployment is live on Vercel.

### Phase 2: New look and general-purpose product

**Goal:** an interface on a par with the best modern products, worded for any kind of form.

Six steps, each committed on its own:

1. **Design tokens and fonts.** A new palette with an indigo brand colour, ink-dark neutrals and clear status colours. Plus Jakarta Sans for text and Geist Mono for codes, softer corners and layered shadows. A script checks every text and colour pair against WCAG AA contrast.
2. **Components.** Buttons, inputs, selects, cards, badges, tabs, tables, menus, dialogs, tooltips and toasts restyled on the new tokens.
3. **App shell.** A dark sidebar with the logo, a "Create form" button and a connection-status card. The navigation is regrouped as Overview · Forms · Results · Organisation · System. A translucent top bar, and a ⌘K command palette to jump anywhere.
4. **Overview and empty states.** A welcome panel with setup progress, key figures read from the database, a getting-started checklist for any kind of form, and illustrated empty states for modules that arrive later.
5. **Sign-in, settings, people and audit log.** A split-screen sign-in (also used for forgotten and new passwords), settings laid out in two-column sections, People & access ("In-charges" become "Respondents") and a cleaner audit log.
6. **Wording, docs and checks.** Construction-specific wording removed from the app, except inside the site-reporting features. Design-system doc v2, screenshots at desktop and phone sizes, and all checks pass.

**Acceptance tests**
- [ ] Every text and colour pair meets WCAG AA contrast, shown by the script's output.
- [ ] Every admin page is reviewed at desktop and phone sizes, including keyboard focus.
- [ ] The ⌘K palette reaches every page, by mouse and by keyboard.
- [ ] Type check, lint, tests, build and the secret-bundle check pass.

### Phase 3: Form builder

**Goal:** create, edit, preview and publish any form without touching code.

- **Forms list:** search, filters by status and category, sorting, response counts and quick actions.
- **Create a form:** title, link name (generated from the title), category and description. Start blank; templates arrive in Phase 4.
- **Form overview page:** status, versions, response count and the share panel (live from Phase 5).
- **Builder:**
  - A question palette, a canvas and a settings panel.
  - Add, duplicate, delete and reorder questions by drag and drop with mouse, touch and keyboard, and group them into sections.
  - **16 core types:** short text, long text, number, percentage, email, phone, date, time, single choice, multiple choice, dropdown, yes/no, rating and file upload, plus section and info-text blocks.
  - Question settings: required, help text, placeholder, an options editor with bulk paste, and shuffled options.
  - Validation rules: text length, number range and decimals, date limits, number of choices, file types and sizes.
  - Autosave with conflict detection; undo and redo as a stretch goal.
- **Preview** with the real form renderer, in desktop and phone frames.
- **Versions:** publish with a change summary. Editing a live form creates a new draft while the live version keeps working. Version history, and read-only old versions.
- **Form actions:** duplicate, unpublish, close and reopen, archive and restore.
- **Migration 09:** `save_form_draft`, `create_draft_version`, `publish_form_version`, `duplicate_form`, `set_form_status` and `get_form_version`.
- **Migration 10:** `list_forms` and `get_form_overview`, which read the forms list and a form's page.

**Acceptance tests**
- [x] Unit tests: the form-definition schema, the answer schema for every type, and the change summary.
- [x] Integration tests: a published version can't be changed, even by a direct API call; a stale autosave is rejected; a form can't have two drafts. They pass on PGlite with the API's own roles, and run again against Supabase once it's connected.
- [ ] Build a form with all 16 types and reorder it by mouse and by keyboard; it persists after a reload. Publish v1; editing creates a v2 draft while v1 stays live. Duplicate the form.

### Phase 4: Question types, logic and form design

**Goal:** any survey you can think of, in the format and style you want.

- **10 more question types (26 in all):** linear scale, NPS (0–10), matrix or Likert grid (one or several answers per row), ranking, slider, picture choice, signature, location (GPS), website link, and hidden fields filled from the link.
- **"Other (please specify)"** on choice questions.
- **Conditional logic:** show or hide questions and sections based on earlier answers (all or any conditions), and skip to a section (branching). A condition can only refer to an earlier question.
- **Three form formats:** classic (everything on one page), step by step (one section per page, with a progress bar) and one question at a time (conversational).
- **Form design:** brand colour, font, logo, cover image, background, and button and corner style, with a live preview.
- **Welcome and thank-you screens:** custom text and button, and an optional link to open after submitting.
- **Template gallery:** customer feedback, NPS, employee engagement, event registration, training feedback, job application, contact form, incident report, inspection checklist and the weekly site progress report. Any form can be saved as a template.
- **Migration 11:** the new question types, format and design settings, and templates.

**Acceptance tests**
- [ ] Logic-evaluator unit tests: show and hide, branching, and rejection of conditions on later questions and of loops.
- [ ] The server rejects invalid answers for every new type.
- [ ] One form previews correctly in all three formats, on desktop and phone.
- [ ] Every template creates a working draft form.

### Phase 5: Sharing and collecting responses

**Goal:** anyone with the link can fill in a form on any device, and the server checks every response.

- **Public form page** (`/f/[slug]`): every question type, the three formats and the form's design; mobile-first and accessible; conditional logic applied as people answer.
- **Page states:** not open yet, closed, response limit reached, archived.
- **Collection settings:** open and close dates, a response limit, an optional access code, optional name and email, anonymous responses and a custom confirmation message.
- **Submission engine** (server only):
  - Validates every answer against the published version, and drops answers to hidden questions.
  - Saves atomically. An idempotency key makes retries safe, so a double tap never creates a second response.
  - Rate limits, a reference number for each response, audit logging and plain-language error messages.
  - Includes the one-report-per-site-per-period rule that Phase 6 switches on.
- **Uploads** (files, photos, signatures): private storage with signed links, photos downscaled on the phone, progress and retry, and a cleanup job for abandoned files.
- **Answers kept on the device while filling in**, as a convenience only; the database is always the record.
- **Share panel:** copy link, QR code (SVG and PNG), native share on phones, WhatsApp share, embed code for websites, printable poster.
- **Pre-filled answers and hidden fields** from the link, for example `?source=newsletter`.
- **Optional spam protection** with Cloudflare Turnstile.
- **Headers:** only the public form pages may be embedded in other sites and ask for the device location; admin pages keep the strict headers.
- **Migration 12:** public functions, the rate limiter and upload cleanup.

**Acceptance tests**
- [ ] **Race test:** 20 simultaneous submissions for the same site and period give exactly 1 accepted and 19 `SITE_ALREADY_SUBMITTED` (database level).
- [ ] A retried submission returns the same reference number.
- [ ] Tampering is rejected: invalid answers even with the browser checks bypassed, answers to hidden questions, and submissions to closed or full forms.
- [ ] Rate limits trigger, and uploads of the wrong type or size are refused.
- [ ] End to end on a phone-sized screen: fill in and submit a form that uses every question type.

### Phase 6: People, personal links and recurring reports

**Goal:** send personal links to named people, and run recurring reports where each site reports once per period.

- **People** (respondents): list, add, edit and deactivate; name, phone (+91) and email; import from CSV or Excel.
- **Personal links:** one per person per form; create them one at a time or in bulk; copy; export for WhatsApp (name, phone, link and a ready-to-send message); revoke and replace; see when each was last used.
- **Sites and locations:**
  - A table with search and filters; add, edit, deactivate and reactivate, with history kept; a weight (contract value); export.
  - **Import:** upload CSV or Excel, map the columns, preview every row as new, updated or error, then commit in one step and see a summary. A downloadable template.
- **Site assignments:** a person can have several sites. Transfer a site to someone else from a chosen date, with history kept.
- **Reporting cycles and periods:** generate periods, for example 52 weeks of Monday to Sunday, due Sunday 23:59, with late reports accepted until Tuesday 12:00. Extend a deadline, close early, cancel.
- **Recurring-report settings on a form:** link a cycle, switch on "one report per site per period", choose which sites take part, and pick the progress and issues questions for analytics.
- **Site picker** in the form: lists only the person's own sites that haven't reported this period.
- **Missing reports** for each period, with "Copy reminder" text ready to paste into WhatsApp.
- **Migration 13:** people and site import, and period generation.

**Acceptance tests**
- [ ] Import is tested with duplicate Site IDs, unknown columns and invalid phone numbers; importing again updates sites instead of duplicating them.
- [ ] Overlapping periods are rejected, two people assigned to one site on the same date are rejected, and a deactivated site keeps its history.
- [ ] A person submitting for a site that isn't theirs gets `SITE_NOT_ELIGIBLE`, and a revoked link stops working immediately.
- [ ] End to end on a phone: Rahul submits A1, A2, A3 and A4 separately; A1 again shows a clear "already submitted" message; in Week 2, A1 is accepted.
- [ ] **Your 260 sites import from Excel**, people are assigned, weekly periods are generated, and Week 1 shows as open.

### Phase 7: Responses and exports

**Goal:** find, review, correct and export any response.

- **Responses inbox** across all forms, plus a responses tab on each form with that form's questions as columns.
- **Table:** search (reference, person, site, answer text); filters (form, version, period, date range, status, late, site, person); sorting; pagination; a choice of columns. Filters stay in the link, so they can be shared and survive the back button.
- **Response detail:** the answers shown with the version they were given on; photos, files and signatures with secure previews; revision history; review status (reviewed or flagged) and notes.
- **Corrections:** edit answers with a required reason (old values are kept), move a report to the right site, return it to the person for correction, or void it.
- **Bulk actions:** mark as reviewed, export the selection, void.
- **Exports:**
  - **Excel** with a frozen header, typed cells and column widths; **CSV** in UTF-8, with protection against spreadsheet formula injection.
  - One column per question across all versions; matrix and ranking answers spread over clear columns; files as secure links.
  - Exports follow the current filters, and every export is audit-logged.
- **Print** a single response, or save it as a PDF.
- **Migration 14:** correction, move and status functions.

**Acceptance tests**
- [ ] A form with v1, v2 and v3 exports each question in a single column.
- [ ] Formula-injection cases are escaped, and combined filters return the right rows.
- [ ] Corrections keep their history, and a voided report keeps the site's slot for that period.

### Phase 8: Analytics and dashboards

**Goal:** clear answers at a glance, calculated correctly.

- **Per-form summary:** responses over time, and a chart for every question that suits its type:
  - bars for choices, and distributions for ratings, scales and sliders;
  - the NPS score, with promoters, passives and detractors;
  - a heat table for matrix questions, and the average position for ranking;
  - statistics (mean, median, range) for numbers, a searchable list for text answers, and map links for locations.
- **One filter row:** date range, version, period, site and person, with drill-down to the matching responses.
- **Live overview dashboard:** key figures, the response trend, recent responses and recent activity. It replaces the getting-started checklist.
- **Recurring-report dashboard:** the current period (submitted, pending, late, deadline), the completion trend, progress by site (simple and weighted average, always with coverage shown), the lowest 10 sites, pending sites per person, and issues ranked.
- Every chart has a table view and a CSV download, and uses the colour-blind-safe chart palette.
- **Migration 15:** analytics functions.

**Acceptance tests**
- [ ] The SQL analytics match a TypeScript reference on fixed datasets: simple and weighted averages, missing weights, sites that didn't report, deactivated sites, and a change of person partway through a period.
- [ ] NPS and scale statistics match hand-calculated examples.

### Phase 9: Automation, alerts and admin tools

**Goal:** the system runs itself day to day, and you can see everything that happened.

- **Scheduled jobs** (Vercel Cron, each protected by `CRON_SECRET`): keep future reporting periods generated, purge audit entries older than the retention setting, and send summaries.
- **Email alerts** (optional; needs an email provider): a notification for each new response on the forms you choose, and a daily or weekly summary.
- **Audit-log viewer:** filters by person, action and date; a before-and-after view of each change; export.
- **Workspace branding:** a default logo and colours for new forms.
- **Dark mode** for the admin area (optional).
- **Continuous integration:** GitHub Actions runs the type check, lint, tests, build and a Playwright end-to-end suite (with automated accessibility checks) on every push.
- **Migration 16:** alert settings, audit-log retention and scheduled-job bookkeeping.

**Acceptance tests**
- [ ] Each scheduled job is tested, and refuses calls without the secret.
- [ ] The end-to-end suite passes in GitHub Actions.

### Phase 10: Security, performance and go-live

**Goal:** ready for production, and safe to run.

- The full permission test suite against a production-like project, and a review of every policy, function grant and storage rule.
- Security review: headers and content security policy, dependency audit, GitHub secret scanning, Dependabot, and rate-limit tuning.
- Accessibility (axe, keyboard only, screen reader) and speed (mobile Lighthouse on the public form page).
- Error monitoring (optional Sentry) and structured logs.
- Backups: Supabase Pro daily backups, a decision on point-in-time recovery, a scheduled logical dump, and a **documented restore drill**.
- Production setup: a Supabase Pro project; Vercel production with your domain; environment variables; MFA enforced; sign-ups disabled; an email provider (SMTP) for password-reset emails.
- A runbook (daily and weekly operations, incidents, administrator recovery), a user guide and the final README.

**Acceptance:** the production checklist is complete, the restore drill has been done, and you sign off.

---

## 4. What I need from you, and when

**Never paste secret keys into the chat.** You put them into `.env.local` (which git ignores) and into Vercel; I only refer to the variable names.

| What | When | Where to get it | Where it goes |
|---|---|---|---|
| Supabase dev project: project URL, publishable key, secret key | **At the end**, before going live (your decision). It also runs the live checks of the earlier phases | supabase.com → New project (the free plan is fine; Mumbai region). Then **Project Settings → API Keys** for the keys and **Data API** for the URL. | `.env.local`, and Vercel later |
| Database password and a personal access token (for the CLI) | With the project | The password is set when you create the project and can be reset under **Database settings**. The token comes from **Account → Access Tokens**. | Your terminal session only, for `supabase link` and `npm run db:push` |
| App secrets: `RESPONDENT_SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET` | Phase 5 | `npm run secrets:generate` on your machine | `.env.local` and Vercel |
| Cloudflare Turnstile keys (optional, spam protection) | Phase 5 | Cloudflare dashboard → Turnstile | `.env.local` and Vercel |
| Your site list and the people who report (Excel or CSV) | Phase 6 | You | Imported through the app |
| Email provider API key (optional, for alerts) | Phase 9 | Resend, Amazon SES or your company mail server | `.env.local` and Vercel |
| Vercel account linked to GitHub | When you're ready; at the latest Phase 10 | vercel.com → Add New → Project → import `anu78600/FlowForm` | Vercel |
| Supabase production project (Pro plan) | Phase 10, or earlier for an early go-live | supabase.com | Vercel production environment |
| Custom domain DNS | Phase 10 | Your domain provider | Vercel |
| SMTP for password-reset emails | Phase 10 | Company mail server, Resend or Amazon SES | Supabase Auth settings |
| Sentry DSN (optional, error monitoring) | Phase 10 | sentry.io | Vercel |

The GitHub repository already exists (`anu78600/FlowForm`). New variables are added to `.env.example` in the phase that first uses them.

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

## 5. Testing strategy

| Level | Tool | What it covers | Runs against |
|---|---|---|---|
| Unit | Vitest | Schemas, the answer-schema builder, the logic evaluator, analytics maths, CSV escaping, the change summary, navigation | Nothing external |
| Database | Vitest + PGlite | Every migration, the RLS matrix, grants, constraints, audit capture, database functions, and the race test at database level | In-process PostgreSQL; no Docker or Supabase project needed |
| Integration and security | Vitest + supabase-js | The RLS matrix again for `anon`, signed-in non-admins and administrators; function grants; idempotency; the race test over the network | **The dev Supabase project** (never production) |
| Visual | Playwright + Edge | Screenshots of every changed screen at desktop and phone sizes; colour contrast checked by script | The local dev server |
| End-to-end | Playwright | Administrator: build, publish, export. Respondent: submit on a phone-sized screen, duplicate rejection. Includes axe accessibility checks. | A local build or a Vercel preview |
| Continuous integration | GitHub Actions | All of the above except the visual checks, on every push | GitHub, from Phase 9 |

Until Phase 9, `npm run check` (type check, lint, tests, build and the secret-bundle check) runs before every push. Docker isn't installed on this machine. It isn't required, but installing Docker Desktop later lets the whole Supabase stack run locally (`supabase start`).

---

## 6. Decisions made

| # | Question | Answer |
|---|---|---|
| 1 | Access mode for weekly site reports | **Restricted, with personal links.** Other forms can be public or restricted. |
| 2 | What the progress question records | **Cumulative % complete** of the site (0–100) |
| 3 | Basis for the weighted average | **Contract value** per site |
| 4 | Reporting week and deadlines | **Monday to Sunday**; opens Monday 00:00; due Sunday 23:59; late reports accepted until Tuesday 12:00 |
| 5 | Timezone, locale and phone code | **Asia/Kolkata, en-IN, +91** |
| 6 | How people receive their links | **WhatsApp:** an export of name, phone and link, plus a ready-to-send message (Phase 6). Any form can also be shared by link, QR code or embed code (Phase 5). |
| 7 | Respondent interface language | **English now**; Hindi later if needed |
| 8 | Hosting plans | **Supabase Pro + Vercel Pro** for production (about US$45+ a month); Supabase Free for development |
| 9 | Administrator MFA | **Enforce TOTP** on your account, with two authenticators enrolled |
| 10 | Dark mode | **Phase 9** (optional) |
| 11 | Product scope (9 Dec 2026) | **A general-purpose form and survey platform.** Construction site reporting is one use case and a template. |
| 12 | Order of work (9 Dec 2026) | **General forms first** (Phase 5), then recurring site reporting (Phase 6), on one submission engine |

Decisions 1–10 were accepted with the recommended defaults on 8 Dec 2026. Any decision can still be changed.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| The wider scope (any form, 26 question types) keeps growing | Phase gates with acceptance tests, small steps, and new ideas go to the "Later" list (§8) |
| No database is connected until the end | Saving and the security rules are tested automatically against the real migrations, and screens open in preview mode. Problems found only with a live database would surface late, so connecting it has time set aside for fixes, and the live checks are listed in PROGRESS. |
| A report is submitted for the wrong site | Restricted mode; a review dialog showing the site and period in large type; "move to correct site" for the administrator |
| Poor connectivity at sites | Answers kept on the device while filling in, safe retries, image downscaling, an offline banner |
| Spam on public forms | Rate limits, an optional access code, optional Turnstile |
| Only one administrator (key-person risk) | MFA with two authenticators; company-owned Supabase, Vercel and GitHub accounts; a documented recovery procedure |
| Next.js or Supabase changes break something | Pinned versions, Dependabot pull requests, tests in CI |
| Data-entry mistakes (450 instead of 45) | Range validation (0–100). A "lower than last week" warning is on the "Later" list. |

## 8. Later (not in the 10 phases)

- Quiz mode with scores and correct answers
- Calculated fields, and reusing an earlier answer inside a later question ("piping")
- Multi-language forms and a Hindi interface
- Webhooks and integrations (Google Sheets, Slack)
- Automatic reminders by email, SMS or WhatsApp (Phase 6 has a manual "Copy reminder")
- Save and continue later on another device; form views and drop-off rates
- An offline-first app (PWA) with background sync
- A respondent portal: one link that lists every form for that person
- More administrator roles (viewer, manager) and team members
- Showing respondents their previous values
