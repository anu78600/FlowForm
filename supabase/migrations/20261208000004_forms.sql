-- =============================================================================
-- FormFlow · migration 04 · forms, versions, questions, options, links
-- =============================================================================
-- Design: docs/02-database.md §4.2 and §4.3 (form_sites, form_access_tokens).

-- -----------------------------------------------------------------------------
-- form_categories
-- -----------------------------------------------------------------------------
create table public.form_categories (
  id          uuid primary key default gen_random_uuid(),
  name        extensions.citext not null,
  description text,
  is_active   boolean not null default true,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint form_categories_name_key unique (name),
  constraint form_categories_name_length check (char_length(name::text) between 1 and 60),
  constraint form_categories_description_length check (description is null or char_length(description) <= 500)
);

comment on table public.form_categories is 'Groups forms in lists and filters. Managed in Settings.';

create trigger form_categories_touch_updated_at
  before update on public.form_categories
  for each row execute function private.touch_updated_at();

-- Starting categories: reference data the administrator can rename or retire.
insert into public.form_categories (name, position) values
  ('Construction', 1),
  ('Safety', 2),
  ('HR', 3),
  ('Administration', 4),
  ('Feedback', 5);

-- -----------------------------------------------------------------------------
-- forms: identity and operation of a form
-- -----------------------------------------------------------------------------
create table public.forms (
  id                    uuid primary key default gen_random_uuid(),
  slug                  extensions.citext not null,
  category_id           uuid references public.form_categories (id) on delete set null,
  status                public.form_status not null default 'draft',
  current_version_id    uuid,
  access_mode           public.form_access_mode not null default 'public',
  access_code_hash      text,
  opens_at              timestamptz,
  closes_at             timestamptz,
  reporting_cycle_id    uuid references public.reporting_cycles (id) on delete restrict,
  requires_site         boolean not null default false,
  site_scope            text not null default 'all_active',
  respondent_fields     jsonb not null
                          default '{"name": "required", "phone": "optional", "email": "hidden"}'::jsonb,
  progress_question_key text,
  issues_question_key   text,
  progress_aggregation  text not null default 'simple',
  settings              jsonb not null default '{}'::jsonb,
  created_by            uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  first_published_at    timestamptz,
  closed_at             timestamptz,
  archived_at           timestamptz,
  constraint forms_slug_key unique (slug),
  constraint forms_slug_format check (
    slug::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug::text) between 3 and 80),
  constraint forms_window check (opens_at is null or closes_at is null or closes_at > opens_at),
  constraint forms_site_needs_cycle check (not requires_site or reporting_cycle_id is not null),
  constraint forms_site_scope_check check (site_scope in ('all_active', 'selected')),
  constraint forms_progress_aggregation_check check (progress_aggregation in ('simple', 'weighted')),
  constraint forms_published_has_version check (status <> 'published' or current_version_id is not null),
  constraint forms_access_code_hash_format check (access_code_hash is null or access_code_hash like '$2%'),
  constraint forms_analytics_keys_format check (
    (progress_question_key is null or progress_question_key ~ '^[a-z][a-z0-9_]{0,62}$')
    and (issues_question_key is null or issues_question_key ~ '^[a-z][a-z0-9_]{0,62}$')),
  constraint forms_respondent_fields_object check (jsonb_typeof(respondent_fields) = 'object'),
  constraint forms_settings_object check (jsonb_typeof(settings) = 'object')
);

comment on table public.forms is 'A form''s identity and operation. Its content lives in form_versions.';
comment on column public.forms.current_version_id is 'The version respondents receive.';
comment on column public.forms.access_code_hash is 'bcrypt hash of the optional access code. Never returned to browsers.';

create index forms_category_idx on public.forms (category_id);
create index forms_cycle_idx on public.forms (reporting_cycle_id);
create index forms_status_idx on public.forms (status);

