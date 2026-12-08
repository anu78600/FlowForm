-- =============================================================================
-- FormFlow · migration 03 · sites, respondents, assignments, reporting periods
-- =============================================================================
-- Design: docs/02-database.md §4.3 and §5.
-- Created before the forms tables because forms reference reporting cycles and
-- sites, and personal links reference respondents.

-- -----------------------------------------------------------------------------
-- sites
-- -----------------------------------------------------------------------------
create table public.sites (
  id             uuid primary key default gen_random_uuid(),
  code           extensions.citext not null,
  name           text not null,
  location       text,
  region         text,
  contact_name   text,
  contact_phone  text,
  contact_email  extensions.citext,
  weight         numeric(16, 2),
  is_active      boolean not null default true,
  active_from    date not null default current_date,
  deactivated_at timestamptz,
  attributes     jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  constraint sites_code_key unique (code),
  constraint sites_code_format check (code::text ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$'),
  constraint sites_name_length check (char_length(name) between 1 and 200),
  constraint sites_location_length check (location is null or char_length(location) <= 300),
  constraint sites_region_length check (region is null or char_length(region) <= 100),
  constraint sites_contact_phone_format check (contact_phone is null or contact_phone ~ '^\+[1-9][0-9]{6,14}$'),
  constraint sites_weight_non_negative check (weight is null or weight >= 0),
  constraint sites_active_consistent check (is_active = (deactivated_at is null)),
  constraint sites_attributes_object check (jsonb_typeof(attributes) = 'object')
);

comment on table public.sites is 'Construction sites and other locations. code is the Site ID (A1, A2, ...).';
comment on column public.sites.weight is 'Optional weight for weighted analytics, for example contract value.';

create index sites_region_idx on public.sites (region) where region is not null;

create trigger sites_touch_updated_at
  before update on public.sites
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- respondents: in-charges and others who submit forms (not login accounts)
-- -----------------------------------------------------------------------------
create table public.respondents (
  id            uuid primary key default gen_random_uuid(),
  full_name     text not null,
  phone         text,
  email         extensions.citext,
  employee_code text,
  designation   text,
  department    text,
  is_active     boolean not null default true,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  constraint respondents_phone_key unique (phone),
  constraint respondents_email_key unique (email),
  constraint respondents_employee_code_key unique (employee_code),
  constraint respondents_full_name_length check (char_length(full_name) between 1 and 200),
  constraint respondents_phone_format check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
  constraint respondents_email_format check (email is null or email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint respondents_notes_length check (notes is null or char_length(notes) <= 2000)
);

comment on table public.respondents is
  'People who submit forms, such as site in-charges. They do not sign in; they use personal links.';

create trigger respondents_touch_updated_at
  before update on public.respondents
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- site_assignments: who is responsible for which site, and when
-- -----------------------------------------------------------------------------
create table public.site_assignments (
  id            uuid primary key default gen_random_uuid(),
  site_id       uuid not null references public.sites (id) on delete restrict,
  respondent_id uuid not null references public.respondents (id) on delete restrict,
  role          text not null default 'in_charge',
  valid_from    date not null default current_date,
  valid_to      date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  constraint site_assignments_role_check check (role in ('in_charge', 'deputy')),
  constraint site_assignments_valid_range check (valid_to is null or valid_to >= valid_from),
  -- One in-charge per site on any date. valid_to NULL means open-ended.
  constraint site_assignments_one_in_charge exclude using gist (
    site_id with =,
    daterange(valid_from, valid_to, '[]') with &&
  ) where (role = 'in_charge'),
  -- The same person cannot hold two overlapping assignments to the same site.
  constraint site_assignments_no_overlap exclude using gist (
    site_id with =,
    respondent_id with =,
    daterange(valid_from, valid_to, '[]') with &&
  )
);

comment on table public.site_assignments is
  'Who is responsible for a site, over a date range. Rahul managing A1-A4 is four rows.';

create index site_assignments_site_idx on public.site_assignments (site_id);
create index site_assignments_respondent_idx on public.site_assignments (respondent_id);

create trigger site_assignments_touch_updated_at
  before update on public.site_assignments
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- reporting_cycles and reporting_periods
-- -----------------------------------------------------------------------------
create table public.reporting_cycles (
  id          uuid primary key default gen_random_uuid(),
  name        extensions.citext not null,
  frequency   public.reporting_frequency not null,
  timezone    text not null,
  description text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  constraint reporting_cycles_name_key unique (name),
  constraint reporting_cycles_name_length check (char_length(name::text) between 1 and 120),
  constraint reporting_cycles_description_length check (description is null or char_length(description) <= 1000)
);

comment on table public.reporting_cycles is
  'A reporting schedule, for example "Weekly: construction". Owns its periods.';
comment on column public.reporting_cycles.timezone is
  'IANA time zone for the period boundaries. Defaults to the organisation time zone.';

create trigger reporting_cycles_check_timezone
  before insert or update of timezone on public.reporting_cycles
  for each row execute function private.check_timezone();

create trigger reporting_cycles_touch_updated_at
  before update on public.reporting_cycles
  for each row execute function private.touch_updated_at();

create table public.reporting_periods (
  id           uuid primary key default gen_random_uuid(),
  cycle_id     uuid not null references public.reporting_cycles (id) on delete restrict,
  name         text not null,
  period_start date not null,
  period_end   date not null,
  opens_at     timestamptz not null,
  deadline_at  timestamptz not null,
  late_until   timestamptz,
  status       public.period_status not null default 'active',
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid default auth.uid() references public.profiles (id) on delete set null,
  constraint reporting_periods_name_key unique (cycle_id, name),
  constraint reporting_periods_name_length check (char_length(name) between 1 and 120),
  constraint reporting_periods_dates check (period_end >= period_start),
  constraint reporting_periods_deadline_after_open check (deadline_at > opens_at),
  constraint reporting_periods_late_after_deadline check (late_until is null or late_until > deadline_at),
  constraint reporting_periods_notes_length check (notes is null or char_length(notes) <= 1000),
  -- Periods in the same cycle never overlap (cancelled periods are ignored).
  constraint reporting_periods_no_overlap exclude using gist (
    cycle_id with =,
    daterange(period_start, period_end, '[]') with &&
  ) where (status <> 'cancelled')
);

comment on table public.reporting_periods is
  'A reporting window such as "Week 1 · 7-13 Dec 2026", with opening, deadline and late-window times.';

create index reporting_periods_cycle_start_idx on public.reporting_periods (cycle_id, period_start desc);

create trigger reporting_periods_touch_updated_at
  before update on public.reporting_periods
  for each row execute function private.touch_updated_at();

-- The effective state of each period, computed from its dates at query time.
-- security_invoker: the caller's RLS on reporting_periods applies.
create view public.reporting_period_states
with (security_invoker = true)
as
select
  p.id,
  p.cycle_id,
  p.name,
  p.period_start,
  p.period_end,
  p.opens_at,
  p.deadline_at,
  p.late_until,
  p.status,
  (case
     when p.status = 'cancelled' then 'cancelled'
     when p.status = 'closed' then 'closed'
     when now() < p.opens_at then 'upcoming'
     when now() <= p.deadline_at then 'open'
     when p.late_until is not null and now() <= p.late_until then 'late'
     else 'closed'
   end)::public.period_state as effective_state
from public.reporting_periods p;

comment on view public.reporting_period_states is
  'Reporting periods with their effective state (upcoming, open, late, closed, cancelled).';
