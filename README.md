# FormFlow

A professional platform for building forms and surveys of any kind: feedback, registrations, assessments, inspections and recurring reports. You choose the question types and the layout, share a form by link, QR code or personal invitation, and analyse the answers. Forms are versioned, every answer is checked on the server, and the database itself enforces the rules. That includes the rule for recurring site reports, such as weekly progress reports from construction sites: one report per site per reporting period.

**Status:** being built in 10 phases. Phase 1 (foundation and secure admin access) is built, and its live checks wait for the Supabase project. Phase 2 (the new design, "Iris & Ink") is done, and Phase 3 (the form builder) is in progress. Supabase is set up at the end; until then, screens that save open in preview mode, and saving is tested automatically against the real database rules. The app's **Version log** (under System, at `/admin/version-log`) lists every version and what changed in it. See [docs/PROGRESS.md](docs/PROGRESS.md) for what is built and verified, and [docs/05-development-plan.md](docs/05-development-plan.md) for the plan.

| Area | Technology |
|---|---|
| App | Next.js 16.5 (App Router, Server Components, Server Actions, Cache Components), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui (Radix), Lucide icons, Inter |
| Data | Supabase: PostgreSQL 17 with row level security, Auth, Storage |
| Validation | Zod, shared by browser and server |
| Tests | Vitest; database tests on PGlite (PostgreSQL in WebAssembly), so no Docker is needed |
| Hosting | Vercel |

---

## 1. Run it locally (no database needed)

Requirements: **Node.js 22.12 or later** (developed on Node 24) and npm.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. Without Supabase settings, `npm run dev` runs the admin area in **preview mode**: every screen is visible, lists are empty, and nothing can be saved. A yellow banner says so on every page.

Preview mode exists only under `npm run dev`. A production build without a database refuses `/admin` with "503 Service unavailable", so it can never run unprotected.

## 2. Environment variables

Copy `.env.example` to `.env.local` and fill it in. `.env.local` is git-ignored. **Never commit real values or paste them into chat.**

| Variable | Where to find it | Used for |
|---|---|---|
| `SUPABASE_URL` | Supabase dashboard → Project Settings → API ("Project URL") | Everything |
| `SUPABASE_PUBLISHABLE_KEY` | Same page, "Publishable key" (`sb_publishable_…`) | Administrator sessions (with row level security) |
| `SUPABASE_SECRET_KEY` | Same page, "Secret keys" (`sb_secret_…`) | Server only: sign-in audit events now, respondent submissions from Phase 5 |
| `APP_URL` | Your address, e.g. `https://forms.yourcompany.com` | Links in emails and share links. Defaults to localhost, or the Vercel URL on Vercel |
| `RESPONDENT_SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET` | Generate with `npm run secrets:generate` | Phase 5 onwards |

None of the variables use the `NEXT_PUBLIC_` prefix, so none reach the browser. `npm run check:bundle` verifies this on every build.

## 3. Connect Supabase (finishes Phase 1)

1. **Create a project** at [supabase.com](https://supabase.com). For India, choose the Mumbai region (`ap-south-1`). The free plan is fine for development; production needs the Pro plan, because free projects pause when idle and have no backups.
2. **Fill in `.env.local`** with the URL, publishable key and secret key (section 2).
3. **Apply the database migrations:**
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>   # the ref is in the project URL
   npm run db:push                                      # asks for the database password chosen at step 1
   npm run db:types                                     # optional: official type generation
   ```
4. **Authentication settings** in the dashboard:
   - *Authentication → Sign In / Providers*: turn **off** "Allow new users to sign up". Administrators are created by hand.
   - *Authentication → Sign In / Providers → Email*: minimum password length **12**; password requirements: lower-case letters, upper-case letters and digits.
   - *Authentication → URL Configuration*: Site URL = your `APP_URL`. Redirect URLs: `http://localhost:3000/**` and your production URL followed by `/**`.
   - *Authentication → Emails → Templates → Reset password*: change the link in the template to
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/login/reset`
     so reset links work on any device. The default template also works, but only in the browser that requested the reset.
5. **Create the first super administrator:**
   - *Authentication → Users → Add user → Create new user*: your email and a strong password, with "Auto confirm user" ticked.
   - *SQL Editor*, then run:
     ```sql
     select private.bootstrap_super_admin('you@yourcompany.com');
     ```
     This works only while no administrator exists. It is also the recovery procedure if the administrator account is ever lost.
6. **Restart** `npm run dev` and sign in at <http://localhost:3000/login>.

Two-factor sign-in (TOTP) is built and switched on in this step, once sign-in works end to end.

## 4. Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build / serve it |
| `npm test` | All tests: unit tests plus database tests (every migration applied to PGlite) |
| `npm run test:unit` / `npm run test:db` | One group only |
| `npm run typecheck` | Generates Next.js route types, then runs TypeScript |
| `npm run lint` / `npm run format` | ESLint (including import boundaries) / Prettier |
| `npm run check:bundle` | Fails if a secret or secret-key name appears in the browser bundle (run after a build) |
| `npm run check` | Typecheck, lint, tests, build and bundle check: run before every push |
| `npm run db:types:offline` | Regenerates `src/types/database.ts` from the migrations, without a Supabase project |
| `npm run db:push` | Applies new migrations to the linked Supabase project |
| `npm run secrets:generate` | Prints fresh random values for the app secrets |

## 5. Deploy to Vercel

1. In Vercel, **Add New → Project** and import the GitHub repository. The framework (Next.js) and build settings are detected automatically.
2. Under *Settings → Environment Variables*, add every variable from section 2, for **Production** and **Preview**. Use separate Supabase projects for production and development.
3. Deploy. Then, in Supabase, set the Site URL and redirect URLs to the Vercel address or your own domain.
4. Commercial use requires **Vercel Pro** (Hobby is for non-commercial projects only).

Every push to `main` deploys to production, and other branches get preview deployments.

## 6. Security model in brief

- **Administrators** sign in with Supabase Auth. Every query runs with their session, so PostgreSQL row level security applies. The rules are checked again in the database, not only in the interface.
- **Respondents** never get database access. From Phase 5 they submit only through server functions that validate every answer, enforce the one-report rule atomically and rate-limit requests.
- The **secret key** is used in one place (`src/server/supabase/public-rpc.ts`), which can call an allow-list of database functions and nothing else.
- Every change and sign-in is written to an **append-only audit log** with the user, time, IP address and request ID. Secrets are stored as `[redacted]`.
- Files under `src/server` import `server-only`, so the build fails if one is pulled into browser code.

## 7. Documentation

| Document | Contents |
|---|---|
| [01 Architecture](docs/01-architecture.md) | Requirements analysis, system design, key flows, security model |
| [02 Database](docs/02-database.md) | Schema, ERD, constraints, row level security, functions, migrations |
| [03 Folder structure](docs/03-folder-structure.md) | Where code goes, conventions, dependencies |
| [04 Design system](docs/04-design-system.md) | Colours, typography, layouts, components, charts (v2, “Iris & Ink”) |
| [05 Development plan](docs/05-development-plan.md) | The 10 phases, acceptance tests, what is needed from you and when, decisions |
| [Progress](docs/PROGRESS.md) | What is done and verified, decision log |
| [Version log](src/lib/changelog/releases.ts) | Every version and what changed, shown in the app under System → Version log |
