-- =============================================================================
-- FormFlow · migration 02 · administrator profiles and organisation settings
-- =============================================================================
-- Design: docs/02-database.md §4.1, §6.3 and §6.4.

-- -----------------------------------------------------------------------------
-- profiles: one row per auth user. A NULL role means "no access".
-- -----------------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  email           extensions.citext not null,
  full_name       text,
  role            public.app_role,
  is_active       boolean not null default true,
  last_sign_in_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint profiles_email_key unique (email),
  constraint profiles_full_name_length check (full_name is null or char_length(full_name) between 1 and 200)
);

comment on table public.profiles is
  'Administrator accounts, one per auth user. role NULL means the account has no access.';

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- app_settings: a single configuration row
-- -----------------------------------------------------------------------------
create table public.app_settings (
  id                           boolean primary key default true,
  organization_name            text not null default 'FormFlow',
  logo_path                    text,
  timezone                     text not null default 'Asia/Kolkata',
  locale                       text not null default 'en-IN',
  default_phone_country        text not null default '+91',
  week_starts_on               smallint not null default 1,
  require_admin_mfa            boolean not null default false,
  default_confirmation_message text,
  audit_retention_days         integer,
  updated_at                   timestamptz not null default now(),
  updated_by                   uuid references public.profiles (id) on delete set null,
  constraint app_settings_singleton check (id),
  constraint app_settings_organization_name_length check (char_length(organization_name) between 1 and 120),
  constraint app_settings_locale_format check (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  constraint app_settings_phone_country_format check (default_phone_country ~ '^\+[1-9][0-9]{0,3}$'),
  constraint app_settings_week_starts_on_range check (week_starts_on between 0 and 6),
  constraint app_settings_confirmation_length check (
    default_confirmation_message is null or char_length(default_confirmation_message) <= 2000),
  constraint app_settings_audit_retention_range check (audit_retention_days is null or audit_retention_days >= 30)
);

comment on table public.app_settings is 'Organisation-wide settings. Exactly one row (id = true).';
comment on column public.app_settings.require_admin_mfa is
  'When true, administrators must sign in with an authenticator app (JWT aal2) to have access.';

insert into public.app_settings (id) values (true);

-- Validate IANA time zone names (Asia/Kolkata, UTC, ...). Used by app_settings and
-- reporting_cycles; a reporting cycle without a time zone inherits the organisation's.
create function private.check_timezone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'reporting_cycles' and new.timezone is null then
    select s.timezone into new.timezone from public.app_settings s where s.id;
  end if;

  if new.timezone is null
     or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.timezone) then
    raise exception 'Unknown time zone "%". Use an IANA name such as Asia/Kolkata.', new.timezone
      using errcode = '22023';
  end if;

  return new;
end;
$$;

create function private.set_updated_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

create trigger app_settings_check_timezone
  before insert or update of timezone on public.app_settings
  for each row execute function private.check_timezone();

create trigger app_settings_set_updated_by
  before update on public.app_settings
  for each row execute function private.set_updated_by();

create trigger app_settings_touch_updated_at
  before update on public.app_settings
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- The admin check used by every RLS policy.
-- SECURITY DEFINER so that reading profiles does not recurse into profile policies.
-- -----------------------------------------------------------------------------
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'super_admin'
        and p.is_active
    )
    and (
      not coalesce((select s.require_admin_mfa from public.app_settings s where s.id), false)
      or coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    ),
    false
  );
$$;

comment on function private.is_admin() is
  'True when the caller is an active super administrator (and has passed MFA if the organisation requires it).';

create function private.admin_mfa_required()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.require_admin_mfa from public.app_settings s where s.id), false);
$$;

-- The signed-in user's own access status, computed by the same check the RLS
-- policies use. The app calls this after sign-in and on every admin request to
-- decide between "admin", "needs MFA" and "no access". It reveals nothing about
-- anyone else.
create function public.current_admin_status()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'is_admin',     private.is_admin(),
    'role',         p.role,
    'is_active',    coalesce(p.is_active, false),
    'mfa_required', private.admin_mfa_required(),
    'aal',          coalesce((select auth.jwt() ->> 'aal'), 'aal1'),
    'email',        p.email,
    'full_name',    p.full_name
  )
  from (select 1) as one
  left join public.profiles p on p.id = (select auth.uid());
