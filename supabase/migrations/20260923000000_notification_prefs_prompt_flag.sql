-- Notification preferences moved from the paywall funnel to a one-time prompt
-- on the Home screen after signup. This flag ensures it's only ever shown once
-- per account, regardless of device or reinstall.
alter table public.user_profiles
  add column if not exists notification_prefs_prompted boolean not null default false;
