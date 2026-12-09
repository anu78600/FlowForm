# FormFlow: database design

> **Status:** proposal for approval · v1 · 8 Dec 2026
> **Engine:** PostgreSQL 15+ on Supabase. The complete SQL migrations are written in Phase 1 from this design.
> **Related:** [Architecture](01-architecture.md) · [Development plan](05-development-plan.md)

---

## 1. Conventions

- **Schemas.** Application tables live in `public`, which the Supabase API exposes but RLS and grants keep locked. Helper functions and the rate-limit table live in `private`, which the API never exposes.
- **Keys.** `uuid` primary keys from `gen_random_uuid()`. `audit_logs` uses a `bigint` identity column because it only ever grows.
- **Naming.** `snake_case` throughout, plural table names, `*_id` for foreign keys.
- **Time.** Instants are `timestamptz`, stored in UTC and displayed in the organisation's timezone. Calendar days are `date`. Mutable tables have `created_at` and `updated_at`, maintained by a shared trigger.
- **Soft deletion.** Records are retired by status, never deleted: forms are archived, sites and respondents made inactive, submissions voided. Foreign keys that history depends on use `ON DELETE RESTRICT`.
- **Extensions.** `pgcrypto` (bcrypt for access codes), `citext` (case-insensitive codes, slugs and emails), `btree_gist` (exclusion constraints that stop date ranges overlapping), and optionally `pg_cron`.
- **Migrations.** Timestamped SQL files in `supabase/migrations/`, applied with `npx supabase db push`. A migration that has already been applied is never edited; a new one is added instead.

---

## 2. Entity relationship diagram

![Entity relationship diagram](diagrams/erd.svg)

<details><summary>Mermaid source (rendered automatically on GitHub)</summary>

```mermaid
erDiagram
    profiles {
        uuid id PK "same as auth.users.id"
        citext email UK
        app_role role "NULL means no access"
        boolean is_active
    }
    form_categories {
        uuid id PK
        text name UK
    }
    forms {
        uuid id PK
        citext slug UK
        form_status status
        uuid current_version_id FK
        uuid category_id FK
        uuid reporting_cycle_id FK
        form_access_mode access_mode
        boolean requires_site
    }
    form_versions {
        uuid id PK
        uuid form_id FK
        int version_number "unique per form"
        version_status status
        text title
    }
    questions {
        uuid id PK
        uuid form_version_id FK
        text key "stable across versions"
        question_type type
        int position
        jsonb validation
        jsonb visibility
    }
    question_options {
        uuid id PK
        uuid question_id FK
        text value "stable code"
        text label
    }
    reporting_cycles {
        uuid id PK
        text name UK
        reporting_frequency frequency
    }
    reporting_periods {
        uuid id PK
        uuid cycle_id FK
        date period_start
        date period_end
        timestamptz opens_at
        timestamptz deadline_at
        timestamptz late_until
    }
    sites {
        uuid id PK
        citext code UK "Site ID such as A1"
        text name
        boolean is_active
        numeric weight
    }
    respondents {
        uuid id PK
        text full_name
        text phone UK
        citext email UK
    }
    site_assignments {
        uuid id PK
        uuid site_id FK
        uuid respondent_id FK
        date valid_from
        date valid_to
    }
    form_sites {
        uuid form_id PK, FK
        uuid site_id PK, FK
    }
    form_access_tokens {
        uuid id PK
        uuid form_id FK
        uuid respondent_id FK
        bytea token_hash UK
        timestamptz revoked_at
    }
    submissions {
        uuid id PK
        text reference_code UK
        uuid form_id FK
        uuid form_version_id FK
        uuid reporting_period_id FK
        uuid site_id FK
        uuid respondent_id FK
        submission_status status
    }
    submission_answers {
        uuid submission_id PK, FK
        uuid question_id PK, FK
        jsonb value
        numeric value_number
    }
    submission_files {
        uuid id PK
        uuid submission_id FK
        uuid question_id FK
        text storage_path UK
    }
    submission_revisions {
        uuid id PK
        uuid submission_id FK
        int revision
        jsonb previous_answers
    }
    audit_logs {
        bigint id PK
        actor_type actor_type
        text action
        text entity_type
        uuid entity_id
        jsonb changes
    }
    app_settings {
        boolean id PK "singleton row"
        text timezone
        boolean require_admin_mfa
    }

    profiles ||--o{ forms : "creates"
    form_categories |o--o{ forms : "groups"
    forms ||--|{ form_versions : "versioned as"
    form_versions ||--o{ questions : "contains"
    questions ||--o{ question_options : "offers"
    reporting_cycles |o--o{ forms : "schedules"
    reporting_cycles ||--o{ reporting_periods : "divided into"
    sites ||--o{ site_assignments : "staffed by"
    respondents ||--o{ site_assignments : "responsible for"
    forms ||--o{ form_sites : "scoped to"
    sites ||--o{ form_sites : "included in"
    forms ||--o{ form_access_tokens : "personal links"
    respondents ||--o{ form_access_tokens : "holds"
    forms ||--o{ submissions : "receives"
    form_versions ||--o{ submissions : "answered as"
    reporting_periods |o--o{ submissions : "for period"
    sites |o--o{ submissions : "for site"
    respondents |o--o{ submissions : "submitted by"
    submissions ||--|{ submission_answers : "has"
    questions ||--o{ submission_answers : "answered by"
    submissions ||--o{ submission_files : "attaches"
    submissions ||--o{ submission_revisions : "history"
```

