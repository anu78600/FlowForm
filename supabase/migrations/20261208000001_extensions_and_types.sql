-- =============================================================================
-- FormFlow · migration 01 · extensions, schemas, enumerated types, shared helpers
-- =============================================================================
-- Design: docs/02-database.md §1 and §3.
-- Target: PostgreSQL 17 on Supabase (tested on PostgreSQL 15+ semantics).

-- -----------------------------------------------------------------------------
-- Extensions live in their own schema, as Supabase recommends.
-- -----------------------------------------------------------------------------
create schema if not exists extensions;

create extension if not exists pgcrypto   with schema extensions;  -- bcrypt, digests, random bytes
create extension if not exists citext     with schema extensions;  -- case-insensitive codes and emails
create extension if not exists btree_gist with schema extensions;  -- exclusion constraints on date ranges

-- -----------------------------------------------------------------------------
-- The private schema holds helpers, guards and infrastructure tables.
-- The Supabase Data API never exposes it.
-- -----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Closed by default. Objects created from here on grant nothing to the API
-- roles unless a later migration grants it explicitly.
--   * Functions: PostgreSQL grants EXECUTE to PUBLIC by default. Only the global
--     form of ALTER DEFAULT PRIVILEGES can remove that.
--   * Supabase adds per-schema defaults that grant everything in `public` to
--     anon and authenticated; those are removed too.
-- -----------------------------------------------------------------------------
alter default privileges revoke execute on functions from public;

alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Enumerated types
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('super_admin');

create type public.form_status as enum ('draft', 'published', 'closed', 'archived');

create type public.version_status as enum ('draft', 'published', 'superseded');

create type public.form_access_mode as enum ('public', 'restricted');

create type public.question_type as enum (
  'short_text',
  'long_text',
  'number',
  'email',
  'phone',
  'date',
  'time',
  'dropdown',
  'single_choice',
  'multiple_choice',
  'yes_no',
  'rating',
  'percentage',
  'file_upload',
  'section',
  'info'
);

create type public.reporting_frequency as enum ('weekly', 'fortnightly', 'monthly', 'quarterly', 'custom');

-- Stored status of a period. The effective state (upcoming, open, late, closed,
-- cancelled) is computed from the dates by the view `reporting_period_states`.
create type public.period_status as enum ('active', 'closed', 'cancelled');

create type public.period_state as enum ('upcoming', 'open', 'late', 'closed', 'cancelled');

create type public.submission_status as enum ('submitted', 'reviewed', 'flagged', 'returned', 'void');

create type public.actor_type as enum ('admin', 'respondent', 'public', 'system');

create type public.upload_status as enum ('pending', 'attached', 'discarded');

-- -----------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- -----------------------------------------------------------------------------
create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function private.touch_updated_at() is
  'BEFORE UPDATE trigger: sets updated_at to the transaction time.';
