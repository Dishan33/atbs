-- Usage sprint 2: extend events allow-list, add public.feedback table with RLS,
-- and add monthly manual 12-month retention helper public.purge_old_usage_data().
-- Additive only: preserves sprint 1's public.events table and public.purge_old_events().

-- 1. Extend public.events allowed event names (inline check in 20261214074059_events.sql
--    auto-generated constraint name events_name_check).
alter table public.events drop constraint if exists events_name_check;
alter table public.events add constraint events_name_check check (
  name in (
    'page_view',
    'progress_save',
    'bookmark',
    'share_click',
    'sign_in_start',
    'sign_in_complete',
    'feedback_shown',
    'feedback_submitted',
    'feedback_dismissed',
    'sign_in_prompt_shown',
    'sign_in_prompt_clicked',
    'post_exam_link_click'
  )
);

-- 2. In-product feedback table (INSERT-only for anon and authenticated).
create table if not exists public.feedback (
  id            bigint generated always as identity primary key,
  device_id     uuid null,
  user_id       uuid null references auth.users(id) on delete set null,
  path          text not null check (char_length(path) <= 300),
  programme     text check (programme in ('mapc', 'bapch', 'meg', 'other')),
  course        text check (char_length(course) <= 20),
  helpful       boolean,
  missing       text[] not null default '{}'::text[] check (
                  missing <@ array['bapch_notes', 'flashcards', 'answer_banks', 'mock_tests', 'hindi', 'other']::text[]
                  and cardinality(missing) <= 6
                ),
  missing_other text check (
                  char_length(missing_other) <= 200
                  and missing_other = btrim(missing_other)
                  and missing_other !~ '[[:cntrl:]]'
                  and missing_other !~ '[[:space:]]{2,}'
                ),
  comment       text check (
                  char_length(comment) <= 300
                  and comment = btrim(comment)
                  and comment !~ '[[:cntrl:]]'
                  and comment !~ '[[:space:]]{2,}'
                ),
  created_at    timestamptz not null default now(),
  constraint feedback_missing_other_requires_other check (
    missing_other is null or 'other' = any(missing)
  )
);

create index if not exists feedback_created_idx on public.feedback (created_at);

alter table public.feedback enable row level security;

drop policy if exists feedback_insert_anon on public.feedback;
drop policy if exists feedback_insert_public on public.feedback;
create policy feedback_insert_public on public.feedback
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

revoke all on table public.feedback from public, anon, authenticated;
grant insert on table public.feedback to anon, authenticated;
revoke select, update, delete on table public.feedback from anon, authenticated;

-- Defensive sequence USAGE grant matching sprint 1 so PostgREST inserts from
-- anon/authenticated never hit a sequence permission error.
do $$
declare
  seq text;
begin
  seq := pg_get_serial_sequence('public.feedback', 'id');
  if seq is not null then
    execute format('grant usage on sequence %s to anon, authenticated', seq);
  end if;
end $$;

-- 3. 12-month retention helper: documented MONTHLY MANUAL step (no pg_cron).
--    Procedure: on the first Monday of each month, run
--      select public.purge_old_usage_data();
--    in the Supabase SQL editor, and note the date and rows deleted.
--    Nothing is deleted before 12 months have passed, so a missed month is harmless.
create or replace function public.purge_old_usage_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  events_deleted   bigint;
  feedback_deleted bigint;
begin
  delete from public.events
  where created_at < pg_catalog.now() - interval '12 months';
  get diagnostics events_deleted = row_count;

  delete from public.feedback
  where created_at < pg_catalog.now() - interval '12 months';
  get diagnostics feedback_deleted = row_count;

  return pg_catalog.jsonb_build_object(
    'events_deleted', events_deleted,
    'feedback_deleted', feedback_deleted
  );
end;
$$;

revoke all on function public.purge_old_usage_data() from public, anon, authenticated;
grant execute on function public.purge_old_usage_data() to service_role;