</details>

`audit_logs` deliberately has no foreign keys: it records events about any entity, and it must outlive those entities. `app_settings` is a single configuration row.

---

## 3. Enumerated types

| Type | Values |
|---|---|
| `app_role` | `super_admin` (more roles can be added later) |
| `form_status` | `draft`, `published`, `closed`, `archived` |
| `version_status` | `draft`, `published`, `superseded` |
| `form_access_mode` | `public`, `restricted` |
| `question_type` | `short_text`, `long_text`, `number`, `email`, `phone`, `date`, `time`, `dropdown`, `single_choice`, `multiple_choice`, `yes_no`, `rating`, `percentage`, `file_upload`, `section`, `info` |
| `reporting_frequency` | `weekly`, `fortnightly`, `monthly`, `quarterly`, `custom` |
| `period_status` | `active` (follow the dates), `closed` (closed early by hand), `cancelled` |
| `submission_status` | `submitted`, `reviewed`, `flagged`, `returned`, `void` |
| `actor_type` | `admin`, `respondent`, `public`, `system` |
| `upload_status` | `pending`, `attached`, `discarded` |

Adding a question type requires code anyway (a renderer and a settings panel), so the one-line enum migration that goes with it is acceptable.

**Planned for Phase 4 (migration 11):** `linear_scale`, `nps`, `matrix`, `ranking`, `slider`, `image_choice`, `signature`, `location`, `url` and `hidden`, which makes 26 types in all.

---

## 4. Tables

### 4.1 Identity and settings

**`profiles`**: administrator accounts, one per row in `auth.users`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK; FK → `auth.users(id)` ON DELETE CASCADE |
| `email` | citext | NOT NULL, UNIQUE |
| `full_name` | text | |
| `role` | app_role | **NULL by default, meaning no access.** Only `super_admin` grants access. |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `last_sign_in_at` | timestamptz | |
| `created_at`, `updated_at` | timestamptz | |

Triggers:
- `handle_new_auth_user` creates the profile with `role` NULL when an auth user is created.
- `guard_profile_changes` allows only a super administrator to change `role` or `is_active`, and rejects any change that would leave no active super administrator.

**`app_settings`**: a single configuration row

| Column | Type | Rules |
|---|---|---|
| `id` | boolean | PK DEFAULT true, CHECK (`id`), so only one row can exist |
| `organization_name` | text | NOT NULL |
| `logo_path` | text | Object path in the `form-assets` bucket |
| `timezone` | text | NOT NULL DEFAULT `'Asia/Kolkata'`; checked against `pg_timezone_names` |
| `locale` | text | NOT NULL DEFAULT `'en-IN'` |
| `default_phone_country` | text | DEFAULT `'+91'` |
| `week_starts_on` | smallint | DEFAULT 1 (Monday); CHECK 0–6 |
| `require_admin_mfa` | boolean | DEFAULT false. Turn on after enrolling an authenticator. |
| `default_confirmation_message` | text | |
| `audit_retention_days` | int | NULL keeps the audit log forever |
| `updated_at`, `updated_by` | | |

### 4.2 Forms

**`form_categories`**

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `name` | citext | NOT NULL, UNIQUE (for example Construction, HR, Safety) |
| `description` | text | |
| `is_active` | boolean | DEFAULT true |
| `created_at` | timestamptz | |

**`forms`**: a form's identity and how it operates

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `slug` | citext | NOT NULL, UNIQUE; `^[a-z0-9]+(-[a-z0-9]+)*$`, 3–80 characters. Used in the public URL. |
| `category_id` | uuid | FK → `form_categories`; optional |
| `status` | form_status | NOT NULL DEFAULT `'draft'` |
| `current_version_id` | uuid | FK → `form_versions`, DEFERRABLE. The version respondents receive. |
| `access_mode` | form_access_mode | NOT NULL DEFAULT `'public'` |
| `access_code_hash` | text | bcrypt hash; NULL means no access code |
| `opens_at`, `closes_at` | timestamptz | Optional availability window; CHECK `closes_at > opens_at` |
| `reporting_cycle_id` | uuid | FK → `reporting_cycles`; NULL means the form doesn't use periods |
| `requires_site` | boolean | NOT NULL DEFAULT false; CHECK (`NOT requires_site OR reporting_cycle_id IS NOT NULL`) |
| `site_scope` | text | `'all_active'` or `'selected'` (the selection is stored in `form_sites`) |
| `respondent_fields` | jsonb | Which identity fields public respondents fill in, for example `{"name":"required","phone":"optional","email":"hidden"}` |
| `progress_question_key` | text | Analytics: the key of the progress question |
| `issues_question_key` | text | Analytics: the key of the issues question |
| `progress_aggregation` | text | `'simple'` or `'weighted'` |
| `settings` | jsonb | NOT NULL DEFAULT `'{}'`: presentation options, validated by Zod |
| `created_by` | uuid | FK → `profiles` |
| `created_at`, `updated_at`, `first_published_at`, `closed_at`, `archived_at` | timestamptz | |

CHECK (`status <> 'published' OR current_version_id IS NOT NULL`).

