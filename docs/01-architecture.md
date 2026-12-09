# FormFlow: product architecture

> **Status:** proposal for approval · v1 · 8 Dec 2026
> **Covers:** requirements analysis, system architecture, key flows, design decisions, analytics method, security, non-functional targets, stack.
> **Related:** [Database](02-database.md) · [Folder structure](03-folder-structure.md) · [Design system](04-design-system.md) · [Development plan](05-development-plan.md) · [Progress](PROGRESS.md)
>
> **Scope update, 9 Dec 2026:** FormFlow is a general-purpose form and survey platform: any kind of survey, 26 question types, three form formats, themes and templates. Weekly reporting for about 260 construction sites stays the first recurring workload, and the source of the one-report-per-site-per-period rule, but it is now one use case among many. Phase numbers in this document follow the 10-phase plan in [05](05-development-plan.md).

---

## 1. Summary

FormFlow is a configurable platform for forms, reporting and analytics. A questionnaire is stored as data, not code. The administrator designs it in a builder and publishes it as an immutable version, and the public renderer generates the respondent interface from that version. The first workload is weekly progress reporting for about 260 construction sites, with one hard rule: **one report per site per reporting period**, enforced by PostgreSQL.

Five ideas drive the design:

1. **Forms are versioned data.** A published version never changes. Editing a published form creates a new draft version, and every response points to the exact version it answered.
2. **The database is the last line of defence.** The unique rule `(form_id, reporting_period_id, site_id)`, foreign keys, check and exclusion constraints, and Row Level Security (RLS) all hold even if application code has a bug.
3. **There are two trust zones.** The admin zone uses Supabase Auth plus RLS. The public zone has no database session. Respondents reach the database only through a short, allow-listed set of server-side functions.
4. **Respondents are not user accounts.** Only administrators exist in Supabase Auth, and public sign-ups are disabled. Site in-charges use a personal link (restricted forms) or the public link.
5. **Analytics count sites, not submissions.** Every average counts each site once, shows how many sites it covers, and says whether it is simple or weighted.

---

## 2. Requirements analysis

### 2.1 Capability map

| Area | Capabilities | Phase |
|---|---|---|
| Identity and access | Single super administrator with optional TOTP MFA; role checks in server code and RLS; respondents without accounts | 1, 6 |
| Look and feel | Design system v2, command palette, wording for any kind of form | 2 |
| Form design | Builder, 26 question types, validation, conditional logic, three form formats, themes, templates, preview, drafts, versions, duplicate, archive | 3, 4 |
| Master data | People (respondents), sites (260 to start; import and export), site assignments, reporting cycles and periods | 6 |
| Collection | Public and restricted links, QR code, embed code, access code, dynamic renderer, site picker, duplicate prevention, file uploads, confirmation | 5, 6 |
| Response management | Search, filters, response detail, corrections, Excel and CSV export | 7 |
| Insight | Dashboard; a chart for every question type, including NPS; analytics for completion, progress (simple and weighted), in-charges, trends and issues | 8 |
| Automation | Scheduled jobs, optional email alerts, audit-log viewer | 9 |
| Assurance | Audit log, RLS test suite, rate limits, backups, deployment | 1 and 10 |

### 2.2 Gaps in the brief and how this design resolves them

