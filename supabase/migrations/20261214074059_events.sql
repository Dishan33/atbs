-- First-party, privacy-safe usage events, activation funnel view, and 12-month retention helper.
-- Additive only: does not alter any existing table.

create table if not exists public.events (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  device_id    uuid not null,
  user_id      uuid null references auth.users(id) on delete set null,
  session_id   uuid not null,
  name         text not null check (name in (
                 'page_view',
                 'progress_save',
                 'bookmark',
                 'share_click',
                 'sign_in_start',
                 'sign_in_complete'
               )),
  path         text not null check (char_length(path) <= 300),
  ref          text check (char_length(ref) <= 60),
  utm_source   text check (char_length(utm_source) <= 60),
  utm_medium   text check (char_length(utm_medium) <= 60),
  utm_campaign text check (char_length(utm_campaign) <= 60),
  props        jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 1024)
);

create index if not exists events_device_time_idx on public.events (device_id, created_at);
create index if not exists events_name_time_idx   on public.events (name, created_at);
create index if not exists events_created_at_idx  on public.events (created_at);

alter table public.events enable row level security;

drop policy if exists events_insert_public on public.events;
create policy events_insert_public on public.events
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

revoke all on table public.events from public, anon, authenticated;
grant insert on table public.events to anon, authenticated;
revoke select, update, delete on table public.events from anon, authenticated;

-- Identity columns in Postgres normally use internal sequence access during INSERT without requiring
-- explicit sequence USAGE; grant USAGE defensively so PostgREST inserts from anon/authenticated
-- never hit a sequence permission error.
do $$
declare
  seq text;
begin
  seq := pg_get_serial_sequence('public.events', 'id');
  if seq is not null then
    execute format('grant usage on sequence %s to anon, authenticated', seq);
  end if;
end $$;

-- Activation funnel by cohort day and first-touch source.
-- Service-role / SQL-editor only (not exposed to anon or authenticated clients).
create or replace view public.funnel_activation as
with firsts as (
  select
    device_id,
    min(created_at) filter (where name = 'page_view') as visited_at,
    min(created_at) filter (where name in ('progress_save', 'bookmark')) as first_tool_at,
    min(created_at) filter (where name = 'sign_in_complete') as signed_in_at
  from public.events
  group by device_id
  having min(created_at) filter (where name = 'page_view') is not null
),
returns as (
  select
    f.device_id,
    exists (
      select 1
      from public.events e
      where e.device_id = f.device_id
        and e.created_at > f.visited_at + interval '1 day'
        and e.created_at <= f.visited_at + interval '7 days'
    ) as returned_7d
  from firsts f
)
select
  date_trunc('day', f.visited_at) as cohort_day,
  coalesce(first_ev.utm_source, first_ev.ref, 'direct') as source,
  count(*) as visited,
  count(f.first_tool_at) as used_tool,
  count(f.signed_in_at) as signed_in,
  count(*) filter (where r.returned_7d) as returned_7d
from firsts f
join returns r using (device_id)
left join lateral (
  select e.utm_source, e.ref
  from public.events e
  where e.device_id = f.device_id
  order by e.created_at asc, e.id asc
  limit 1
) first_ev on true
group by 1, 2;

revoke all on public.funnel_activation from public, anon, authenticated;
grant select on public.funnel_activation to service_role;

-- Retention helper: deletes events older than 12 months.
-- NOTE: Schedule this function later (for example weekly via pg_cron or a scheduled job).
-- Do not schedule it in this migration.
create or replace function public.purge_old_events()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count bigint;
begin
  delete from public.events
  where created_at < pg_catalog.now() - interval '12 months';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.purge_old_events() from public, anon, authenticated;
grant execute on function public.purge_old_events() to service_role;
