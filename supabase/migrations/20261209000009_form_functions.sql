-- =============================================================================
-- FormFlow · migration 09 · form builder functions
-- =============================================================================
-- Design: docs/02-database.md §7.1.
--   * SECURITY INVOKER: each function runs as the signed-in administrator, so
--     row level security, the immutability guards (migration 04) and the audit
--     triggers (migration 06) apply exactly as they do to direct table access.
--     Each starts with private.assert_admin() for a clear refusal.
--   * A refusal the app should explain raises P0001 with a plain message and a
--     stable code in HINT: not_found, not_a_draft, stale_revision,
--     invalid_definition, cannot_publish, invalid_status_change, form_archived.
--   * The app checks a definition with the same Zod schema before saving it
--     (src/lib/forms/definition.ts). These functions enforce what the database
--     must guarantee whatever a caller sends.
--   * Locks are taken form first, then version, so two functions never wait
--     on each other in opposite orders.

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- The kind of value a type's answers are. A question key keeps its kind from one
-- version to the next, so analytics never mix numbers with text. Mirrors
-- QUESTION_TYPE_INFO[type].answerKind in src/lib/forms/question-types.ts.
create function private.answer_kind(p_type public.question_type)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'short_text'      then 'text'
    when 'long_text'       then 'text'
    when 'email'           then 'text'
    when 'phone'           then 'text'
    when 'number'          then 'number'
    when 'percentage'      then 'number'
    when 'rating'          then 'number'
    when 'date'            then 'date'
    when 'time'            then 'time'
    when 'single_choice'   then 'choice'
    when 'dropdown'        then 'choice'
    when 'multiple_choice' then 'choices'
    when 'yes_no'          then 'boolean'
    when 'file_upload'     then 'files'
    else 'none'
  end;
$$;