**`form_versions`**: what respondents see, frozen once published

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `form_id` | uuid | NOT NULL; FK → `forms` ON DELETE CASCADE. A form can only be deleted while it has no submissions, because `submissions` uses RESTRICT. |
| `version_number` | int | NOT NULL, > 0; UNIQUE (`form_id`, `version_number`) |
| `status` | version_status | NOT NULL DEFAULT `'draft'` |
| `title` | text | NOT NULL, 1–200 characters |
| `description` | text | |
| `cover_image_path` | text | |
| `confirmation_message` | text | |
| `based_on_version_id` | uuid | FK → `form_versions`; the version this one was copied from |
| `change_note` | text | Entered when publishing |
| `revision` | int | NOT NULL DEFAULT 0. Optimistic locking for autosave, so two open tabs can't overwrite each other. |
| `published_at`, `published_by`, `superseded_at` | | |
| `created_at`, `created_by`, `updated_at` | | |

- UNIQUE (`id`, `form_id`) is the target of a composite foreign key from `submissions`.
- Partial unique indexes on `form_id` allow one row WHERE `status = 'draft'` and one row WHERE `status = 'published'`.
- A trigger freezes content columns unless the status is `draft`. After publishing, the only change allowed is published → superseded.

**`questions`**

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `form_version_id` | uuid | NOT NULL; FK → `form_versions` ON DELETE CASCADE |
| `key` | text | NOT NULL; `^[a-z][a-z0-9_]{0,62}$`; UNIQUE (`form_version_id`, `key`). Stays the same across versions. |
| `type` | question_type | NOT NULL |
| `title` | text | NOT NULL; 1 to 500 characters |
| `description` | text | Help text, up to 5,000 characters. For an information block, its text. |
| `placeholder` | text | Up to 200 characters. Only for types whose input shows one (text, email, phone, number, percentage, dropdown) |
| `is_required` | boolean | NOT NULL DEFAULT false; CHECK false for `section` and `info` |
| `position` | int | NOT NULL; UNIQUE (`form_version_id`, `position`) DEFERRABLE INITIALLY DEFERRED, so questions can be reordered in one transaction |
| `default_value` | jsonb | Not used yet (always NULL). When it is, it must pass the type's answer rules |
| `validation` | jsonb | NOT NULL DEFAULT `'{}'`. The type's answer rules, listed below |
| `settings` | jsonb | NOT NULL DEFAULT `'{}'`. The type's presentation options, listed below |
| `visibility` | jsonb | NULL means always shown, the only value before Phase 4. Otherwise `{"match":"all"\|"any","conditions":[{"question":"<key>","op":"equals","value":…}]}`. Conditions may only refer to **earlier** questions, so loops are impossible. A hidden section hides every question up to the next section. |
| `created_at`, `updated_at` | | |

UNIQUE (`form_version_id`, `id`) is the target of a composite foreign key from `submission_answers`. A trigger allows inserts, updates and deletes only while the parent version is a draft.

**Rules and settings by type.** Keys are left out when not set. The schemas in `src/lib/forms/definition.ts` are the source of truth and refuse anything else; `src/lib/forms/answers.ts` turns the rules into answer checks.

| Type | `validation` | `settings` |
|---|---|---|
| `short_text`, `long_text` | `min_length`, `max_length`: 1 to 500 (short) or 5,000 (long), which is also the ceiling when not set | none |
| `number` | `min`, `max`, `decimals` (0 to 6) | `unit`, shown after the box (12 characters at most) |
| `percentage` | `min`, `max` (within 0 to 100), `decimals` (0 to 2) | none |
| `rating` | `scale`: 3 to 10 points, default 5 | `icon` (`star` or `number`), `low_label`, `high_label` |
| `date` | `min`, `max`: a date (`2026-12-31`) or `today`, which moves with the calendar | none |
| `time` | `min`, `max` as `HH:MM`. A minimum after the maximum is a range through midnight (a night shift) | none |
| `single_choice`, `dropdown` | none | `shuffle` |
| `multiple_choice` | `min_selections`, `max_selections` | `shuffle` |
| `yes_no` | none | `yes_label`, `no_label` |
| `file_upload` | `max_files` (1 to 10, default 1), `max_file_mb` (1 to 10, default 10), `accept` (`image`, `pdf`, `document`, `spreadsheet`; default all) | `use_camera`: open the camera on phones |
| `email`, `phone`, `section`, `info` | none | none |

Earlier drafts of this table also listed `step` and `pattern`. `decimals` covers `step`, and `pattern` is left out because a regular expression written in the builder could be slow enough to stall the server.

**`question_options`**

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `question_id` | uuid | NOT NULL; FK → `questions` ON DELETE CASCADE |
| `value` | text | NOT NULL stable code; UNIQUE (`question_id`, `value`) |
| `label` | text | NOT NULL |
| `position` | int | NOT NULL; UNIQUE (`question_id`, `position`) DEFERRABLE |

Answers store the option's `value`, not its label, so relabelling an option in a later version doesn't break analytics. The same immutability trigger applies.

### 4.3 Sites, people and reporting periods

**`sites`**

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK. Everything references this, so the Site ID itself can be corrected later without losing history. |
| `code` | citext | NOT NULL, UNIQUE: the **Site ID** (A1, A2…) |
| `name` | text | NOT NULL |
| `location` | text | |
| `region` | text | Optional grouping, such as a zone or cluster, for filters |
| `contact_name`, `contact_phone`, `contact_email` | text, text, citext | Optional |
| `weight` | numeric(16,2) | Optional, ≥ 0. Used for weighted analytics, for example contract value. |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `active_from` | date | NOT NULL DEFAULT `current_date` |
| `deactivated_at` | timestamptz | CHECK (`is_active = (deactivated_at IS NULL)`) |
| `attributes` | jsonb | NOT NULL DEFAULT `'{}'`; extra columns kept from imports |
| `created_at`, `updated_at`, `created_by` | | |