| # | Observation | Resolution |
|---|---|---|
| 1 | The brief doesn't say who owns reporting periods. A weekly construction form and a future monthly HR survey can't share one list of periods. | **Reporting cycles.** A cycle such as "Weekly: construction" owns its periods, and a form subscribes to one cycle. Several weekly forms can share a cycle. |
| 2 | Site selection isn't one of the 16 question types, yet the duplicate rule depends on it. | The site picker is a **system field**. The form's "one report per site per period" rule switches it on, and it is stored in `submissions.site_id` rather than as an ordinary answer, so the unique constraint can see it. |
| 3 | `UNIQUE (form, period, site)` doesn't fire when a column is NULL, so a one-off site survey without periods would accept duplicates. | Site-based forms always run inside a reporting period; a one-off form simply has a single period. A CHECK constraint enforces "a site requires a period". |
| 4 | Because the constraint is mandatory, a wrong submission blocks that site for the week, and the brief has no way to correct it. | The administrator can **correct** answers (old values are kept in a revision history), **move** a report to the right site, or, for restricted forms, **return** it to the in-charge for correction. All three keep exactly one row per site and period. |
| 5 | The brief asks for "proper respondent verification" without specifying it. | **Personal links**, one per respondent and form: 256-bit random tokens, stored hashed, revocable, with expiry and last-used tracking. The token is carried in the URL fragment, so it never reaches server logs, link-preview bots or `Referer` headers. It is exchanged once for a signed, httpOnly cookie. Public forms can add an optional shared access code. |
| 6 | A public site dropdown shows the site list to anyone who has the link, which conflicts with "respondents must never access the master site database". | Respondents only ever receive the **site ID and name** of eligible sites. Restricted forms show only the respondent's own sites. **Recommended mode for the construction report: restricted.** |
| 7 | Deadlines are binary. The brief doesn't say what happens to a report that arrives an hour late. | Each period has an opening time, a deadline and an optional "accept late reports until" time. Late reports are accepted and flagged as late. |
| 8 | Deactivating a site or changing its in-charge would silently change last month's completion figures. | Sites keep `active_from`/`deactivated_at` and assignments keep `valid_from`/`valid_to`, so each past period is evaluated against the facts at that time. |
| 9 | "Average progress" isn't defined. | §6 defines it: averages are site-based, show coverage, distinguish simple from weighted, and use explicit carry-forward rules. Two answers are needed from you (see the development plan). |
| 10 | Version race: a respondent opens v1, then you publish v2 before they press Submit. | The submission is accepted against v1, which is immutable and valid, and stored as a v1 response. A site in-charge on a phone loses nothing. |
| 11 | Mobile connections at sites drop requests. A retried submit would hit the duplicate rule and show a confusing error. | Each submission attempt carries an **idempotency key**, so a retry returns the original confirmation. Answers are autosaved in the browser as a draft, which is a convenience cache and never the system of record. Photos are downscaled before upload. |
| 12 | Mobile carriers share IP addresses (carrier-grade NAT), so strict per-IP limits would block genuine in-charges. | Per-IP limits are generous and paired with tighter limits per token and per form. Access-code attempts have their own strict limit. |
| 13 | The sidebar has no home for reporting periods, which are a weekly operational task. | Add **Reporting periods** to the sidebar. |
| 14 | Text typed by respondents can contain spreadsheet formulas, for example `=HYPERLINK(...)`. | Excel and CSV exports escape formula injection. |
| 15 | The suggested roadmap builds the respondent experience (Phase 3) before sites and periods (Phase 4), so the submission pipeline would be built twice. | Build the submission engine once, with the site and period rules included (Phase 5), and add the screens for people, sites and periods on top of it (Phase 6). |
| 16 | Free hosting tiers: Vercel Hobby is limited to non-commercial use, and Supabase Free pauses idle projects and has no backups. | Develop on the free Supabase tier and run production on Supabase Pro and Vercel Pro (§9). |

### 2.3 Assumptions (please confirm or correct)

- Organisation timezone **Asia/Kolkata**, locale **en-IN** (dates shown as "8 Dec 2026", numbers grouped as 1,00,000), default phone country code **+91**. All three are settings.
- A reporting week runs **Monday to Sunday**. Your example, 7–13 Dec 2026, is Monday to Sunday.
- Each site has **one primary in-charge** at a time. Deputies may also submit for the site.
- The respondent interface is in **English**. Question text can be written in any language; a Hindi interface can be added later without changing any forms.
- Respondents mostly use mid-range Android phones on 4G, and many reports include site photos.

---

## 3. System architecture

### 3.1 Context

![System architecture](diagrams/architecture.svg)

