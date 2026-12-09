-- =============================================================================
-- FormFlow · migration 07 · row level security, privileges and policies
-- =============================================================================
-- Design: docs/02-database.md §6.
--   * RLS is enabled on every table. No policy grants anything to anon.
--   * Table privileges start from nothing; authenticated gets only what the admin
--     screens need, and RLS narrows that to administrators.
--   * The public form never talks to tables: the server calls allow-listed
--     functions with the secret key (service_role).

-- -----------------------------------------------------------------------------
-- 1. Row level security on every table
-- -----------------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.app_settings         enable row level security;
alter table public.sites                enable row level security;
alter table public.respondents          enable row level security;
alter table public.site_assignments     enable row level security;
alter table public.reporting_cycles     enable row level security;
alter table public.reporting_periods    enable row level security;
alter table public.form_categories      enable row level security;
alter table public.forms                enable row level security;
alter table public.form_versions        enable row level security;
alter table public.questions            enable row level security;
alter table public.question_options     enable row level security;
alter table public.form_sites           enable row level security;
alter table public.form_access_tokens   enable row level security;
alter table public.submissions          enable row level security;
alter table public.submission_answers   enable row level security;
alter table public.submission_files     enable row level security;
alter table public.submission_revisions enable row level security;
alter table public.audit_logs           enable row level security;

-- -----------------------------------------------------------------------------
-- 2. Privileges: revoke everything from the API roles, then grant narrowly
-- -----------------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant usage on schema private to authenticated, service_role;

-- Helpers the policies and functions call as the invoking role
grant execute on function private.is_admin() to authenticated, service_role;
grant execute on function private.admin_mfa_required() to authenticated;
grant execute on function private.assert_admin() to authenticated, service_role;
grant execute on function private.write_audit(
  text, text, uuid, text, jsonb, public.actor_type, uuid, text, inet, text, text
) to authenticated, service_role;
grant execute on function private.safe_inet(text) to service_role;
grant execute on function private.request_header(text) to service_role;
grant execute on function private.new_reference_code() to service_role;

-- Administrator-managed tables: full access, narrowed to administrators by RLS
grant select, insert, update, delete on
  public.form_categories,
  public.forms,
  public.form_versions,
  public.questions,
  public.question_options,
  public.sites,
  public.respondents,
  public.site_assignments,
  public.reporting_cycles,
  public.reporting_periods,
  public.form_sites
to authenticated;

grant select on public.reporting_period_states to authenticated;

grant select, update on public.app_settings to authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, role, is_active) on public.profiles to authenticated;

-- Personal links: create and revoke only. Usage counters are written by the
-- server-side public functions.
grant select, insert on public.form_access_tokens to authenticated;
grant update (revoked_at, revoked_by, expires_at) on public.form_access_tokens to authenticated;

-- Responses: read, plus review fields. Corrections go through functions (Phase 7).
grant select on
  public.submissions,
  public.submission_answers,
  public.submission_files,
  public.submission_revisions
to authenticated;
grant update (status, reviewed_at, reviewed_by, review_note) on public.submissions to authenticated;

grant select on public.audit_logs to authenticated;

-- Functions the application calls
grant execute on function public.current_admin_status() to authenticated;
grant execute on function public.log_admin_event(text, text, uuid, text, jsonb) to authenticated;
grant execute on function public.record_auth_event(text, text, uuid, text, text, text, jsonb) to service_role;

-- -----------------------------------------------------------------------------
-- 3. Policies. (select private.is_admin()) is evaluated once per statement.
-- -----------------------------------------------------------------------------

-- profiles: everyone signed in can read their own row (to learn they have no access)
create policy "profiles: read own row, administrators read all"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy "profiles: administrators update"
  on public.profiles for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- app_settings
create policy "app_settings: administrators read"
  on public.app_settings for select to authenticated
  using ((select private.is_admin()));

create policy "app_settings: administrators update"
  on public.app_settings for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Administrator-managed tables
create policy "form_categories: administrators manage"
  on public.form_categories for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "forms: administrators manage"
  on public.forms for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "form_versions: administrators manage"
  on public.form_versions for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "questions: administrators manage"
  on public.questions for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "question_options: administrators manage"
  on public.question_options for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "sites: administrators manage"
  on public.sites for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "respondents: administrators manage"
  on public.respondents for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "site_assignments: administrators manage"
  on public.site_assignments for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "reporting_cycles: administrators manage"
  on public.reporting_cycles for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "reporting_periods: administrators manage"
  on public.reporting_periods for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "form_sites: administrators manage"
  on public.form_sites for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Personal links
create policy "form_access_tokens: administrators read"
  on public.form_access_tokens for select to authenticated
  using ((select private.is_admin()));

create policy "form_access_tokens: administrators create"
  on public.form_access_tokens for insert to authenticated
  with check ((select private.is_admin()));

create policy "form_access_tokens: administrators revoke"
  on public.form_access_tokens for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Responses
create policy "submissions: administrators read"
  on public.submissions for select to authenticated
  using ((select private.is_admin()));

create policy "submissions: administrators review"
  on public.submissions for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "submission_answers: administrators read"
  on public.submission_answers for select to authenticated
  using ((select private.is_admin()));

create policy "submission_files: administrators read"
  on public.submission_files for select to authenticated
  using ((select private.is_admin()));

create policy "submission_revisions: administrators read"
  on public.submission_revisions for select to authenticated
  using ((select private.is_admin()));

-- Audit log: read only, for administrators
create policy "audit_logs: administrators read"
  on public.audit_logs for select to authenticated
  using ((select private.is_admin()));
