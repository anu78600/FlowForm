-- =============================================================================
-- FormFlow · migration 10 · reading forms for the admin screens
-- =============================================================================
-- Design: docs/02-database.md §7.1.
--   * The forms list and a form's overview, each in one round trip. A form's
--     title lives on its versions, and the list shows the newest one (the
--     draft's, if the form has a draft), so these are functions rather than
--     plain table reads.
--   * SECURITY INVOKER and STABLE, starting with private.assert_admin(), like
--     migration 09: row level security applies as it does to the tables.
--   * Responses are counted without voided ones.

-- -----------------------------------------------------------------------------
-- list_forms: one page of the forms list, with the number of forms in each
-- status for the list's tabs.
--   p_search:      matched, ignoring case, against the title and the link name
--   p_status:      one status, or null for every form that isn't archived
--   p_category_id: one category, or null for all
--   p_sort:        'updated' (last edited first), 'created' (newest first),
--                  'title' (A to Z) or 'responses' (most first)
--   p_limit:       1 to 100 rows; p_offset: rows to skip
-- -----------------------------------------------------------------------------
create function public.list_forms(
  p_search      text default null,
  p_status      public.form_status default null,
  p_category_id uuid default null,
  p_sort        text default 'updated',
  p_limit       integer default 50,
  p_offset      integer default 0
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_search text    := nullif(lower(btrim(p_search)), '');
  v_sort   text    := coalesce(p_sort, 'updated');
  v_limit  integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  perform private.assert_admin();
  if v_sort not in ('updated', 'created', 'title', 'responses') then
    perform private.refuse('invalid_sort', 'That sort order isn''t recognised.');
  end if;

  with listed as (
    select
      f.id,
      f.slug::text                                           as slug,
      f.status,
      coalesce(d.title, live.title, f.slug::text)            as title,
      case when c.id is null then null
           else jsonb_build_object('id', c.id, 'name', c.name::text) end as category,
      live.version_number                                    as live_version_number,
      d.id                                                   as draft_version_id,
      d.version_number                                       as draft_version_number,
      (d.id is not null and live.id is not null)             as has_unpublished_changes,
      (select count(*) from public.questions q
       where q.form_version_id = coalesce(d.id, live.id)
         and private.answer_kind(q.type) <> 'none')          as question_count,
      r.response_count,
      r.last_response_at,
      greatest(f.updated_at, d.updated_at, live.updated_at)  as updated_at,
      f.created_at
    from public.forms f
    left join public.form_versions live on live.id = f.current_version_id
    left join public.form_versions d on d.form_id = f.id and d.status = 'draft'
    left join public.form_categories c on c.id = f.category_id
    left join lateral (
      select count(*) as response_count, max(s.submitted_at) as last_response_at
      from public.submissions s
      where s.form_id = f.id and s.status <> 'void'
    ) r on true
    where (case when p_status is null then f.status <> 'archived' else f.status = p_status end)
      and (p_category_id is null or f.category_id = p_category_id)
      and (v_search is null
           or strpos(lower(coalesce(d.title, live.title, '')), v_search) > 0
           or strpos(f.slug::text, v_search) > 0)
  ),
  page as (
    select l.*, row_number() over (
             order by
               case when v_sort = 'title' then lower(l.title) end asc,
               case when v_sort = 'created' then l.created_at end desc,
               case when v_sort = 'responses' then l.response_count end desc,
               l.updated_at desc,
               l.id
           ) as ordinal
    from listed l
  )
  select jsonb_build_object(
    'total', (select count(*) from listed),
    'counts', coalesce((
      select jsonb_object_agg(s.status, s.n)
      from (select status, count(*) as n from public.forms group by status) s), '{}'::jsonb),
    'forms', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'slug', p.slug, 'status', p.status, 'title', p.title, 'category', p.category,
               'live_version_number', p.live_version_number,
               'draft_version_id', p.draft_version_id, 'draft_version_number', p.draft_version_number,
               'has_unpublished_changes', p.has_unpublished_changes,
               'question_count', p.question_count, 'response_count', p.response_count,
               'last_response_at', p.last_response_at, 'updated_at', p.updated_at, 'created_at', p.created_at)
             order by p.ordinal)
      from page p
      where p.ordinal > v_offset and p.ordinal <= v_offset + v_limit), '[]'::jsonb))
  into v_result;

  return v_result;
end;
$$;

comment on function public.list_forms(text, public.form_status, uuid, text, integer, integer) is
  'One page of the forms list, with the number of forms in each status.';

-- -----------------------------------------------------------------------------
-- get_form_overview: a form, its counts and every version, newest first.
-- -----------------------------------------------------------------------------
create function public.get_form_overview(p_form_id uuid)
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
    'id',                 f.id,
    'slug',               f.slug::text,
    'status',             f.status,
    'title',              coalesce(d.title, live.title, f.slug::text),
    'description',        coalesce(d.description, live.description),
    'category',           case when c.id is null then null
                               else jsonb_build_object('id', c.id, 'name', c.name::text) end,
    'current_version_id', f.current_version_id,
    'draft_version_id',   d.id,
    'created_at',         f.created_at,
    'updated_at',         greatest(f.updated_at, d.updated_at, live.updated_at),
    'first_published_at', f.first_published_at,
    'closed_at',          f.closed_at,
    'archived_at',        f.archived_at,
    'question_count', (
      select count(*) from public.questions q
      where q.form_version_id = coalesce(d.id, live.id) and private.answer_kind(q.type) <> 'none'),
    'response_count', (
      select count(*) from public.submissions s where s.form_id = f.id and s.status <> 'void'),
    'last_response_at', (
      select max(s.submitted_at) from public.submissions s where s.form_id = f.id and s.status <> 'void'),
    'versions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', v.id, 'version_number', v.version_number, 'status', v.status, 'title', v.title,
               'revision', v.revision, 'change_note', v.change_note, 'published_at', v.published_at,
               'superseded_at', v.superseded_at, 'updated_at', v.updated_at,
               'question_count', (
                 select count(*) from public.questions q
                 where q.form_version_id = v.id and private.answer_kind(q.type) <> 'none'),
               'response_count', (
                 select count(*) from public.submissions s
                 where s.form_version_id = v.id and s.status <> 'void'))
             order by v.version_number desc)
      from public.form_versions v
      where v.form_id = f.id), '[]'::jsonb))
  into v_result
  from public.forms f
  left join public.form_versions live on live.id = f.current_version_id
  left join public.form_versions d on d.form_id = f.id and d.status = 'draft'
  left join public.form_categories c on c.id = f.category_id
  where f.id = p_form_id;

  if v_result is null then
    perform private.refuse('not_found', 'This form no longer exists.');
  end if;
  return v_result;
end;
$$;

comment on function public.get_form_overview(uuid) is
  'A form with its counts and every version, newest first.';

-- -----------------------------------------------------------------------------
-- Privileges. Migration 01 made new functions private by default.
-- -----------------------------------------------------------------------------
grant execute on function public.list_forms(text, public.form_status, uuid, text, integer, integer) to authenticated;
grant execute on function public.get_form_overview(uuid) to authenticated;
