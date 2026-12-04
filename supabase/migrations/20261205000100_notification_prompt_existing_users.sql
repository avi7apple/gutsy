-- 20260923000000_notification_prefs_prompt_flag.sql was never applied to
-- production, so the one-time reminders prompt on Home never showed (the app
-- skips it when it can't read the flag).
--
-- Applied 2026-12-05. The user chose: only people who sign up from now on see
-- the prompt; everyone with an account already is marked as asked.

begin;

alter table public.user_profiles
  add column if not exists notification_prefs_prompted boolean not null default false;

update public.user_profiles
  set notification_prefs_prompted = true
  where notification_prefs_prompted = false;

commit;