<details><summary>Mermaid source (rendered automatically on GitHub)</summary>

```mermaid
flowchart LR
    subgraph People
        A["Super Administrator<br/>desktop browser"]
        R["Respondents<br/>mobile browser"]
    end
    subgraph Vercel["Vercel · Next.js 16 App Router"]
        P["proxy.ts<br/>session refresh · /admin gate · security headers"]
        ADM["Admin area /admin/*<br/>Server Components + Server Actions"]
        PUB["Public forms /forms/[slug]<br/>renderer + submit action"]
        API["Route handlers<br/>exports · uploads · eligible sites · QR · cron"]
    end
    subgraph Supabase
        AUTH["Auth<br/>administrators only"]
        PG[("Postgres<br/>RLS on every table")]
        ST["Storage<br/>private buckets"]
    end
    A --> P --> ADM
    R --> P --> PUB
    ADM -- "admin JWT · RLS is_admin()" --> PG
    ADM --> AUTH
    PUB -- "secret key · allow-listed RPCs only" --> PG
    API -- "admin JWT or allow-listed RPCs" --> PG
    API -- "signed URLs" --> ST
    R -. "direct upload with signed URL" .-> ST
```

</details>

Nothing in the browser talks to Supabase directly, except a respondent's file upload to a single-use signed URL. Login, MFA and logout all run as server actions, so the admin session cookies can be **httpOnly**, which means script injected into a page cannot read them.

### 3.2 Trust zones

| | Admin zone | Public zone |
|---|---|---|
| Routes | `/admin/*`, `/login`, `/api/admin/*` | `/forms/[slug]/*` |
| Identity | Supabase Auth session in httpOnly cookies, with optional TOTP MFA | None. Restricted forms use a signed respondent cookie issued after the personal link or access code is checked. |
| Database access | The administrator's JWT, sent through the Supabase API (PostgREST), with RLS allowing access only when `private.is_admin()` is true | A server-only client using the secret key. A wrapper lets it call only `public_*` functions; it can't query tables. |
| Checks in order | `proxy.ts` redirect, then `requireAdmin()` in every page, action and handler, then RLS | Rate limit, then Zod validation, then the database function re-checks every business rule, then constraints |
| What leaves the database | Whatever the administrator needs | The published form definition, open periods, the ID and name of eligible sites, and the respondent's own receipt |

### 3.3 Components

| Component | Responsibility | Technology |
|---|---|---|
| `proxy.ts` | Refreshes the admin session cookie, redirects anonymous `/admin` requests to `/login`, adds a request ID. It is never the only check. | Next.js 16 proxy (the successor to middleware), Node runtime |
| Data access layer | `getAdmin()` and `requireAdmin()`, memoised per request and called by every admin page, action and route handler | React `cache`, `supabase.auth.getClaims()` plus the profile role |
| Admin UI | Server Components read data through the RLS client; Client Components handle the builder, tables and charts | shadcn/ui, Tailwind CSS 4, Recharts, dnd-kit |
| Server Actions | All admin mutations plus the public submit action; input validated with Zod; typed results returned | Next.js Server Actions |
| Route handlers | Excel and CSV exports, signed upload URLs, eligible-site lookups, QR images, cron jobs | Next.js Route Handlers |
| Question-type registry | One module per type: config schema, answer schema, renderer, settings panel and export formatter | TypeScript and Zod |
| Database functions | Work that must be atomic: saving drafts, publishing, importing sites, submitting, analytics | PL/pgSQL |
| Storage | `form-assets` (public logos and covers) and `submission-files` (private) | Supabase Storage |
| Scheduled jobs | Remove abandoned uploads and expired rate-limit windows; optional audit-log retention | Vercel Cron calling a route handler, authenticated with `CRON_SECRET` |

### 3.4 Key flows

#### Admin mutation (example: publish a version)

