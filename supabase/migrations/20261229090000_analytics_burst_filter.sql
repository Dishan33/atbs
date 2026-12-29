-- Analytics: reversible, read-only filter for crawler-like bursts that mint a new device on every page.
-- Additive only. Creates a private schema with two small settings tables and three views computed from
-- public.events. Nothing here updates, deletes or triggers on public.events, and client tracking is unchanged.
-- Documentation, the daily reporting query and how to disable or exempt: supabase/reports/README.md.
--
-- Baseline DAU (unchanged definition): distinct device_id per IST day among events whose props.bot and
-- props.internal are not true. Filtered DAU additionally leaves out devices flagged by
-- analytics_private.burst_devices. A device is flagged only when ALL of these hold:
--   1. its entire history in public.events is exactly one event, a page_view (one page, no saves, bookmarks,
--      sign-in or feedback events, no second visit; a device that ever comes back is unflagged automatically);
--   2. it is not signed in (user_id null) and has no ref, utm_source, utm_medium, utm_campaign or
--      props.referrer_host;
--   3. it is not already marked bot or internal (those are outside the baseline anyway) and not exempted in
--      analytics_private.burst_filter_exemptions;
--   4. within +/- window_seconds of it there are at least min_devices such single-page devices (itself
--      included) on at least min_distinct_paths distinct paths;
--   5. no other such device in that window opened the same path (several people opening one shared link
--      are a class, not a crawler).
-- Turning the filter off (enabled = false) makes filtered DAU equal baseline DAU; nothing is lost.

create schema if not exists analytics_private;
revoke all on schema analytics_private from public, anon, authenticated;
grant usage on schema analytics_private to service_role;
-- Supabase's default privileges grant new objects to anon and authenticated: keep this schema private.
alter default privileges in schema analytics_private revoke all on tables from public, anon, authenticated;
alter default privileges in schema analytics_private revoke all on functions from public, anon, authenticated;
alter default privileges in schema analytics_private revoke all on sequences from public, anon, authenticated;

-- One row of settings. Edit it to tune or disable the filter.
create table if not exists analytics_private.burst_filter_settings (
  singleton          boolean primary key default true check (singleton),
  enabled            boolean not null default true,
  window_seconds     integer not null default 60 check (window_seconds between 1 and 3600),
  min_devices        integer not null default 6 check (min_devices >= 2),
  min_distinct_paths integer not null default 6 check (min_distinct_paths >= 2),
  updated_at         timestamptz not null default now()
);
insert into analytics_private.burst_filter_settings (singleton) values (true) on conflict (singleton) do nothing;

-- Devices that must always count (for example a real student you have confirmed).
create table if not exists analytics_private.burst_filter_exemptions (
  device_id  uuid primary key,
  note       text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);

alter table analytics_private.burst_filter_settings enable row level security;
alter table analytics_private.burst_filter_exemptions enable row level security;
revoke all on table analytics_private.burst_filter_settings, analytics_private.burst_filter_exemptions from public, anon, authenticated;
grant select, insert, update, delete on table analytics_private.burst_filter_settings, analytics_private.burst_filter_exemptions to service_role;
-- service_role bypasses RLS; no policies, so no other role can read these rows even if granted by mistake.

-- Single-page, unattributed, signed-out devices: the only devices the burst rule can ever flag.
create or replace view analytics_private.burst_candidates with (security_invoker = true) as
with per_device as (
  select
    e.device_id,
    count(*) as events,
    min(e.created_at) as at,
    min(e.path) as path,
    bool_and(e.name = 'page_view') as only_page_views,
    bool_or(e.user_id is not null) as signed_in,
    bool_or(
      coalesce(e.ref, '') <> '' or coalesce(e.utm_source, '') <> '' or coalesce(e.utm_medium, '') <> ''
      or coalesce(e.utm_campaign, '') <> '' or coalesce(e.props ->> 'referrer_host', '') <> ''
    ) as attributed,
    bool_or(coalesce(e.props ->> 'bot', '') = 'true' or coalesce(e.props ->> 'internal', '') = 'true') as bot_or_internal
  from public.events e
  group by e.device_id
)
select d.device_id, d.at, (d.at at time zone 'Asia/Kolkata')::date as ist_day, d.path
from per_device d
where d.events = 1
  and d.only_page_views
  and not d.signed_in
  and not d.attributed
  and not d.bot_or_internal
  and not exists (select 1 from analytics_private.burst_filter_exemptions x where x.device_id = d.device_id);

-- Devices excluded from filtered DAU, with the size of the burst they arrived in. Empty when disabled.
create or replace view analytics_private.burst_devices with (security_invoker = true) as
select c.device_id, c.ist_day, c.at, c.path, w.devices as burst_devices, w.paths as burst_paths
from analytics_private.burst_candidates c
cross join analytics_private.burst_filter_settings s
cross join lateral (
  select
    count(*) as devices,
    count(distinct n.path) as paths,
    count(*) filter (where n.path = c.path) as same_path
  from analytics_private.burst_candidates n
  where n.at between c.at - make_interval(secs => s.window_seconds) and c.at + make_interval(secs => s.window_seconds)
) w
where s.enabled
  and w.devices >= s.min_devices
  and w.paths >= s.min_distinct_paths
  and w.same_path = 1;

-- The daily report: baseline (unfiltered) DAU, filtered DAU and excluded devices per IST day.
create or replace view analytics_private.daily_active_devices with (security_invoker = true) as
with counted as (
  select distinct (e.created_at at time zone 'Asia/Kolkata')::date as ist_day, e.device_id
  from public.events e
  where (e.props ->> 'bot') is distinct from 'true'
    and (e.props ->> 'internal') is distinct from 'true'
)
select
  c.ist_day,
  count(*) as baseline_dau,
  count(*) filter (where b.device_id is null) as filtered_dau,
  count(*) filter (where b.device_id is not null) as excluded_burst_devices
from counted c
left join analytics_private.burst_devices b on b.device_id = c.device_id and b.ist_day = c.ist_day
group by c.ist_day;

revoke all on table analytics_private.burst_candidates, analytics_private.burst_devices, analytics_private.daily_active_devices from public, anon, authenticated;
grant select on table analytics_private.burst_candidates, analytics_private.burst_devices, analytics_private.daily_active_devices to service_role;
