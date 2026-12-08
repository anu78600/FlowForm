-- =============================================================================
-- FormFlow · migration 06 · append-only audit log
-- =============================================================================
-- Design: docs/02-database.md §4.5.

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_type  public.actor_type not null,
  actor_id    uuid,
  actor_label text,
  action      text not null,
  entity_type text,
  entity_id   uuid,
  summary     text,
  changes     jsonb,
  ip          inet,
  user_agent  text,
  request_id  text,
  constraint audit_logs_action_format check (action ~ '^[a-z][a-z_]*(\.[a-z][a-z_]*)+$'),
  constraint audit_logs_summary_length check (summary is null or char_length(summary) <= 500),
  constraint audit_logs_user_agent_length check (user_agent is null or char_length(user_agent) <= 512),
  constraint audit_logs_request_id_length check (request_id is null or char_length(request_id) <= 64)
);

comment on table public.audit_logs is
  'Append-only record of every change and security event. No foreign keys: it outlives the entities it describes.';

create index audit_logs_occurred_at_idx on public.audit_logs (occurred_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id);
create index audit_logs_action_idx on public.audit_logs (action);

-- -----------------------------------------------------------------------------
-- Request metadata. The app forwards the browser's IP address, user agent and a
-- request ID as headers on its database requests; the Data API exposes request
-- headers to SQL as the setting request.headers.
-- -----------------------------------------------------------------------------
create function private.request_header(p_name text)
returns text
language plpgsql
stable
set search_path = ''
as $$
begin
  return (nullif(current_setting('request.headers', true), '')::jsonb) ->> lower(p_name);
exception when others then
  return null;
end;
$$;

create function private.safe_inet(p_value text)
returns inet
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_value is null or btrim(p_value) = '' then
    return null;
  end if;
  return btrim(split_part(p_value, ',', 1))::inet;