1. The browser calls the server action `publishVersion(versionId, note)`.
2. `requireAdmin()` rejects or redirects any request without a valid admin session.
3. Zod validates the input.
4. `supabase.rpc('publish_form_version', …)` runs with the administrator's JWT. In one transaction the function checks `is_admin()`, validates the draft, marks the previous version as superseded, sets the new live version and writes the audit log.
5. The action revalidates the affected pages and the UI shows a toast.

#### Personal link (restricted forms)

1. You generate links for selected in-charges. The server creates a 32-byte random token and stores two things: its SHA-256 hash, for lookup, and an AES-256-GCM encrypted copy, so you can copy the link again later. The link looks like `https://<app>/forms/construction-weekly-report#access=<token>`.
2. The respondent opens the link. Because the token is in the URL fragment, it is never sent to the server in the page request. A small script posts it once to the `exchangeAccessToken` server action, then removes it from the address bar.
3. The server hashes the token and calls `public_resolve_access_token`, which checks that the form is live, the respondent is active, and the token is neither revoked nor expired. It then sets the `ff_respondent` cookie: HMAC-signed, httpOnly, Secure, SameSite=Lax, scoped to `/forms/<slug>`.
4. Every later request re-checks the token row, so revoking a link takes effect immediately.

#### Submission and duplicate prevention

![Submission sequence](diagrams/submission-sequence.svg)

<details><summary>Mermaid source</summary>

```mermaid
sequenceDiagram
    autonumber
    actor R as Site in-charge (phone)
    participant UI as Form page (browser)
    participant SA as Submit action (Vercel)
    participant DB as Postgres (Supabase)
    R->>UI: Fill answers and pick site A3
    UI->>UI: Validate with the same Zod schema the server uses
    R->>UI: Confirm "A3 · Week 1 (7–13 Dec)"
    UI->>SA: submitResponse(answers, site, period, idempotencyKey)
    SA->>SA: Rate limit, re-validate, drop answers to hidden questions
    SA->>DB: rpc public_submit_response (secret key, server only)
    DB->>DB: One transaction: form open? period open? site eligible?
    DB->>DB: INSERT submission, UNIQUE (form, period, site)
    alt First report for A3 in Week 1
        DB->>DB: Insert answers, attach files, write audit log, COMMIT
        DB-->>SA: ok, reference FF-7K2QX9
        SA-->>UI: Redirect to confirmation screen
    else A3 already reported, including a simultaneous submission
        DB-->>SA: SITE_ALREADY_SUBMITTED (no rows written)
        SA-->>UI: "A3 has already submitted its report for Week 1", site list refreshed
    end
```

</details>

- **Concurrency.** Two requests for the same site and period queue on the unique index. Exactly one commits, and the other receives `SITE_ALREADY_SUBMITTED`. An automated race test in Phase 5 proves this.
- **Business outcomes are returned as codes, not raised as exceptions.** The codes are `SITE_ALREADY_SUBMITTED`, `PERIOD_CLOSED`, `FORM_CLOSED`, `SITE_NOT_ELIGIBLE`, `NOT_AUTHORISED`, `RATE_LIMITED`, `VALIDATION_FAILED` and `VERSION_RETIRED`. Because nothing is raised, the rate-limit counter and audit entry still commit when a submission is refused.
- **Idempotency.** A retry carrying the same idempotency key receives the first result again.
- **Division of validation.** The server checks answer content (types, required fields, ranges, conditional logic) with the same schema the browser uses. The database enforces everything that involves other rows or concurrency: form, period, site eligibility, uniqueness, and that each question belongs to the right version.

#### File upload

1. The respondent picks a file. Photos are downscaled in the browser to at most 2,000 px (JPEG at about 85% quality) to save mobile data and storage.
2. The browser posts to `/forms/<slug>/uploads`, which is rate-limited. The server confirms the target is a file question in the live version and that the size and type are allowed. It records a pending file linked to the attempt's draft key and returns a signed upload URL that is valid for 2 hours.
3. The browser uploads straight to Supabase Storage using `fetch`, so no Supabase library is shipped to respondents and Vercel's request-size limits don't apply.
4. On submit, the database attaches only pending files that carry the same draft key. Any pending file older than 24 hours is deleted by the cleanup job.
5. Administrators open files through signed download URLs that last 5 minutes.