create trigger forms_touch_updated_at
  before update on public.forms
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- form_versions: what respondents see, frozen once published
-- -----------------------------------------------------------------------------
create table public.form_versions (
  id                   uuid primary key default gen_random_uuid(),
  form_id              uuid not null references public.forms (id) on delete cascade,
  version_number       integer not null,
  status               public.version_status not null default 'draft',
  title                text not null,
  description          text,
  cover_image_path     text,
  confirmation_message text,
  -- NO ACTION (not SET NULL): deleting a form removes all its versions in one
  -- statement, and an UPDATE here would collide with the immutability guard.
  based_on_version_id  uuid references public.form_versions (id),
  change_note          text,
  revision             integer not null default 0,
  published_at         timestamptz,
  published_by         uuid references public.profiles (id) on delete set null,
  superseded_at        timestamptz,
  created_at           timestamptz not null default now(),
  created_by           uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at           timestamptz not null default now(),
  constraint form_versions_number_key unique (form_id, version_number),
  constraint form_versions_id_form_key unique (id, form_id),
  constraint form_versions_number_positive check (version_number > 0),
  constraint form_versions_revision_non_negative check (revision >= 0),
  constraint form_versions_title_length check (char_length(title) between 1 and 200),
  constraint form_versions_description_length check (description is null or char_length(description) <= 5000),
  constraint form_versions_confirmation_length check (
    confirmation_message is null or char_length(confirmation_message) <= 2000),
  constraint form_versions_change_note_length check (change_note is null or char_length(change_note) <= 1000),
  constraint form_versions_published_at_set check (status = 'draft' or published_at is not null),
  constraint form_versions_superseded_at_set check (status <> 'superseded' or superseded_at is not null)
);

comment on table public.form_versions is
  'Versioned content of a form. Read-only once published; the only later change is published -> superseded.';
comment on column public.form_versions.revision is 'Optimistic-locking counter for autosave.';

-- At most one draft and one published version per form.
create unique index form_versions_one_draft on public.form_versions (form_id) where status = 'draft';
create unique index form_versions_one_published on public.form_versions (form_id) where status = 'published';

create trigger form_versions_touch_updated_at
  before update on public.form_versions
  for each row execute function private.touch_updated_at();

-- The live version must belong to the same form.
alter table public.forms
  add constraint forms_current_version_fk
  foreign key (current_version_id, id) references public.form_versions (id, form_id)
  deferrable initially deferred;

-- -----------------------------------------------------------------------------
-- questions and question_options
-- -----------------------------------------------------------------------------
create table public.questions (
  id              uuid primary key default gen_random_uuid(),
  form_version_id uuid not null references public.form_versions (id) on delete cascade,
  key             text not null,
  type            public.question_type not null,
  title           text not null,
  description     text,
  placeholder     text,
  is_required     boolean not null default false,
  position        integer not null,
  default_value   jsonb,
  validation      jsonb not null default '{}'::jsonb,
  settings        jsonb not null default '{}'::jsonb,
  visibility      jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint questions_key_format check (key ~ '^[a-z][a-z0-9_]{0,62}$'),
  constraint questions_key_unique unique (form_version_id, key),
  constraint questions_position_unique unique (form_version_id, position) deferrable initially deferred,
  constraint questions_version_id_key unique (form_version_id, id),
  constraint questions_position_non_negative check (position >= 0),
  constraint questions_title_length check (char_length(title) between 1 and 500),
  constraint questions_description_length check (description is null or char_length(description) <= 5000),
  constraint questions_placeholder_length check (placeholder is null or char_length(placeholder) <= 200),
  constraint questions_display_not_required check (not (type in ('section', 'info') and is_required)),
  constraint questions_validation_object check (jsonb_typeof(validation) = 'object'),
  constraint questions_settings_object check (jsonb_typeof(settings) = 'object'),
  constraint questions_visibility_object check (visibility is null or jsonb_typeof(visibility) = 'object')
);

comment on column public.questions.key is 'Stable identifier, unchanged across versions. Used by analytics and exports.';

create trigger questions_touch_updated_at
  before update on public.questions
  for each row execute function private.touch_updated_at();

create table public.question_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  value       text not null,
  label       text not null,
  position    integer not null,
  created_at  timestamptz not null default now(),
  constraint question_options_value_key unique (question_id, value),
  constraint question_options_position_key unique (question_id, position) deferrable initially deferred,
  constraint question_options_value_format check (value ~ '^[a-z0-9][a-z0-9_-]{0,62}$'),
  constraint question_options_label_length check (char_length(label) between 1 and 300),
  constraint question_options_position_non_negative check (position >= 0)
);

comment on column public.question_options.value is
  'Stable code stored in answers, so relabelling an option never breaks analytics.';