**`respondents`**: in-charges and other people who submit forms. Not login accounts.

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `full_name` | text | NOT NULL |
| `phone` | text | E.164 format; UNIQUE when present |
| `email` | citext | UNIQUE when present |
| `employee_code` | text | UNIQUE when present |
| `designation`, `department` | text | |
| `is_active` | boolean | NOT NULL DEFAULT true |
| `notes` | text | |
| `created_at`, `updated_at`, `created_by` | | |

**`site_assignments`**: who is responsible for which site, and when

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `site_id` | uuid | NOT NULL; FK → `sites` RESTRICT |
| `respondent_id` | uuid | NOT NULL; FK → `respondents` RESTRICT |
| `role` | text | `'in_charge'` (default) or `'deputy'` |
| `valid_from` | date | NOT NULL DEFAULT `current_date` |
| `valid_to` | date | NULL means current; CHECK ≥ `valid_from` |
| `created_at`, `created_by` | | |

- An exclusion constraint allows **one in-charge per site on any date** (see §5).
- A second exclusion constraint stops the same person having two overlapping assignments to the same site.
- Rahul managing A1–A4 is simply four rows.

**`reporting_cycles`**

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `name` | citext | NOT NULL, UNIQUE, for example "Weekly: construction" |
| `frequency` | reporting_frequency | NOT NULL |
| `timezone` | text | NOT NULL; defaults to the organisation setting |
| `description` | text | |
| `is_active` | boolean | DEFAULT true |
| `created_at`, `updated_at`, `created_by` | | |

**`reporting_periods`**

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `cycle_id` | uuid | NOT NULL; FK → `reporting_cycles` RESTRICT |
| `name` | text | NOT NULL; UNIQUE (`cycle_id`, `name`), for example "Week 1 · 7–13 Dec 2026" |
| `period_start`, `period_end` | date | NOT NULL; CHECK `period_end ≥ period_start` |
| `opens_at` | timestamptz | NOT NULL |
| `deadline_at` | timestamptz | NOT NULL; CHECK `deadline_at > opens_at` |
| `late_until` | timestamptz | NULL means no late reports; otherwise CHECK `late_until > deadline_at` |
| `status` | period_status | NOT NULL DEFAULT `'active'`; used to close a period early or cancel it |
| `notes` | text | |
| `created_at`, `updated_at`, `created_by` | | |

An exclusion constraint stops periods in the same cycle overlapping, ignoring cancelled ones. The **effective state** is computed by the view `reporting_period_states`:

| Condition | Effective state |
|---|---|
| status `cancelled` | cancelled |
| status `closed` | closed |
| now < `opens_at` | upcoming |
| now ≤ `deadline_at` | open |
| now ≤ `late_until` | late |
| otherwise | closed |

**`form_sites`**: used only when `forms.site_scope = 'selected'`

| Column | Type | Rules |
|---|---|---|
| `form_id` | uuid | FK → `forms` CASCADE |
| `site_id` | uuid | FK → `sites` RESTRICT |
| `added_at` | timestamptz | |

The primary key is (`form_id`, `site_id`).

**`form_access_tokens`**: personal links

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `form_id` | uuid | NOT NULL; FK → `forms` CASCADE |
| `respondent_id` | uuid | NOT NULL; FK → `respondents` CASCADE |
| `token_hash` | bytea | NOT NULL, UNIQUE: SHA-256 of the 32-byte token |
| `token_ciphertext` | text | NOT NULL: AES-256-GCM using `TOKEN_ENCRYPTION_KEY`, so you can copy the link again |
| `token_hint` | text | The last 4 characters, to identify the link |
| `expires_at` | timestamptz | Optional |
| `revoked_at`, `revoked_by` | | |
| `last_used_at`, `last_used_ip` | timestamptz, inet | |
| `use_count` | int | DEFAULT 0 |
| `created_at`, `created_by` | | |

A partial unique index on (`form_id`, `respondent_id`) WHERE `revoked_at IS NULL` allows one active link per person per form.

### 4.4 Submissions

**`submissions`**

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `reference_code` | text | NOT NULL, UNIQUE, for example `FF-7K2QX9`. Random, not sequential. |
| `form_id` | uuid | NOT NULL; FK → `forms` RESTRICT |
| `form_version_id` | uuid | NOT NULL; FK (`form_version_id`, `form_id`) → `form_versions (id, form_id)`, so the version must belong to the form |
| `reporting_period_id` | uuid | FK → `reporting_periods` RESTRICT |
| `site_id` | uuid | FK → `sites` RESTRICT |
| `respondent_id` | uuid | FK → `respondents` RESTRICT; set on restricted forms |
| `access_token_id` | uuid | FK → `form_access_tokens` SET NULL |
| `respondent_name`, `respondent_phone`, `respondent_email` | text, text, citext | Typed in by public respondents, or copied from the respondent record |
| `status` | submission_status | NOT NULL DEFAULT `'submitted'` |
| `is_late` | boolean | NOT NULL DEFAULT false |
| `revision` | int | NOT NULL DEFAULT 1 |
| `idempotency_key` | uuid | NOT NULL, UNIQUE |
| `submitted_at` | timestamptz | NOT NULL DEFAULT now() |
| `reviewed_at`, `reviewed_by` | | |
| `client_ip` | inet | |
| `user_agent` | text | |
| `updated_at` | timestamptz | |