#### Export

`GET /api/admin/export/responses?format=xlsx&…filters` runs `requireAdmin()`, queries through RLS, builds the workbook (or a CSV with a UTF-8 BOM so Excel reads it correctly), escapes formula-injection characters, and records `responses.exported` with a summary of the filters in the audit log.

---

## 4. Domain model

| Concept | Meaning |
|---|---|
| **Form** | A stable identity: its link (slug), availability, access settings, schedule, submission rules and analytics settings |
| **Form version** | What respondents see: title, description, questions, options and confirmation message. Moves from draft to published to superseded, and cannot change once published. |
| **Question** | Belongs to one version. Its `key` (for example `work_progress`) stays the same across versions, so analytics can follow a question from v1 to v3. |
| **Reporting cycle and period** | A cycle such as "Weekly: construction" contains periods such as "Week 1 · 7–13 Dec 2026". Each period has dates, an opening time, a deadline and an optional late window. Its effective state is computed: upcoming → open → late → closed, or cancelled. |
| **Site** | A construction site, identified by a unique Site ID (A1…A260) |
| **Respondent** | A site in-charge or other person who submits forms. Not a login account. |
| **Site assignment** | Links a respondent to a site for a date range, as in-charge or deputy |
| **Submission** | One form, one version, and for site forms one period and one site, plus answers, files and revision history |

**The rule:** `submissions UNIQUE (form_id, reporting_period_id, site_id)`.

### Form lifecycle

| Form status | What the public link shows | Typical use |
|---|---|---|
| Draft | "This form is not available" | Being built, or unpublished temporarily for fixes |
| Published | The live version, within the form's start and end dates | Collecting responses |
| Closed | "This form is no longer accepting responses" | Campaign ended; can be reopened |
| Archived | "This form is not available"; hidden from the default lists | Retired; all data is kept |

### Version rules

1. A form has **at most one draft and at most one published version**, enforced by partial unique indexes.
2. Editing a published form creates **draft v(n+1)** as a copy. Version n keeps serving respondents until v(n+1) is published.
3. Before publishing, you see a **change summary** against the live version (questions added, removed and changed) and add a short note.
4. Published and superseded versions are **frozen**: database triggers reject any change to them or to their questions and options.
5. If a question's type changes to an incompatible type, the question gets a **new key**, so analytics never mix numbers with text.
6. If a respondent submits against a version that was superseded less than 24 hours earlier, the submission is accepted. After 24 hours they are asked to reload, and the error code is `VERSION_RETIRED`.

---

## 5. Key design decisions