exception when others then
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- write_audit: the only way rows get into audit_logs
-- -----------------------------------------------------------------------------
create function private.write_audit(
  p_action      text,
  p_entity_type text default null,
  p_entity_id   uuid default null,
  p_summary     text default null,
  p_changes     jsonb default null,
  p_actor_type  public.actor_type default null,
  p_actor_id    uuid default null,
  p_actor_label text default null,
  p_ip          inet default null,
  p_user_agent  text default null,
  p_request_id  text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_actor_id uuid := coalesce(p_actor_id, v_uid);
  v_id       bigint;
begin
  insert into public.audit_logs (
    actor_type, actor_id, actor_label, action, entity_type, entity_id,
    summary, changes, ip, user_agent, request_id
  )
  values (
    coalesce(p_actor_type, case when v_uid is not null then 'admin'::public.actor_type
                                else 'system'::public.actor_type end),
    v_actor_id,
    coalesce(p_actor_label, (select p.email::text from public.profiles p where p.id = v_actor_id)),
    p_action,
    p_entity_type,
    p_entity_id,
    left(p_summary, 500),
    p_changes,
    coalesce(p_ip, private.safe_inet(private.request_header('x-formflow-client-ip'))),
    left(coalesce(p_user_agent, private.request_header('x-formflow-user-agent')), 512),
    left(coalesce(p_request_id, private.request_header('x-request-id')), 64)
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Row-change auditing.
-- Trigger arguments: the entity type (singular, e.g. 'site'), then columns:
--   'name'   a secret: recorded only as "[redacted]" (or null), so the log shows
--            that it was set, changed or cleared without ever holding the value
--   '-name'  noise: ignored entirely (counters, timestamps)
-- updated_at is always ignored. An UPDATE that changes only ignored columns
-- writes nothing.
-- -----------------------------------------------------------------------------
create function private.audit_redact(p_row jsonb, p_secret_columns text[])
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_row is null then null
    else coalesce(
      jsonb_object_agg(
        e.key,
        case
          when e.key = any (p_secret_columns) and e.value <> 'null'::jsonb then '"[redacted]"'::jsonb
          else e.value
        end),
      '{}'::jsonb)
  end
  from jsonb_each(coalesce(p_row, '{}'::jsonb)) e;
$$;

create function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity_type text := tg_argv[0];
  v_ignored     text[] := array['updated_at'];
  v_secrets     text[] := array[]::text[];
  v_old         jsonb;
  v_new         jsonb;
  v_row         jsonb;
  v_before      jsonb;
  v_after       jsonb;
  v_changes     jsonb;
  v_entity_id   uuid;
  v_label       text;
  v_verb        text;
begin
  for i in 1 .. tg_nargs - 1 loop
    if left(tg_argv[i], 1) = '-' then
      v_ignored := v_ignored || substr(tg_argv[i], 2);
    else
      v_secrets := v_secrets || tg_argv[i];
    end if;
  end loop;

  if tg_op in ('UPDATE', 'DELETE') then
    v_old := to_jsonb(old) - v_ignored;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := to_jsonb(new) - v_ignored;
  end if;

  if tg_op = 'UPDATE' then
    -- Compare the real values, then redact secrets in what gets stored.
    select jsonb_object_agg(n.key, n.value), jsonb_object_agg(n.key, v_old -> n.key)
      into v_after, v_before
    from jsonb_each(v_new) n
    where (v_old -> n.key) is distinct from n.value;

    if v_after is null then
      return null;  -- nothing auditable changed
    end if;
    v_changes := jsonb_build_object(
      'before', private.audit_redact(v_before, v_secrets),
      'after',  private.audit_redact(v_after, v_secrets));
    v_verb := 'updated';
  elsif tg_op = 'INSERT' then
    v_changes := jsonb_build_object('after', private.audit_redact(v_new, v_secrets));
    v_verb := 'created';
  else
    v_changes := jsonb_build_object('before', private.audit_redact(v_old, v_secrets));
    v_verb := 'deleted';
  end if;

  v_row := coalesce(v_new, v_old);

  v_entity_id := case
    when v_row ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (v_row ->> 'id')::uuid
    when v_row ->> 'form_id' is not null
      then (v_row ->> 'form_id')::uuid
  end;

  v_label := coalesce(v_row ->> 'code', v_row ->> 'slug', v_row ->> 'title', v_row ->> 'name',
                      v_row ->> 'full_name', v_row ->> 'email', v_row ->> 'reference_code');

  perform private.write_audit(
    p_action      := v_entity_type || '.' || v_verb,
    p_entity_type := v_entity_type,
    p_entity_id   := v_entity_id,
    p_summary     := initcap(v_verb) || ' ' || replace(v_entity_type, '_', ' ')
                     || coalesce(' ' || v_label, ''),
    p_changes     := v_changes
  );

  return null;
end;
$$;

create trigger app_settings_audit
  after update on public.app_settings
  for each row execute function private.audit_row_change('settings');

create trigger profiles_audit
  after insert or update or delete on public.profiles
  for each row execute function private.audit_row_change('profile', '-last_sign_in_at');

create trigger form_categories_audit
  after insert or update or delete on public.form_categories
  for each row execute function private.audit_row_change('form_category');

create trigger forms_audit
  after insert or update or delete on public.forms
  for each row execute function private.audit_row_change('form', 'access_code_hash');

-- Versions: creation, deletion and status changes only (draft autosaves are not audited).
create trigger form_versions_audit
  after insert or delete or update of status on public.form_versions
  for each row execute function private.audit_row_change('form_version', '-revision');

create trigger sites_audit
  after insert or update or delete on public.sites
  for each row execute function private.audit_row_change('site');

create trigger respondents_audit
  after insert or update or delete on public.respondents
  for each row execute function private.audit_row_change('respondent');

create trigger site_assignments_audit
  after insert or update or delete on public.site_assignments
  for each row execute function private.audit_row_change('site_assignment');

create trigger reporting_cycles_audit
  after insert or update or delete on public.reporting_cycles
  for each row execute function private.audit_row_change('reporting_cycle');

create trigger reporting_periods_audit
  after insert or update or delete on public.reporting_periods
  for each row execute function private.audit_row_change('reporting_period');

create trigger form_sites_audit
  after insert or delete on public.form_sites
  for each row execute function private.audit_row_change('form_site');

create trigger form_access_tokens_audit
  after insert or update or delete on public.form_access_tokens
  for each row execute function private.audit_row_change(
    'access_link', 'token_hash', 'token_ciphertext', '-last_used_at', '-last_used_ip', '-use_count');

-- New submissions are audited by the submission function itself, with the
-- respondent as the actor. The trigger records later changes (review, corrections).
create trigger submissions_audit
  after update on public.submissions
  for each row execute function private.audit_row_change('submission', '-user_agent', '-client_ip');

-- -----------------------------------------------------------------------------
-- Append-only enforcement. UPDATE, DELETE and TRUNCATE are refused for everyone,
-- including the service role. The only exception is the retention purge below,
-- which runs as the database owner with an explicit, transaction-local flag.
-- -----------------------------------------------------------------------------
create function private.audit_logs_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     and current_user in ('postgres', 'supabase_admin')
     and current_setting('formflow.audit_purge', true) = 'on' then
    return old;
  end if;
  raise exception 'The audit log is append-only.' using errcode = '42501';
end;
$$;

create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function private.audit_logs_append_only();

create trigger audit_logs_no_truncate
  before truncate on public.audit_logs
  for each statement execute function private.audit_logs_append_only();

-- Deletes entries older than app_settings.audit_retention_days (NULL keeps them forever).
create function private.purge_audit_logs()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days  integer;
  v_count bigint;
begin
  select s.audit_retention_days into v_days from public.app_settings s where s.id;
  if v_days is null then
    return 0;
  end if;

  perform set_config('formflow.audit_purge', 'on', true);
  delete from public.audit_logs a where a.occurred_at < now() - make_interval(days => v_days);
  get diagnostics v_count = row_count;
  perform set_config('formflow.audit_purge', 'off', true);

  perform private.write_audit(
    p_action := 'audit.purged',
    p_summary := format('Removed %s audit entries older than %s days', v_count, v_days),
    p_actor_type := 'system');

  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Events the application records explicitly
-- -----------------------------------------------------------------------------

-- Administrator actions that are not row changes (exports, link copies, ...).
create function public.log_admin_event(
  p_action      text,
  p_entity_type text default null,
  p_entity_id   uuid default null,
  p_summary     text default null,
  p_details     jsonb default null
)
returns bigint
language plpgsql
set search_path = ''
as $$
begin
  perform private.assert_admin();
  return private.write_audit(
    p_action      := p_action,
    p_entity_type := p_entity_type,
    p_entity_id   := p_entity_id,
    p_summary     := p_summary,
    p_changes     := p_details,
    p_actor_type  := 'admin');
end;
$$;

-- Sign-in events, recorded by the server with the secret key (a failed sign-in
-- has no session, so it cannot be recorded as the user).
create function public.record_auth_event(
  p_action     text,
  p_email      text default null,
  p_user_id    uuid default null,
  p_ip         text default null,
  p_user_agent text default null,
  p_request_id text default null,
  p_details    jsonb default null
)
returns bigint
language plpgsql
set search_path = ''
as $$
begin
  if p_action not in (
    'auth.signed_in', 'auth.sign_in_failed', 'auth.signed_out', 'auth.access_denied',
    'auth.password_reset_requested', 'auth.password_changed',
    'auth.mfa_enrolled', 'auth.mfa_verified', 'auth.mfa_failed', 'auth.mfa_removed'
  ) then
    raise exception 'Unknown authentication event "%".', p_action using errcode = '22023';
  end if;

  return private.write_audit(
    p_action      := p_action,
    p_entity_type := 'profile',
    p_entity_id   := p_user_id,
    p_summary     := case p_action
                       when 'auth.signed_in' then 'Signed in'
                       when 'auth.sign_in_failed' then 'Sign-in failed'
                       when 'auth.signed_out' then 'Signed out'
                       when 'auth.access_denied' then 'Signed in without administrator access'
                       when 'auth.password_reset_requested' then 'Password reset requested'
                       when 'auth.password_changed' then 'Password changed'
                       when 'auth.mfa_enrolled' then 'Authenticator app added'
                       when 'auth.mfa_verified' then 'Authenticator code accepted'
                       when 'auth.mfa_failed' then 'Authenticator code rejected'
                       else 'Authenticator app removed'
                     end,
    p_changes     := p_details,
    p_actor_type  := case when p_user_id is null then 'public'::public.actor_type
                          else 'admin'::public.actor_type end,
    p_actor_id    := p_user_id,
    p_actor_label := left(lower(btrim(p_email)), 254),
    p_ip          := private.safe_inet(p_ip),
    p_user_agent  := p_user_agent,
    p_request_id  := p_request_id);
end;
$$;
