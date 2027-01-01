-- Usage: allow the first-step entry visibility event name.
-- Additive only: re-creates events_name_check with every name allowed by
-- 20261224090000_events_signin_prompt_dismissed.sql plus one new name sent by the
-- client allow-list in usage.js:
--   save_prompt_shown  the first-step entry ("Open unit notes" + "Mark unit done",
--                      save-prompt.js) was fully on screen in a visible tab; at most
--                      once per page view. props: surface ('home' | 'coursework' |
--                      'assignments' | 'dashboard'), course (progress key, e.g. m001),
--                      programme ('mapc' | 'bapch' | 'meg'), state ('start' | 'next' |
--                      'all_done'). No personal information or note contents.
-- Until this is applied, inserts of the new name are rejected by the old constraint;
-- usage.js posts it in a request of its own so no other events are lost.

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
    'post_exam_link_click',
    'save_click',
    'save_success',
    'feedback_open',
    'feedback_submit',
    'sign_in_prompt_dismissed',
    'save_prompt_shown'
  )
);