| # | Decision | Rationale | Alternative rejected |
|---|---|---|---|
| D1 | Questions are rows per version; each answer is a row with a JSONB value plus a numeric copy | Real foreign keys run from answer to question to version, while values stay flexible. The numeric column makes progress analytics simple and indexable. | One JSON document per submission (no referential integrity); one column per answer type (sparse and rigid) |
| D2 | Duplicates are prevented by the unique constraint plus an idempotency key; filtering the dropdown is only a convenience | Only the database can arbitrate between concurrent requests | Checking in application code and then inserting (a race condition) |
| D3 | Public writes go through allow-listed functions called on the server with the secret key. EXECUTE is granted to `service_role` only, and the functions are SECURITY INVOKER, so an accidental grant to `anon` fails safely. | No table is publicly reachable, and the rate limits can't be bypassed by calling Supabase directly | Granting `anon` INSERT under RLS (bypasses rate limits, and dynamic answers can't be validated in a policy); granting the functions to `anon` (callable with the public key, skipping the server) |
| D4 | Respondents are kept outside Supabase Auth and use personal links | Auth holds administrators only and sign-ups are disabled, so a respondent has no account that could be misused | Supabase accounts for 100+ in-charges (passwords on site phones, constant resets) |
| D5 | Reporting cycles own their periods | Periods can be reused across forms, and different frequencies stay correct | One global period list; separate periods per form |
| D6 | Three admin checks: `proxy.ts`, `requireAdmin()`, then RLS | Middleware alone has been bypassed before (CVE-2025-29927) | Relying on route protection alone |
| D7 | Rate limiting is done in Postgres | No extra vendor or secret, and the volume (hundreds of submissions a week) is small | Upstash Redis |
| D8 | `write-excel-file` + `read-excel-file` + `papaparse` | ExcelJS hasn't had a stable release since v4.4.0 (Oct 2023) and pulls in deprecated dependencies. These three are maintained and small, and our data volumes don't need streaming. | ExcelJS; SheetJS from npm (0.18.5 has known vulnerabilities) |
| D9 | TypeScript 5.9 | `create-next-app` 16.5 pins TypeScript `^5`, and Next.js tooling hasn't adopted the TypeScript 7 native compiler yet | TypeScript 7.0 |
| D10 | `@dnd-kit/core` + `@dnd-kit/sortable` | Mature and accessible (keyboard sensor, screen-reader announcements) | `@dnd-kit/react` (still 0.x); native HTML5 drag-and-drop (no touch or keyboard support) |
| D11 | No caching layer at first | Pages render per request, load is small, and it rules out stale-form bugs. Published versions are immutable, so caching can be added safely later with `use cache`. | Enabling Cache Components from day one |
| D12 | One Zod schema builder, used by both the browser and the server | A single source of truth for validating dynamic forms | Hand-written validation per form |
| D13 | Personal-link tokens stored as a SHA-256 hash plus AES-GCM ciphertext | Lookup by hash; you can copy a link again; a database leak alone exposes no working links | Plain tokens; hash only (you would have to rotate a link just to re-send it) |
| D14 | Hosted Supabase dev and prod projects; Docker optional | Docker isn't installed, so integration tests run against the dev project. Installing Docker later enables a local stack. | Making a local stack mandatory |

---

## 6. Analytics method

The brief warns against calculating average progress incorrectly, so every metric is defined below. Let **F** be a form with a designated progress question (a number or percentage from 0 to 100) and **P** a reporting period.

| Metric | Definition |
|---|---|
| Registered sites N(P) | Sites in F's scope that were active during P: `active_from ≤ period_end` and not deactivated before `period_start` |
| Submitted sites S(P) | Sites with a non-void submission for (F, P) |
| Pending | N − S, listed per in-charge |
| Completion % | S ÷ N |
| Late | Submissions flagged `is_late` |
| **Simple average progress** | The mean of the progress answers from submitted sites in P. Each site counts once, which the unique constraint guarantees. It is always shown with its coverage, for example "from 161 of 260 sites". **Sites that didn't report are excluded, never counted as 0%.** |
| **Weighted average progress** | Σ(progressᵢ × weightᵢ) ÷ Σ weightᵢ, over sites that have both a progress value and a weight. The weight is a site attribute, such as contract value or built-up area. Weight coverage is shown, and sites without a weight are excluded and listed. |
| Portfolio snapshot | The latest reported value for each site across periods (carried forward), shown with its age. Values older than k periods (default 4) are flagged as stale. |
| In-charge view | Uses whoever was in-charge on the period's end date: sites assigned, submitted, pending, late, completion % and the average progress of their sites |
| Trends | Completion %, simple average and weighted average for each period, each on **its own chart**, never two y-axes on one chart |
| Major issues | If the issues question is a choice question: a count per option per period, plus the trend. If it is free text: the latest entries with site and date. **Recommendation:** make "Issues" a multiple-choice question with an optional details box. |

**Worked example.** Site A1 has weight 10 and reports 80%. A2 has weight 2 and reports 20%. A3 has not reported.
- Simple average = (80 + 20) ÷ 2 = **50%**, from 2 of 3 sites.
- Weighted average = (80×10 + 20×2) ÷ 12 = **70%**.
- Counting A3 as 0% would give 33%. That is wrong, and the system never does it.

