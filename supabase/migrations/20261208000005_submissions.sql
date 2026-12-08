-- =============================================================================
-- FormFlow · migration 05 · submissions, answers, files, revisions
-- =============================================================================
-- Design: docs/02-database.md §4.4 and §5.

-- Reference codes such as FF-7K2Q-X9AB: random, not sequential, and free of
-- look-alike characters (no 0/O, no 1/I). 32 symbols, so no modulo bias.
create function private.new_reference_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes    bytea := extensions.gen_random_bytes(8);
  v_code     text := '';
begin
  for i in 0..7 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    if i = 3 then
      v_code := v_code || '-';
    end if;
  end loop;
  return 'FF-' || v_code;
end;
$$;

-- -----------------------------------------------------------------------------
-- submissions
-- -----------------------------------------------------------------------------
create table public.submissions (
  id                  uuid primary key default gen_random_uuid(),
  reference_code      text not null default private.new_reference_code(),
  form_id             uuid not null references public.forms (id) on delete restrict,
  form_version_id     uuid not null,
  reporting_period_id uuid references public.reporting_periods (id) on delete restrict,
  site_id             uuid references public.sites (id) on delete restrict,
  respondent_id       uuid references public.respondents (id) on delete restrict,
  access_token_id     uuid references public.form_access_tokens (id) on delete set null,
  respondent_name     text,
  respondent_phone    text,
  respondent_email    extensions.citext,
  status              public.submission_status not null default 'submitted',
  is_late             boolean not null default false,
  revision            integer not null default 1,
  idempotency_key     uuid not null,
  submitted_at        timestamptz not null default now(),
  reviewed_at         timestamptz,
  reviewed_by         uuid references public.profiles (id) on delete set null,
  review_note         text,
  client_ip           inet,
  user_agent          text,
  updated_at          timestamptz not null default now(),
  constraint submissions_reference_code_key unique (reference_code),
  constraint submissions_idempotency_key_key unique (idempotency_key),
  -- THE MANDATORY RULE: one report per site per reporting period, per form.
  -- Enforced atomically by a unique index, so concurrent submissions for the same
  -- site and period cannot both succeed.
  constraint submissions_one_per_site_per_period unique (form_id, reporting_period_id, site_id),
  -- A site-based report must belong to a period; otherwise a NULL period would
  -- let the rule above be bypassed (NULLs are never equal in a unique index).
  constraint submissions_site_needs_period check (site_id is null or reporting_period_id is not null),
  -- The version must belong to the same form.
  constraint submissions_version_fk foreign key (form_version_id, form_id)
    references public.form_versions (id, form_id),
  -- Target of the composite foreign key from submission_answers.
  constraint submissions_id_version_key unique (id, form_version_id),
  constraint submissions_revision_positive check (revision >= 1),
  constraint submissions_respondent_name_length check (
    respondent_name is null or char_length(respondent_name) between 1 and 200),
  constraint submissions_respondent_phone_format check (
    respondent_phone is null or respondent_phone ~ '^\+[1-9][0-9]{6,14}$'),
  constraint submissions_review_note_length check (review_note is null or char_length(review_note) <= 2000),
  constraint submissions_user_agent_length check (user_agent is null or char_length(user_agent) <= 512)
);

comment on table public.submissions is
  'One row per report. UNIQUE (form_id, reporting_period_id, site_id) enforces one report per site per period.';
comment on constraint submissions_one_per_site_per_period on public.submissions is
  'Mandatory business rule: one report per site per reporting period for each form.';

create index submissions_form_submitted_idx on public.submissions (form_id, submitted_at desc);
create index submissions_period_site_idx on public.submissions (reporting_period_id, site_id);
create index submissions_site_idx on public.submissions (site_id);
create index submissions_respondent_idx on public.submissions (respondent_id);
create index submissions_status_idx on public.submissions (status);
create index submissions_version_idx on public.submissions (form_version_id);

create trigger submissions_touch_updated_at
  before update on public.submissions
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- submission_answers: one row per answered question
-- -----------------------------------------------------------------------------
create table public.submission_answers (
  submission_id   uuid not null,
  question_id     uuid not null,
  form_version_id uuid not null,
  value           jsonb not null,
  value_number    numeric,
  created_at      timestamptz not null default now(),
  primary key (submission_id, question_id),
  -- Together these two keys guarantee an answer only references a question from
  -- the version its submission used.
  constraint submission_answers_submission_fk foreign key (submission_id, form_version_id)
    references public.submissions (id, form_version_id) on delete cascade,
  constraint submission_answers_question_fk foreign key (form_version_id, question_id)
    references public.questions (form_version_id, id)
);

comment on column public.submission_answers.value is
  'Canonical answer: text, number, boolean, ISO date, "HH:MM" time, option code(s) or file IDs.';
comment on column public.submission_answers.value_number is
  'Numeric copy for number, percentage and rating answers (analytics and sorting).';

create index submission_answers_question_idx
  on public.submission_answers (question_id) include (value_number);

-- -----------------------------------------------------------------------------
-- submission_files: uploads, pending until their submission is saved
-- -----------------------------------------------------------------------------
create table public.submission_files (
  id            uuid primary key default gen_random_uuid(),
  form_id       uuid not null references public.forms (id) on delete cascade,
  question_id   uuid not null references public.questions (id) on delete cascade,
  submission_id uuid references public.submissions (id) on delete cascade,
  draft_key     uuid not null,
  storage_path  text not null,
  original_name text not null,
  mime_type     text not null,
  size_bytes    bigint not null,
  status        public.upload_status not null default 'pending',
  created_at    timestamptz not null default now(),
  attached_at   timestamptz,
  constraint submission_files_storage_path_key unique (storage_path),
  constraint submission_files_attached_consistent check ((status = 'attached') = (submission_id is not null)),
  constraint submission_files_original_name_length check (char_length(original_name) between 1 and 255),
  constraint submission_files_mime_type_length check (char_length(mime_type) between 3 and 127),
  constraint submission_files_size_positive check (size_bytes > 0)
);

comment on column public.submission_files.draft_key is
  'Idempotency key of the submission attempt; only that attempt can attach the file.';

create index submission_files_submission_idx on public.submission_files (submission_id);
create index submission_files_draft_key_idx on public.submission_files (draft_key);
create index submission_files_pending_idx on public.submission_files (created_at) where status = 'pending';

-- -----------------------------------------------------------------------------
-- submission_revisions: history of corrections
-- -----------------------------------------------------------------------------
create table public.submission_revisions (
  id               uuid primary key default gen_random_uuid(),
  submission_id    uuid not null references public.submissions (id) on delete cascade,
  revision         integer not null,
  previous_answers jsonb not null,
  previous_site_id uuid references public.sites (id) on delete restrict,
  reason           text not null,
  changed_by_type  public.actor_type not null,
  changed_by_id    uuid,
  changed_at       timestamptz not null default now(),
  constraint submission_revisions_revision_key unique (submission_id, revision),
  constraint submission_revisions_revision_positive check (revision >= 1),
  constraint submission_revisions_previous_answers_object check (jsonb_typeof(previous_answers) = 'object'),
  constraint submission_revisions_reason_length check (char_length(reason) between 3 and 1000)
);

comment on table public.submission_revisions is 'Answers as they were before each correction.';