-- Raises a refusal the app turns into a message: P0001, the message, and the
-- code in HINT.
create function private.refuse(p_code text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_message, hint = p_code;
end;
$$;

-- Copies a version's questions and options into another version, with new IDs
-- and the same keys.
create function private.copy_questions(p_from_version uuid, p_to_version uuid)
returns void
language sql
set search_path = ''
as $$
  with copied as (
    insert into public.questions (
      form_version_id, key, type, title, description, placeholder, is_required, position,
      default_value, validation, settings, visibility)
    select p_to_version, q.key, q.type, q.title, q.description, q.placeholder, q.is_required, q.position,
           q.default_value, q.validation, q.settings, q.visibility
    from public.questions q
    where q.form_version_id = p_from_version
    returning id, key
  )
  insert into public.question_options (question_id, value, label, position)
  select c.id, o.value, o.label, o.position
  from copied c
  join public.questions q on q.form_version_id = p_from_version and q.key = c.key
  join public.question_options o on o.question_id = q.id;
$$;

-- -----------------------------------------------------------------------------
-- create_form: a new form with an empty draft, version 1
-- -----------------------------------------------------------------------------
create function public.create_form(
  p_slug        text,
  p_title       text,
  p_category_id uuid default null,
  p_description text default null
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_form_id    uuid;
  v_version_id uuid;
begin
  perform private.assert_admin();

  insert into public.forms (slug, category_id)
  values (lower(btrim(p_slug)), p_category_id)
  returning id into v_form_id;

  insert into public.form_versions (form_id, version_number, title, description)
  values (v_form_id, 1, btrim(p_title), nullif(btrim(p_description), ''))
  returning id into v_version_id;

  return jsonb_build_object('form_id', v_form_id, 'version_id', v_version_id, 'revision', 0);
end;
$$;

comment on function public.create_form(text, text, uuid, text) is
  'Creates a form and its first draft. A taken link name fails with 23505 on forms_slug_key.';

-- -----------------------------------------------------------------------------
-- save_form_draft: autosave. Replaces a draft's content with `p_definition`
-- (the shape of FormDefinition in src/lib/forms/definition.ts) in one
-- transaction, and returns the new revision. A revision other than the one the
-- caller last saw means the draft changed elsewhere, so nothing is saved.
-- -----------------------------------------------------------------------------
create function public.save_form_draft(
  p_version_id        uuid,
  p_expected_revision integer,
  p_definition        jsonb
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_version     public.form_versions%rowtype;
  v_form_status public.form_status;
  v_questions   jsonb;
  v_revision    integer;
  v_changed     uuid[];
begin
  perform private.assert_admin();

  select f.status into v_form_status
  from public.form_versions v
  join public.forms f on f.id = v.form_id
  where v.id = p_version_id;
  if not found then
    perform private.refuse('not_found', 'This form version no longer exists.');
  end if;
  if v_form_status = 'archived' then
    perform private.refuse('form_archived', 'This form is archived. Restore it before editing it.');
  end if;

  select * into v_version from public.form_versions where id = p_version_id for update;
  if v_version.status <> 'draft' then
    perform private.refuse('not_a_draft',
      format('Version %s is %s, so it can''t be edited. Edit the draft instead.',
             v_version.version_number, v_version.status));
  end if;
  if v_version.revision is distinct from p_expected_revision then
    perform private.refuse('stale_revision',
      'This draft was changed somewhere else, such as in another tab. Reload it to see the latest version.');
  end if;

  -- The shape the database relies on. Field values are checked by the
  -- constraints on the tables.
  if jsonb_typeof(p_definition) is distinct from 'object'
     or jsonb_typeof(p_definition -> 'questions') is distinct from 'array' then
    perform private.refuse('invalid_definition', 'The form couldn''t be read. Reload the page and try again.');
  end if;
  v_questions := p_definition -> 'questions';

  if jsonb_array_length(v_questions) > 250 then
    perform private.refuse('invalid_definition', 'A form can have up to 250 questions, sections and text blocks.');
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_questions) e
    where jsonb_typeof(e) <> 'object' or e ->> 'id' is null or e ->> 'key' is null or e ->> 'type' is null
  ) then
    perform private.refuse('invalid_definition', 'Every question needs an ID, a key and a type.');
  end if;
  if (select count(distinct (e ->> 'id')::uuid) from jsonb_array_elements(v_questions) e)
     <> jsonb_array_length(v_questions) then
    perform private.refuse('invalid_definition', 'Two questions have the same ID.');
  end if;
  if (select count(distinct e ->> 'key') from jsonb_array_elements(v_questions) e)
     <> jsonb_array_length(v_questions) then
    perform private.refuse('invalid_definition', 'Two questions have the same key.');
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_questions) e
    join public.questions q on q.id = (e ->> 'id')::uuid
    where q.form_version_id <> p_version_id
  ) then
    perform private.refuse('invalid_definition',
      'A question in this draft belongs to another version. Reload the page and try again.');
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_questions) e
    where case
      when jsonb_typeof(e -> 'options') is null or jsonb_typeof(e -> 'options') = 'null' then false
      when jsonb_typeof(e -> 'options') <> 'array' then true
      when e ->> 'type' not in ('single_choice', 'multiple_choice', 'dropdown')
        then jsonb_array_length(e -> 'options') > 0
      else jsonb_array_length(e -> 'options') > 250
    end
  ) then
    perform private.refuse('invalid_definition', 'Only choice questions have options, and 250 at most.');
  end if;

  update public.form_versions
  set title                = btrim(p_definition ->> 'title'),
      description          = nullif(btrim(p_definition ->> 'description'), ''),
      confirmation_message = nullif(btrim(p_definition ->> 'confirmation_message'), ''),
      revision             = revision + 1
  where id = p_version_id
  returning revision into v_revision;

  -- Questions taken out of the draft, with their options.
  delete from public.questions q
  where q.form_version_id = p_version_id
    and q.id not in (select (e ->> 'id')::uuid from jsonb_array_elements(v_questions) e);

  -- Keys are unique within a version and two questions may swap keys in one
  -- save, so renamed questions step aside first.
  update public.questions q
  set key = 'tmp_' || replace(q.id::text, '-', '')
  from jsonb_array_elements(v_questions) e
  where q.form_version_id = p_version_id
    and q.id = (e ->> 'id')::uuid
    and q.key <> e ->> 'key';

  -- Positions follow the order of the list (their unique constraint is checked
  -- at commit). Rows that didn't change aren't rewritten.
  insert into public.questions as q (
    id, form_version_id, key, type, title, description, placeholder, is_required, position, validation, settings)
  select (e ->> 'id')::uuid,
         p_version_id,
         e ->> 'key',
         (e ->> 'type')::public.question_type,
         btrim(e ->> 'title'),
         e ->> 'description',
         e ->> 'placeholder',
         coalesce((e ->> 'is_required')::boolean, false),
         (x.n - 1)::integer,
         coalesce(e -> 'validation', '{}'::jsonb),
         coalesce(e -> 'settings', '{}'::jsonb)
  from jsonb_array_elements(v_questions) with ordinality as x(e, n)
  on conflict (id) do update
  set key         = excluded.key,
      type        = excluded.type,
      title       = excluded.title,
      description = excluded.description,
      placeholder = excluded.placeholder,
      is_required = excluded.is_required,
      position    = excluded.position,
      validation  = excluded.validation,
      settings    = excluded.settings
  where (q.key, q.type, q.title, q.description, q.placeholder, q.is_required, q.position, q.validation, q.settings)
        is distinct from
        (excluded.key, excluded.type, excluded.title, excluded.description, excluded.placeholder,
         excluded.is_required, excluded.position, excluded.validation, excluded.settings);

  -- Options are replaced for the questions whose list changed. Answers store an
  -- option's value, never its row, so replacing rows loses nothing.
  with wanted as (
    select (e ->> 'id')::uuid as question_id,
           case when jsonb_typeof(e -> 'options') = 'array' then e -> 'options' else '[]'::jsonb end as options
    from jsonb_array_elements(v_questions) e
  ),
  stored as (
    select q.id as question_id,
           coalesce(jsonb_agg(jsonb_build_object('value', o.value, 'label', o.label) order by o.position)
                      filter (where o.id is not null),
                    '[]'::jsonb) as options
    from public.questions q
    left join public.question_options o on o.question_id = q.id
    where q.form_version_id = p_version_id
    group by q.id
  )
  select coalesce(array_agg(w.question_id), '{}') into v_changed
  from wanted w
  join stored s using (question_id)
  where w.options is distinct from s.options;

  delete from public.question_options o where o.question_id = any (v_changed);

  insert into public.question_options (question_id, value, label, position)
  select (e ->> 'id')::uuid, o ->> 'value', o ->> 'label', (y.n - 1)::integer
  from jsonb_array_elements(v_questions) e
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(e -> 'options') = 'array' then e -> 'options' else '[]'::jsonb end
  ) with ordinality as y(o, n)
  where (e ->> 'id')::uuid = any (v_changed);

  return v_revision;