Configured per form: the progress question, simple or weighted aggregation, the weight attribute, the stale threshold and the issues question. The interface always states which method it is showing, for example "Weighted by contract value · 158 of 161 reporting sites have a weight".

> **Needs your answer:** does the progress question record **cumulative % complete** for the site, or **progress made this week**? These definitions assume cumulative. Weekly increments would be summed per site, not averaged.

---

## 7. Security architecture

### 7.1 Controls by layer

| Layer | Controls |
|---|---|
| Network | HTTPS only with HSTS; Vercel's DDoS mitigation; security headers: CSP, `frame-ancestors 'none'`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Content-Type-Options` |
| Application | `requireAdmin()` in every admin page, action and handler; Server Actions' built-in origin check; Zod on every input; React output escaping (no `dangerouslySetInnerHTML`); rate limits; generic error messages for respondents; request IDs in logs |
| Identity | Administrator email and password with sign-ups disabled; TOTP MFA that can be enforced (when it is on, RLS requires `aal2`); short-lived JWTs with refresh; httpOnly cookies. Respondent cookies are HMAC-signed, scoped to the form path and re-validated against the database on every request. |
| Database | RLS on every table; no table privileges for `anon`; `authenticated` limited to administrators through `is_admin()`; default privileges revoked so new tables start closed; SECURITY DEFINER used only for small helpers in a `private` schema that isn't exposed, with `search_path = ''`; triggers enforce version immutability and an append-only audit log |
| Secrets | The secret key exists only in server environment variables, behind `server-only` imports and never `NEXT_PUBLIC_`. An automated check confirms no secret appears in client bundles. Supabase itself rejects secret keys sent from browsers. |
| Files | Private bucket; short-lived signed URLs; size and MIME allow-lists set on the bucket; random object names; non-image files always downloaded as attachments; SVG not accepted |
| Data | Exports escaped against formula injection; personal data limited to the names, phones and emails reporting needs; every export audit-logged |
| Audit | Append-only `audit_logs`: row changes captured by triggers, plus named events (sign-in, publish, export, link issued or revoked, submission, correction) |
| Recovery | Supabase Pro daily backups (point-in-time recovery optional); a scheduled logical dump to company storage; a restore drill before go-live; a documented super-admin recovery procedure |

### 7.2 Threats and mitigations

| Threat | Mitigation |
|---|---|
| Someone calls the Supabase API directly with the publishable key | `anon` has no table or function grants, so nothing can be read or written |
| A respondent alters the request to submit for another site | The database function re-checks eligibility. On restricted forms the site must be assigned to the respondent bound to the token, and hidden fields are ignored. |
| Duplicate or simultaneous submissions | Unique constraint plus idempotency key |
| Guessing an access code | Codes are bcrypt-hashed, attempts are limited to 5 per 15 minutes per IP and form, and failures are audit-logged |
| A personal link is forwarded or leaked | One-click revoke or rotate, optional expiry, and the last-used time and IP are visible |
| Bots spamming a public form | Rate limits, plus optional Cloudflare Turnstile on public-mode forms |
| Admin account takeover | MFA, a strong password, leaked-password protection (Supabase Pro), Supabase Auth rate limits and an audit trail |
| Malicious upload | Size and type limits, a private bucket, downloads as attachments, no inline HTML or SVG |
| Formula injection through an export | Cells beginning with `=`, `+`, `-`, `@`, tab or carriage return are escaped |
| Cross-site scripting through question text or answers | React escaping; information blocks support a safe Markdown subset with no raw HTML |
| Privilege escalation through a profile edit | A trigger lets only a super administrator change roles and prevents removing the last active super administrator |
| Bypassing `proxy.ts` | Authorisation is checked again in the data access layer and by RLS |

---

## 8. Non-functional requirements

