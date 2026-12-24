-- Usage: allow the sign-in prompt dismissal event name.
-- Additive only: re-creates events_name_check with every name allowed by
-- 20261220090000_events_save_feedback_names.sql plus one new name sent by the
-- client allow-list in usage.js:
--   sign_in_prompt_dismissed  the contextual sign-in card was dismissed (feedback.js);
--                             props: trigger, method ('close' | 'not_now' | 'escape')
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
    'sign_in_prompt_dismissed'
  )
);