end;
$$;

comment on function public.save_form_draft(uuid, integer, jsonb) is
  'Autosave: replaces a draft''s content and returns its new revision. Refuses a stale revision.';

-- -----------------------------------------------------------------------------
-- create_draft_version: the draft to edit. Returns the existing draft, or
-- copies the live version (or the latest one) into draft v(n+1).
-- -----------------------------------------------------------------------------
create function public.create_draft_version(p_form_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_form    public.forms%rowtype;
  v_draft   public.form_versions%rowtype;
  v_source  public.form_versions%rowtype;
  v_number  integer;
  v_new_id  uuid;
begin
  perform private.assert_admin();

  select * into v_form from public.forms where id = p_form_id for update;
  if not found then
    perform private.refuse('not_found', 'This form no longer exists.');
  end if;
  if v_form.status = 'archived' then
    perform private.refuse('form_archived', 'This form is archived. Restore it before editing it.');
  end if;

  select * into v_draft from public.form_versions where form_id = p_form_id and status = 'draft';
  if found then
    return jsonb_build_object('version_id', v_draft.id, 'version_number', v_draft.version_number,
                              'revision', v_draft.revision, 'created', false);
  end if;

  select * into v_source
  from public.form_versions
  where form_id = p_form_id
  order by (id is not distinct from v_form.current_version_id) desc, version_number desc
  limit 1;
  if not found then
    perform private.refuse('not_found', 'This form has no version to start from.');
  end if;

  select max(version_number) + 1 into v_number from public.form_versions where form_id = p_form_id;

  insert into public.form_versions (
    form_id, version_number, title, description, cover_image_path, confirmation_message, based_on_version_id)
  values (p_form_id, v_number, v_source.title, v_source.description, v_source.cover_image_path,
          v_source.confirmation_message, v_source.id)
  returning id into v_new_id;

  perform private.copy_questions(v_source.id, v_new_id);

  return jsonb_build_object('version_id', v_new_id, 'version_number', v_number, 'revision', 0, 'created', true);
end;
$$;

comment on function public.create_draft_version(uuid) is
  'Returns the form''s draft, creating it from the live version when there is none.';

-- -----------------------------------------------------------------------------
-- publish_form_version: the draft goes live, the previous live version is
-- superseded. `p_expected_revision` is the revision the administrator reviewed,
-- so a draft changed after the review isn't published unseen.
-- -----------------------------------------------------------------------------
create function public.publish_form_version(
  p_version_id        uuid,
  p_expected_revision integer,
  p_change_note       text default null
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_form_id uuid;
  v_form    public.forms%rowtype;
  v_version public.form_versions%rowtype;
  v_title   text;
  v_needed  integer;
begin
  perform private.assert_admin();

  select form_id into v_form_id from public.form_versions where id = p_version_id;
  if not found then
    perform private.refuse('not_found', 'This form version no longer exists.');
  end if;
  select * into v_form from public.forms where id = v_form_id for update;
  select * into v_version from public.form_versions where id = p_version_id for update;

  if v_form.status = 'archived' then
    perform private.refuse('form_archived', 'This form is archived. Restore it before publishing it.');
  end if;
  if v_version.status <> 'draft' then
    perform private.refuse('not_a_draft',
      format('Version %s is already %s.', v_version.version_number, v_version.status));
  end if;
  if v_version.revision is distinct from p_expected_revision then
    perform private.refuse('stale_revision',
      'The draft changed after you reviewed it. Check the changes, then publish again.');
  end if;

  -- What the database insists on. The builder also checks for empty sections
  -- and limits that contradict each other before it gets here.
  if not exists (
    select 1 from public.questions q
    where q.form_version_id = p_version_id and private.answer_kind(q.type) <> 'none'
  ) then
    perform private.refuse('cannot_publish', 'Add at least one question that people can answer.');
  end if;

  select q.title, case when q.type = 'multiple_choice' then 1 else 2 end
    into v_title, v_needed
  from public.questions q
  where q.form_version_id = p_version_id
    and q.type in ('single_choice', 'dropdown', 'multiple_choice')
    and (select count(*) from public.question_options o where o.question_id = q.id)
        < case when q.type = 'multiple_choice' then 1 else 2 end
  order by q.position
  limit 1;
  if found then
    perform private.refuse('cannot_publish',
      format('“%s” needs at least %s.', v_title, case when v_needed = 1 then '1 option' else v_needed || ' options' end));
  end if;

  select q.title into v_title
  from public.questions q
  join public.form_versions pv on pv.form_id = v_form_id and pv.status <> 'draft'
  join public.questions p on p.form_version_id = pv.id and p.key = q.key
  where q.form_version_id = p_version_id
    and private.answer_kind(q.type) <> 'none'
    and private.answer_kind(p.type) <> 'none'
    and private.answer_kind(q.type) <> private.answer_kind(p.type)
  order by q.position
  limit 1;
  if found then
    perform private.refuse('cannot_publish',
      format('“%s” takes a different kind of answer than in earlier versions, so it needs a new key. '
             'Otherwise old and new answers would be mixed.', v_title));
  end if;

  update public.form_versions
  set status = 'superseded', superseded_at = now()
  where form_id = v_form_id and status = 'published';

  update public.form_versions
  set status       = 'published',
      published_at = now(),
      published_by = (select auth.uid()),
      change_note  = nullif(btrim(p_change_note), '')
  where id = p_version_id;

  -- A draft form goes live. A closed form stays closed until it's reopened.
  update public.forms
  set current_version_id = p_version_id,
      status             = case when status = 'draft' then 'published'::public.form_status else status end,
      first_published_at = coalesce(first_published_at, now())
  where id = v_form_id;

  return v_version.version_number;
end;
$$;

comment on function public.publish_form_version(uuid, integer, text) is
  'Publishes a draft and supersedes the live version. Returns the version number.';

-- -----------------------------------------------------------------------------
-- duplicate_form: a new form, as a draft, from the latest content of another:
-- its draft if it has one, otherwise its live version. Not copied: the access
-- code (a secret), the opening and closing dates, and the cover image.
-- -----------------------------------------------------------------------------
create function public.duplicate_form(p_form_id uuid, p_slug text, p_title text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_source_form    public.forms%rowtype;
  v_source_version public.form_versions%rowtype;
  v_form_id        uuid;
  v_version_id     uuid;
begin
  perform private.assert_admin();

  select * into v_source_form from public.forms where id = p_form_id;
  if not found then
    perform private.refuse('not_found', 'This form no longer exists.');
  end if;

  select * into v_source_version
  from public.form_versions
  where form_id = p_form_id
  order by (status = 'draft') desc, (id is not distinct from v_source_form.current_version_id) desc,
           version_number desc
  limit 1;
  if not found then
    perform private.refuse('not_found', 'This form has no version to copy.');
  end if;

  insert into public.forms (
    slug, category_id, access_mode, reporting_cycle_id, requires_site, site_scope, respondent_fields,
    progress_question_key, issues_question_key, progress_aggregation, settings)
  values (
    lower(btrim(p_slug)), v_source_form.category_id, v_source_form.access_mode,
    v_source_form.reporting_cycle_id, v_source_form.requires_site, v_source_form.site_scope,
    v_source_form.respondent_fields, v_source_form.progress_question_key, v_source_form.issues_question_key,
    v_source_form.progress_aggregation, v_source_form.settings)
  returning id into v_form_id;

  insert into public.form_sites (form_id, site_id)
  select v_form_id, s.site_id from public.form_sites s where s.form_id = p_form_id;

  insert into public.form_versions (form_id, version_number, title, description, confirmation_message)
  values (v_form_id, 1, btrim(p_title), v_source_version.description, v_source_version.confirmation_message)
  returning id into v_version_id;

  perform private.copy_questions(v_source_version.id, v_version_id);

  return jsonb_build_object('form_id', v_form_id, 'version_id', v_version_id, 'revision', 0);
end;
$$;

comment on function public.duplicate_form(uuid, text, text) is
  'Copies a form''s latest content into a new draft form.';

-- -----------------------------------------------------------------------------
-- set_form_status: unpublish, close, reopen, archive and restore.
--   published -> draft (unpublish), closed, archived
--   draft     -> published (only if a version was published before), archived
--   closed    -> published (reopen), archived
--   archived  -> draft (restore)
-- A first version goes live through publish_form_version, which checks it.
-- -----------------------------------------------------------------------------
create function public.set_form_status(p_form_id uuid, p_status public.form_status)
returns public.form_status
language plpgsql
set search_path = ''
as $$
declare
  v_form public.forms%rowtype;
begin
  perform private.assert_admin();

  select * into v_form from public.forms where id = p_form_id for update;
  if not found then
    perform private.refuse('not_found', 'This form no longer exists.');
  end if;
  if v_form.status = p_status then
    return p_status;
  end if;

  if not (
       (v_form.status = 'published' and p_status in ('draft', 'closed', 'archived'))
    or (v_form.status = 'draft'     and p_status in ('published', 'archived'))
    or (v_form.status = 'closed'    and p_status in ('published', 'archived'))
    or (v_form.status = 'archived'  and p_status = 'draft')
  ) then
    perform private.refuse('invalid_status_change', case
      when v_form.status = 'archived' then 'Restore the form first.'
      when p_status = 'closed' then 'Only a published form can be closed.'
      else 'Reopen the form first.'
    end);
  end if;

  if p_status = 'published' and v_form.current_version_id is null then
    perform private.refuse('cannot_publish', 'Publish a version of this form first.');
  end if;

  update public.forms
  set status      = p_status,
      closed_at   = case when p_status = 'closed' then now()
                         when p_status = 'published' then null
                         else closed_at end,
      archived_at = case when p_status = 'archived' then now() else null end
  where id = p_form_id;

  return p_status;
end;
$$;

comment on function public.set_form_status(uuid, public.form_status) is
  'Unpublishes, closes, reopens, archives or restores a form, following the allowed changes.';

-- -----------------------------------------------------------------------------
-- get_form_version: one version as the builder edits it. `definition` has the
-- shape of FormDefinition (src/lib/forms/definition.ts), options only on the
-- choice types. `earlier_kinds` maps each key used in the form's earlier
-- published or superseded versions to its kind of answer, for the publish
-- checks (a draft is always the newest version).
-- -----------------------------------------------------------------------------
create function public.get_form_version(p_version_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.assert_admin();

  select jsonb_build_object(
    'form_id',             f.id,
    'slug',                f.slug,
    'form_status',         f.status,
    'current_version_id',  f.current_version_id,
    'version_id',          v.id,
    'version_number',      v.version_number,
    'status',              v.status,
    'revision',            v.revision,
    'based_on_version_id', v.based_on_version_id,
    'published_at',        v.published_at,
    'change_note',         v.change_note,
    'definition', jsonb_build_object(
      'title',                v.title,
      'description',          v.description,
      'confirmation_message', v.confirmation_message,
      'questions', coalesce((
        select jsonb_agg(
                 jsonb_build_object(
                   'id', q.id, 'key', q.key, 'type', q.type, 'title', q.title, 'description', q.description,
                   'placeholder', q.placeholder, 'is_required', q.is_required, 'validation', q.validation,
                   'settings', q.settings)
                 || case when q.type in ('single_choice', 'multiple_choice', 'dropdown') then
                      jsonb_build_object('options', coalesce((
                        select jsonb_agg(jsonb_build_object('value', o.value, 'label', o.label) order by o.position)
                        from public.question_options o
                        where o.question_id = q.id), '[]'::jsonb))
                    else '{}'::jsonb end
                 order by q.position)
        from public.questions q
        where q.form_version_id = v.id), '[]'::jsonb)),
    'earlier_kinds', coalesce((
      select jsonb_object_agg(k.key, k.kind)
      from (
        select distinct on (p.key) p.key, private.answer_kind(p.type) as kind
        from public.form_versions pv
        join public.questions p on p.form_version_id = pv.id
        where pv.form_id = f.id and pv.status <> 'draft' and pv.version_number < v.version_number
          and private.answer_kind(p.type) <> 'none'
        order by p.key, pv.version_number desc
      ) k), '{}'::jsonb))
  into v_result
  from public.form_versions v
  join public.forms f on f.id = v.form_id
  where v.id = p_version_id;

  if v_result is null then
    perform private.refuse('not_found', 'This form version no longer exists.');
  end if;
  return v_result;
end;
$$;

comment on function public.get_form_version(uuid) is
  'One version as the builder edits it, with the answer kinds its keys had in earlier versions.';

-- -----------------------------------------------------------------------------
-- Privileges. Migration 01 made new functions private by default; these are
-- for signed-in users, and each function refuses anyone but an administrator.
-- -----------------------------------------------------------------------------
grant execute on function private.answer_kind(public.question_type) to authenticated;
grant execute on function private.refuse(text, text) to authenticated;
grant execute on function private.copy_questions(uuid, uuid) to authenticated;

grant execute on function public.create_form(text, text, uuid, text) to authenticated;
grant execute on function public.save_form_draft(uuid, integer, jsonb) to authenticated;
grant execute on function public.create_draft_version(uuid) to authenticated;
grant execute on function public.publish_form_version(uuid, integer, text) to authenticated;
grant execute on function public.duplicate_form(uuid, text, text) to authenticated;
grant execute on function public.set_form_status(uuid, public.form_status) to authenticated;
grant execute on function public.get_form_version(uuid) to authenticated;