| Concern | Target |
|---|---|
| Volume | 260 sites × 52 weeks ≈ 13,500 submissions and ≈ 270,000 answer rows a year. Designed to handle 10× that without changes. |
| Storage | Photos dominate. At 3 downscaled photos (~0.4 MB each) per report, expect about 16 GB a year, which fits within Supabase Pro's included storage. |
| Respondent performance | First load under 2.5 s on a mid-range Android phone on 4G; respondent JavaScript under 150 KB gzipped, with no chart or builder code on public routes |
| Admin performance | Server-side pagination; dashboard queries under 300 ms at 10× volume |
| Availability | Managed platforms only (Vercel and Supabase Pro); no server of our own to maintain |
| Accessibility | WCAG 2.2 AA: everything keyboard-operable including drag-and-drop, visible focus, labelled fields, 4.5:1 text contrast and 3:1 for control borders (tokens already checked; see the design system) |
| Browsers | Current Chrome, Edge, Safari and Firefox; Android Chrome and iOS Safari from 2023 onward |
| Observability | Structured server logs with request IDs (Vercel); audit log for business events; optional Sentry in Phase 10 |
| Backup and recovery | Recovery point within 24 hours with daily backups, or minutes with the point-in-time recovery add-on; recovery time of a few hours; a restore drill before go-live |
| Data retention | Responses kept indefinitely; abandoned uploads deleted after 24 hours; audit-log retention configurable (default: keep everything) |

---

## 9. Technology stack

Versions were checked on npm on 8 Dec 2026 and are pinned when the project is scaffolded.

| Package | Version | Notes |
|---|---|---|
| `next` | 16.5.1 | App Router, Turbopack, `proxy.ts` (formerly `middleware.ts`); requires Node ≥ 20.9 (you have 24.15) |
| `react`, `react-dom` | 19.3.1 | |
| `typescript` | 5.9.3 | See D9 |
| `tailwindcss` | 4.3.5 | Configured in CSS (`@theme`) |
| `shadcn` (CLI) | 4.24.1 | Component source is copied into the repo; Radix primitives underneath |
| `@supabase/supabase-js` | 2.120.0 | |
| `@supabase/ssr` | 0.12.7 | Cookie-based sessions for the App Router |
| `zod` | 4.6.7 | |
| `react-hook-form`, `@hookform/resolvers` | 7.93.0, 7.0.12 | The resolvers support Zod 4 |
| `recharts` | 3.11.3 | Needs the `react-is` peer dependency |
| `@dnd-kit/core`, `@dnd-kit/sortable` | 6.3.1, 10.0.0 | See D10 |
| `@tanstack/react-table` | 9.3.1 | Headless tables; v9 compatibility with shadcn's data-table pattern is checked in Phase 3 |
| `lucide-react` | 1.89.0 | Icons |
| `write-excel-file`, `read-excel-file`, `papaparse` | 4.1.9, 9.3.25, 5.7.1 | See D8 |
| `qrcode` | 1.5.4 | QR codes rendered on the server as SVG or PNG |
| `server-only` | 0.0.1 | Breaks the build if server code is imported into the browser |
| `vitest`, `@playwright/test` | 5.1.2, 1.65.2 | Unit and integration tests; end-to-end tests |
| `supabase` (CLI, dev dependency) | 3.5.0 | Migrations and type generation through `npx` |
| `next-themes` | 0.4.6 | Only if dark mode is enabled |

### Hosting and cost (check current prices before purchasing)

| | Development | Production |
|---|---|---|
| Supabase | Free project `formflow-dev` | **Pro** (around US$25 a month): daily backups, no pausing, leaked-password protection |
| Vercel | Pro team: preview deployments for every branch | **Pro** (around US$20 per member per month). Hobby is restricted to personal, non-commercial use. |
| Optional | | A custom domain such as `forms.yourcompany.com`; an SMTP provider for password-reset emails (Supabase's built-in email is rate-limited and meant for testing) |

**Governance:** create the Supabase, Vercel and GitHub accounts under a **company-owned** email or organisation, not a personal account, so the platform can be recovered if people change.