- **`CONSTRAINT submissions_one_per_site_per_period UNIQUE (form_id, reporting_period_id, site_id)`**
- CHECK (`site_id IS NULL OR reporting_period_id IS NOT NULL`)
- UNIQUE (`id`, `form_version_id`), the target of the foreign key from answers
- Indexes: (`form_id`, `submitted_at` DESC), (`reporting_period_id`, `site_id`), (`site_id`), (`respondent_id`), (`status`)
- Voiding a report **keeps its site slot occupied**, because the constraint applies unconditionally by design. To let a site report again for the same period, correct the existing report or return it for correction.

**`submission_answers`**

| Column | Type | Rules |
|---|---|---|
| `submission_id` | uuid | Part of the PK. FK (`submission_id`, `form_version_id`) → `submissions (id, form_version_id)` ON DELETE CASCADE. |
| `question_id` | uuid | Part of the PK. FK (`form_version_id`, `question_id`) → `questions (form_version_id, id)`. |
| `form_version_id` | uuid | NOT NULL. Present so both composite keys work, which means an answer can only reference a question from its submission's version. |
| `value` | jsonb | NOT NULL. The canonical value: text, number, boolean, ISO date `"2026-12-08"`, time `"14:30"`, option code or codes, or file IDs. |
| `value_number` | numeric | A numeric copy for number, percentage and rating answers, used for analytics and sorting |
| `created_at` | timestamptz | |

Index on (`question_id`) INCLUDE (`value_number`).

**`submission_files`**

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `form_id` | uuid | NOT NULL; FK |
| `question_id` | uuid | NOT NULL; FK → `questions` |
| `submission_id` | uuid | FK → `submissions` CASCADE; NULL while pending |
| `draft_key` | uuid | NOT NULL. The idempotency key of the submission attempt; only that attempt can attach the file. |
| `storage_path` | text | NOT NULL, UNIQUE |
| `original_name` | text | NOT NULL |
| `mime_type` | text | NOT NULL |
| `size_bytes` | bigint | NOT NULL, > 0 |
| `status` | upload_status | NOT NULL DEFAULT `'pending'` |
| `created_at`, `attached_at` | timestamptz | |

**`submission_revisions`**: the history of corrections

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `submission_id` | uuid | NOT NULL; FK → `submissions` CASCADE |
| `revision` | int | NOT NULL; UNIQUE (`submission_id`, `revision`) |
| `previous_answers` | jsonb | NOT NULL: `{question_key: value}` as it was before the change |
| `previous_site_id` | uuid | Set when the report was moved to another site |
| `reason` | text | NOT NULL |
| `changed_by_type`, `changed_by_id` | actor_type, uuid | |
| `changed_at` | timestamptz | DEFAULT now() |

### 4.5 Audit and infrastructure

**`audit_logs`**: append-only

| Column | Type | Rules |
|---|---|---|
| `id` | bigint | PK, generated identity |
| `occurred_at` | timestamptz | NOT NULL DEFAULT now() |
| `actor_type` | actor_type | NOT NULL |
| `actor_id` | uuid | A profile or respondent ID |
| `actor_label` | text | The email or name at the time |
| `action` | text | For example `form.published`, `submission.created`, `responses.exported`, `auth.sign_in_failed` |
| `entity_type`, `entity_id` | text, uuid | |
| `summary` | text | Human-readable description |
| `changes` | jsonb | `{before, after}` for row changes, with secrets removed |
| `ip`, `user_agent`, `request_id` | inet, text, text | |

Indexes: (`occurred_at` DESC), (`entity_type`, `entity_id`), (`actor_id`), (`action`). A trigger rejects UPDATE and DELETE. Retention clean-up, if you enable it, runs as `postgres` through a dedicated function.