-- -----------------------------------------------------------------------------
-- Immutability guards. SECURITY DEFINER so the status lookups see every row
-- regardless of the caller's row-level security.
-- -----------------------------------------------------------------------------
create function private.guard_form_version_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'New versions must start as drafts.' using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Allowed for drafts, and for any version when its whole form is being deleted.
    if old.status = 'draft' or not exists (select 1 from public.forms f where f.id = old.form_id) then
      return old;
    end if;
    raise exception 'Version % is % and cannot be deleted.', old.version_number, old.status
      using errcode = '42501';
  end if;

  -- UPDATE
  if new.form_id <> old.form_id or new.version_number <> old.version_number then
    raise exception 'A version cannot move to another form or change its number.' using errcode = '42501';
  end if;

  -- Clearing references to a deleted administrator account (ON DELETE SET NULL)
  -- is the one change allowed on any version.
  if (to_jsonb(new) - array['created_by', 'published_by', 'updated_at'])
       = (to_jsonb(old) - array['created_by', 'published_by', 'updated_at'])
     and (new.created_by is null or new.created_by = old.created_by)
     and (new.published_by is null or new.published_by = old.published_by) then
    return new;
  end if;

  if old.status = 'draft' then
    if new.status = 'superseded' then
      raise exception 'A draft can only be published, not superseded.' using errcode = '42501';
    end if;
    return new;
  end if;

  if old.status = 'published' and new.status = 'superseded' then
    if (to_jsonb(new) - array['status', 'superseded_at', 'updated_at'])
       is distinct from (to_jsonb(old) - array['status', 'superseded_at', 'updated_at']) then
      raise exception 'A published version is read-only. Only its status can change to superseded.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  raise exception 'Version % is % and cannot be changed. Create a new draft instead.',
    old.version_number, old.status
    using errcode = '42501';
end;
$$;

create trigger form_versions_guard
  before insert or update or delete on public.form_versions
  for each row execute function private.guard_form_version_changes();

create function private.guard_question_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.version_status;
begin
  if tg_op = 'UPDATE' and new.form_version_id <> old.form_version_id then
    raise exception 'A question cannot move to another version.' using errcode = '42501';
  end if;

  select v.status into v_status
  from public.form_versions v
  where v.id = case when tg_op = 'DELETE' then old.form_version_id else new.form_version_id end;

  if not found then
    -- The parent version is being deleted (cascade), or the foreign key will reject the row.
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if v_status <> 'draft' then
    raise exception 'Questions in a % version cannot be changed. Create a new draft instead.', v_status
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger questions_guard
  before insert or update or delete on public.questions
  for each row execute function private.guard_question_changes();

create function private.guard_question_option_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.version_status;
begin
  if tg_op = 'UPDATE' and new.question_id <> old.question_id then
    raise exception 'An option cannot move to another question.' using errcode = '42501';
  end if;

  select v.status into v_status
  from public.questions q
  join public.form_versions v on v.id = q.form_version_id
  where q.id = case when tg_op = 'DELETE' then old.question_id else new.question_id end;

  if not found then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if v_status <> 'draft' then
    raise exception 'Options in a % version cannot be changed. Create a new draft instead.', v_status
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger question_options_guard
  before insert or update or delete on public.question_options
  for each row execute function private.guard_question_option_changes();

-- -----------------------------------------------------------------------------
-- form_sites: the selected sites when forms.site_scope = 'selected'
-- -----------------------------------------------------------------------------
create table public.form_sites (
  form_id  uuid not null references public.forms (id) on delete cascade,
  site_id  uuid not null references public.sites (id) on delete restrict,
  added_at timestamptz not null default now(),
  primary key (form_id, site_id)
);

create index form_sites_site_idx on public.form_sites (site_id);

-- -----------------------------------------------------------------------------
-- form_access_tokens: personal links. Only hashes and ciphertext are stored.
-- -----------------------------------------------------------------------------
create table public.form_access_tokens (
  id               uuid primary key default gen_random_uuid(),
  form_id          uuid not null references public.forms (id) on delete cascade,
  respondent_id    uuid not null references public.respondents (id) on delete cascade,
  token_hash       bytea not null,
  token_ciphertext text not null,
  token_hint       text not null,
  expires_at       timestamptz,
  revoked_at       timestamptz,
  revoked_by       uuid references public.profiles (id) on delete set null,
  last_used_at     timestamptz,
  last_used_ip     inet,
  use_count        integer not null default 0,
  created_at       timestamptz not null default now(),
  created_by       uuid default auth.uid() references public.profiles (id) on delete set null,
  constraint form_access_tokens_hash_key unique (token_hash),
  constraint form_access_tokens_hash_length check (octet_length(token_hash) = 32),
  constraint form_access_tokens_hint_length check (char_length(token_hint) between 2 and 8),
  constraint form_access_tokens_use_count_non_negative check (use_count >= 0)
);

comment on table public.form_access_tokens is
  'Personal links. token_hash is SHA-256 of the token; token_ciphertext is AES-256-GCM so the link can be copied again.';

-- One active link per person per form.
create unique index form_access_tokens_one_active
  on public.form_access_tokens (form_id, respondent_id)
  where revoked_at is null;

create index form_access_tokens_form_idx on public.form_access_tokens (form_id);
create index form_access_tokens_respondent_idx on public.form_access_tokens (respondent_id);
