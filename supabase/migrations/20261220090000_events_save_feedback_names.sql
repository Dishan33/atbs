-- Usage: allow the "save" key moment and feedback funnel event names.
-- Additive only: re-creates events_name_check with every name allowed by
-- 20261214090000_feedback_retention.sql plus four new ones sent by the client
-- allow-list in usage.js:
--   save_click       "Mark unit done" toggle activated (unit-progress.js)
--   save_success     the unit progress was saved on this device (unit-progress.js)
--   feedback_open    the feedback card opened (feedback.js, alongside feedback_shown)
--   feedback_submit  feedback was sent (feedback.js, alongside feedback_submitted)
-- Until this is applied, inserts of the new names are rejected by the old constraint;
-- usage.js posts them in a separate request so established events are not lost.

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
    'feedback_submit'
  )
);