**`private.rate_limits`** (UNLOGGED, because counters don't need to survive a crash)

| Column | Type | Rules |
|---|---|---|
| `bucket_key` | text | For example `submit:ip:<hmac>` or `code:<form>:ip:<hmac>`. The IP is stored hashed. |
| `window_start` | timestamptz | |
| `hits` | int | |

The primary key is (`bucket_key`, `window_start`). It is a fixed-window counter using `INSERT … ON CONFLICT DO UPDATE … RETURNING hits`.

---

## 5. Integrity rules

```sql
-- The mandatory rule: one report per site per reporting period, per form
alter table public.submissions
  add constraint submissions_one_per_site_per_period
  unique (form_id, reporting_period_id, site_id);

-- A site-based report must belong to a reporting period
-- (otherwise a NULL period would let the unique rule above be bypassed)
alter table public.submissions
  add constraint submissions_site_needs_period
  check (site_id is null or reporting_period_id is not null);

-- An answer may only reference a question from the version its submission used
alter table public.submission_answers
  add constraint submission_answers_submission_fk
    foreign key (submission_id, form_version_id)
    references public.submissions (id, form_version_id) on delete cascade,
  add constraint submission_answers_question_fk
    foreign key (form_version_id, question_id)
    references public.questions (form_version_id, id);

-- Periods in the same cycle never overlap
alter table public.reporting_periods
  add constraint reporting_periods_no_overlap
  exclude using gist (cycle_id with =, daterange(period_start, period_end, '[]') with &&)
  where (status <> 'cancelled');

-- One in-charge per site on any given date (valid_to NULL = open-ended)
alter table public.site_assignments
  add constraint site_assignments_one_in_charge
  exclude using gist (site_id with =, daterange(valid_from, valid_to, '[]') with &&)
  where (role = 'in_charge');
```

Further rules enforced by triggers:
- Published and superseded versions, and their questions and options, cannot be changed.
- The audit log is append-only.
- Only a super administrator can change roles, and the last active super administrator cannot be removed.

---

## 6. Row Level Security and privileges

### 6.1 Model

1. **RLS is enabled on every table.** No policy grants anything to `anon`.
2. **Table privileges:** `REVOKE ALL … FROM anon, authenticated` on every table, then grant `authenticated` only what the admin screens need. RLS narrows that to administrators.
3. **Default privileges are revoked**, so any table added later starts closed.
4. **`public_*` functions:** `REVOKE EXECUTE … FROM public, anon, authenticated; GRANT EXECUTE … TO service_role`.
5. **Admin functions** are granted to `authenticated` and begin with `perform private.assert_admin();`.

### 6.2 Policy matrix

| Table group | `anon` | Signed-in non-admin | Administrator | Written by |
|---|---|---|---|---|
| `profiles` | — | Reads own row | Reads all; updates (guarded by trigger) | Sign-up trigger; administrator |
| `app_settings` | — | — | Reads, updates | Administrator |
| `form_categories`, `forms`, `form_versions`, `questions`, `question_options` | — | — | Full access; published versions frozen by trigger | Administrator |
| `reporting_cycles`, `reporting_periods`, `sites`, `respondents`, `site_assignments`, `form_sites` | — | — | Full access; referenced rows can't be hard-deleted | Administrator |
| `form_access_tokens` | — | — | Reads; inserts; updates (revoke only) | Administrator, through a server action |
| `submissions`, `submission_answers`, `submission_files`, `submission_revisions` | — | — | Reads; changes only through correction functions | `public_submit_response` (as `service_role`) |
| `audit_logs` | — | — | Reads only | Triggers and the definer helper |
| `private.*` | Not exposed | Not exposed | Not exposed | Functions only |

### 6.3 The admin check

```sql
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer            -- reads profiles without recursing into profile policies
set search_path = ''
as $$
  select exists (
           select 1
           from public.profiles p
           where p.id = (select auth.uid())
             and p.role = 'super_admin'
             and p.is_active)
     and (   not coalesce((select s.require_admin_mfa from public.app_settings s), false)
          or (select auth.jwt() ->> 'aal') = 'aal2');
$$;

revoke all on function private.is_admin() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;

-- The same pattern on every admin-managed table
create policy "administrators manage sites"
  on public.sites
  for all
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
```

Wrapping the call in `(select …)` makes Postgres evaluate it once per statement rather than once per row.

### 6.4 Creating the first super administrator

1. In Supabase, go to **Authentication → Sign In / Providers** and turn off "Allow new users to sign up".
2. Go to **Authentication → Users → Add user** and create your account with email and password, marked as confirmed.
3. In the **SQL editor**, which runs as the `postgres` role, run:

```sql
select private.bootstrap_super_admin('you@yourcompany.com');
-- Refuses to run if an active super administrator already exists.
```

The same steps are the **recovery procedure** if the administrator account is ever lost. They need access to the Supabase project owner account, which is why that account should belong to the company.

---

## 7. Database functions

### 7.1 Admin functions (EXECUTE granted to `authenticated`; each one checks for an administrator first)

| Function | Purpose | Phase |
|---|---|---|
| `create_form(slug, title, category_id, description)` | Creates a form and its empty first draft | 3 (built) |
| `save_form_draft(version_id, expected_revision, definition jsonb)` | Autosave. Replaces a draft's text, questions and options in one transaction and returns the new revision. Refuses a stale revision, a version that isn't a draft, and questions that belong to another version. | 3 (built) |
| `create_draft_version(form_id)` | Returns the form's draft, or copies the live version into draft v(n+1) with new question IDs and the same keys | 3 (built) |
| `publish_form_version(version_id, expected_revision, change_note)` | Checks the draft (a question to answer, enough options, keys that keep their kind of answer), supersedes the live version and puts the draft live. `expected_revision` is the revision the administrator reviewed, so later edits aren't published unseen. | 3 (built) |
| `duplicate_form(form_id, new_slug, new_title)` | Copies a form's latest content (its draft, otherwise its live version) into a new draft form. Not copied: the access code, the dates and the cover image. | 3 (built) |
| `set_form_status(form_id, status)` | Unpublish, close, reopen, archive or restore: published → draft, closed or archived; draft → published (if a version went live before) or archived; closed → published or archived; archived → draft | 3 (built) |
| `get_form_version(version_id)` | One version as the builder edits it: the form's link name and status, the version's status and revision, its content in the shape of the app's form model, and the kind of answer each key took in earlier versions (for the publish checks) | 3 (built) |
| `list_forms(search, status, category_id, sort, limit, offset)` | The forms list: one page of forms with their title (the draft's, otherwise the live version's), category, live and draft version numbers, questions to answer, responses that weren't voided and the last response, plus the number of matches and the number of forms in each status. Search matches the title or link name. With no status, archived forms are left out. Sorts by last edit, creation, title or responses (`invalid_sort` otherwise); pages hold 1 to 100 forms. | 3 (built) |
| `get_form_overview(form_id)` | A form's page: its status, title and description, category, dates, question and response counts, and every version, newest first, with each one's questions, responses and change note | 3 (built) |
| `import_sites(rows jsonb, options jsonb)` | Validates and upserts sites by Site ID, matches or creates in-charges and creates assignments. Returns a result for every row. | 6 |
| `generate_reporting_periods(cycle_id, first_start, count, open_offset, deadline_offset, late_window)` | Creates periods in bulk, for example 52 weeks | 6 |
| `store_access_tokens(form_id, tokens jsonb)` | Saves hashed and encrypted tokens that the server generated | 6 |
| `correct_submission(submission_id, answers jsonb, reason)` | Saves the old answers to the revision history, then applies the corrected answers | 7 |
| `move_submission_site(submission_id, new_site_id, reason)` | Moves a report to the correct site; the unique rule still applies | 7 |
| `set_submission_status(submission_id, status, note)` | Review, flag, return for correction, or void | 7 |
| `dashboard_overview(form_id, period_id)` | Figures for the Overview page | 8 |
| `analytics_period_summary`, `analytics_trend`, `analytics_site_progress`, `analytics_in_charges`, `analytics_issues` | Analytics queries (definitions in the architecture document, §6) | 8 |

The form functions (migrations 09 and 10) run as the calling administrator (SECURITY INVOKER), so row level security, the version guards and the audit triggers apply exactly as they do to direct table access. A refusal the app should explain raises `P0001` with a plain message and a stable code in `HINT`: `not_found`, `not_a_draft`, `stale_revision`, `invalid_definition`, `cannot_publish`, `invalid_status_change`, `form_archived` or `invalid_sort`. A link name in use fails with `23505` on `forms_slug_key`. Archived forms are read-only until restored. Locks are taken form first, then version, so no two functions wait on each other in opposite orders. The read functions (`get_form_version`, `list_forms`, `get_form_overview`) are STABLE and only read, so they never wait on those locks.

### 7.2 Public functions (EXECUTE granted to `service_role` only; SECURITY INVOKER)

| Function | Purpose | Phase |
|---|---|---|
| `public_get_form(slug)` | The live version's definition, availability and open periods (safe fields only) | 5 |
| `public_resolve_access_token(token_hash, slug)` | Validates a personal link and records its use | 6 |
| `public_verify_access_code(slug, code, rate_key)` | Checks the code against its bcrypt hash, with rate limiting | 5 |
| `public_list_eligible_sites(form_id, period_id, respondent_id)` | Returns only `id`, `code` and `name` | 6 |
| `public_create_upload(form_id, question_id, draft_key, name, mime, size, rate_key)` | Registers a pending file | 5 |
| `public_submit_response(payload jsonb, rate_key)` | The atomic submission (§8) | 5 |

### 7.3 Private helpers (schema `private`, never exposed)

`is_admin()`, `assert_admin()`, `bootstrap_super_admin(email)`, `write_audit(…)` (SECURITY DEFINER), `check_rate_limit(key, max_hits, window_seconds)`, `new_reference_code()`, `touch_updated_at()`, and the guard and audit trigger functions. From migration 09: `answer_kind(type)` (the kind of value a type's answers are, matching the app's `answerKind`), `refuse(code, message)` (raises a refusal) and `copy_questions(from_version, to_version)`.

### 7.4 Functions built in Phase 1

| Function | Who can call it | Purpose |
|---|---|---|
| `public.current_admin_status()` | `authenticated` | Returns the caller's own access: `is_admin`, `role`, `is_active`, `mfa_required`, `aal`, `email`, `full_name`. A signed-in user who isn't an administrator can't read `app_settings`, so this is how the app tells "needs two-factor sign-in" apart from "no access". |
| `public.log_admin_event(action, entity_type, entity_id, summary, details)` | `authenticated` (administrators only, checked inside) | Records an event that isn't a row change, such as an export. |
| `public.record_auth_event(action, email, user_id, ip, user_agent, request_id, details)` | `service_role` only | Records sign-in, sign-out, failed sign-in and password events. Accepts a fixed list of `auth.*` actions. Called by the server with the secret key, because a failed sign-in has no session. |
| `private.is_admin()` | `authenticated`, `service_role` | True for an active super administrator; when "Require MFA" is on, only with a two-factor (`aal2`) session. |

Audit entries capture the client IP, user agent and request ID from headers the server forwards on every database request (`x-formflow-client-ip`, `x-formflow-user-agent`, `x-request-id`), read in SQL through PostgREST's `request.headers` setting.

---

## 8. The submission transaction (outline)

```sql
create function public.public_submit_response(p jsonb, p_rate_key text)
returns jsonb
language plpgsql
security invoker              -- runs as service_role; a stray grant to anon would fail closed
set search_path = ''
as $$
declare
  v_key        uuid := (p->>'idempotency_key')::uuid;
  v_sub_id     uuid;
  v_ref        text;
  v_constraint text;
begin
  -- 0. Retry of an earlier attempt? Return the original receipt.
  select id, reference_code into v_sub_id, v_ref
  from public.submissions where idempotency_key = v_key;
  if found then
    return jsonb_build_object('ok', true, 'reference', v_ref, 'replayed', true);
  end if;

  -- 1. Rate limit. The counter commits even when the submission is refused.
  if not private.check_rate_limit(p_rate_key, 30, 600) then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;

  -- 2. Form is published and inside its window. The version belongs to the form and is
  --    live, or was superseded less than 24 hours ago (otherwise VERSION_RETIRED).
  -- 3. Period belongs to the form's cycle and is open or in its late window
  --    (otherwise PERIOD_CLOSED). Sets is_late.
  -- 4. Site is active and in scope. On restricted forms it is assigned to the respondent
  --    bound to the token for this period (otherwise SITE_NOT_ELIGIBLE).

  -- 5. Insert. The unique constraint decides between concurrent requests.
  begin
    insert into public.submissions (/* … */) values (/* … */)
    returning id, reference_code into v_sub_id, v_ref;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'submissions_idempotency_key_key' then   -- same attempt arrived twice
      select reference_code into v_ref from public.submissions where idempotency_key = v_key;
      return jsonb_build_object('ok', true, 'reference', v_ref, 'replayed', true);
    end if;
    return jsonb_build_object('ok', false, 'code', 'SITE_ALREADY_SUBMITTED');
  end;

  -- 6. Insert answers (the composite foreign keys guarantee they belong to this version),
  --    attach pending files with the same draft key, write the audit entry.
  return jsonb_build_object('ok', true, 'reference', v_ref);
end;
$$;

revoke execute on function public.public_submit_response(jsonb, text) from public, anon, authenticated;
grant execute on function public.public_submit_response(jsonb, text) to service_role;
```

When two requests race for the same site, the second waits on the unique index until the first commits, then receives `unique_violation`. That becomes `SITE_ALREADY_SUBMITTED` and nothing from the losing request is written.

---

## 9. Storage buckets

| Bucket | Access | Limits | Object path |
|---|---|---|---|
| `form-assets` | Anyone can read; only administrators can write (Storage RLS) | 2 MB; PNG, JPEG, WebP | `forms/{form_id}/{uuid}.{ext}`, `branding/{uuid}.{ext}` |
| `submission-files` | Private. Uploads use signed upload URLs issued by the server; administrators read through 5-minute signed URLs. | 10 MB by default, and lower per question if set; JPEG, PNG, WebP, HEIC, PDF, XLSX, DOCX | `submissions/{form_id}/{yyyy}/{mm}/{file_id}.{ext}` |

---

## 10. Migration files

Phase 1 creates migrations 01–08. Later phases add the functions they need.

| File | Contents | Phase |
|---|---|---|
| `…_01_extensions_and_types.sql` | Extensions, enums, `private` schema, `touch_updated_at` | 1 |
| `…_02_identity_and_settings.sql` | `profiles`, `app_settings` (with its row), auth-user sync triggers, role guard (protects the last active super administrator), `is_admin`, `admin_mfa_required`, `assert_admin`, `current_admin_status()`, `bootstrap_super_admin` | 1 |
| `…_03_master_data.sql` | Sites, respondents, assignments, cycles, periods and the `reporting_period_states` view (`period_state` enum) | 1 |
| `…_04_forms.sql` | Categories (with the five defaults), forms, versions, questions, options, immutability triggers, `form_sites`, access tokens | 1 |
| `…_05_submissions.sql` | Submissions, answers, files, revisions, constraints, indexes | 1 |
| `…_06_audit.sql` | `audit_logs`, append-only trigger, `write_audit`, row-change audit triggers (secret columns stored as `"[redacted]"`, noise columns such as `last_used_at` ignored), `log_admin_event`, `record_auth_event` | 1 |
| `…_07_security.sql` | Enable RLS, policies, grants and revokes, default privileges | 1 |
| `…_08_storage.sql` | Buckets and storage policies | 1 |
| `…_09_form_functions.sql` | `create_form`, `save_form_draft`, `create_draft_version`, `publish_form_version`, `duplicate_form`, `set_form_status`, `get_form_version`, and the helpers `answer_kind`, `refuse` and `copy_questions` | 3 |
| `…_10_form_queries.sql` | `list_forms` and `get_form_overview`, which read the forms list and a form's page | 3 |
| `…_11_question_types_and_design.sql` | The ten new question types, form formats and design settings, templates | 4 |
| `…_12_public_functions.sql` | Public functions, the rate limiter and upload cleanup | 5 |
| `…_13_master_data_functions.sql` | People and site import, period generation | 6 |
| `…_14_response_functions.sql` | Correction, move and status functions | 7 |
| `…_15_analytics.sql` | Analytics and dashboard functions | 8 |
| `…_16_automation.sql` | Alert settings, audit-log retention, scheduled-job bookkeeping | 9 |

`supabase/seed.sql` holds **development data only** (empty in Phase 1; sample sites and periods arrive in Phase 6). It is loaded only by `supabase db reset` on a local stack, never in production, and no production component ever reads hardcoded data. The form categories are created by migration 04, not the seed.

The migrations are tested offline: `npm run test:db` applies all of them to an in-process PostgreSQL (PGlite) with a small Supabase shim (`auth.users`, `auth.uid()`, roles, `storage`), then checks the RLS matrix, grants, integrity rules and audit capture. No Docker or Supabase project is needed.