$$;

create function private.assert_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Administrator access is required.' using errcode = '42501';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profile rows follow auth.users
-- -----------------------------------------------------------------------------
create function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Phone-only users never get a profile, so they can never be administrators.
  if new.email is not null then
    insert into public.profiles (id, email, full_name)
    values (
      new.id,
      new.email,
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '')
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

create function private.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
  set email = coalesce(new.email, p.email),
      last_sign_in_at = new.last_sign_in_at
  where p.id = new.id
    and (p.email is distinct from coalesce(new.email, p.email)
         or p.last_sign_in_at is distinct from new.last_sign_in_at);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

create trigger on_auth_user_updated
  after update of email, last_sign_in_at on auth.users
  for each row execute function private.handle_auth_user_updated();

-- -----------------------------------------------------------------------------
-- Guard: only a super administrator may change roles or account status, and the
-- last active super administrator can never be removed, demoted or deactivated.
-- SECURITY INVOKER on purpose: it trusts only the database owner roles (the SQL
-- editor and the definer functions above), never the API roles.
-- -----------------------------------------------------------------------------
create function private.guard_profile_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_trusted       boolean := current_user in ('postgres', 'supabase_admin');
  v_removes_admin boolean := false;
  v_remaining     integer;
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then
      raise exception 'A profile ID cannot change.' using errcode = '42501';
    end if;

    if not v_trusted
       and (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
       and not private.is_admin() then
      raise exception 'Only a super administrator can change roles or account status.'
        using errcode = '42501';
    end if;
  end if;

  -- NEW is never read for DELETE.
  if old.role = 'super_admin' and old.is_active then
    if tg_op = 'DELETE' then
      v_removes_admin := true;
    else
      v_removes_admin := new.role is distinct from old.role or not new.is_active;
    end if;
  end if;

  if v_removes_admin then
    -- Serialise concurrent demotions so two of them cannot both pass the check.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('formflow.last_super_admin'));

    select count(*) into v_remaining
    from public.profiles p
    where p.role = 'super_admin' and p.is_active and p.id <> old.id;

    if v_remaining = 0 then
      raise exception 'At least one active super administrator is required.'
        using errcode = '23514',
              hint = 'Grant super administrator access to another account first.';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger profiles_guard
  before update or delete on public.profiles
  for each row execute function private.guard_profile_changes();

-- -----------------------------------------------------------------------------
-- Bootstrap: make the first super administrator. Run from the SQL editor
-- (as postgres) after creating the user under Authentication → Users:
--   select private.bootstrap_super_admin('you@yourcompany.com');
-- -----------------------------------------------------------------------------
create function private.bootstrap_super_admin(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_email   text;
begin
  if exists (select 1 from public.profiles p where p.role = 'super_admin' and p.is_active) then
    raise exception 'An active super administrator already exists.'
      using errcode = '42501',
            hint = 'Sign in as that administrator and grant access from Users & access instead.';
  end if;

  select u.id, u.email into v_user_id, v_email
  from auth.users u
  where lower(u.email) = lower(btrim(p_email));

  if v_user_id is null then
    raise exception 'No user with the email address %.', p_email
      using errcode = 'P0002',
            hint = 'Create the user under Authentication → Users first, then run this again.';
  end if;

  insert into public.profiles as p (id, email, role, is_active)
  values (v_user_id, v_email, 'super_admin', true)
  on conflict (id) do update
    set role = 'super_admin',
        is_active = true;

  return v_user_id;
end;
$$;

comment on function private.bootstrap_super_admin(text) is
  'Creates the first super administrator. Refuses if an active one already exists. Owner (postgres) only.';

revoke all on function private.bootstrap_super_admin(text) from public;
