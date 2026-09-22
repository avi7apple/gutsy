-- CRITICAL SECURITY FIX: lock subscription/entitlement columns to service-role writes only.
--
-- The problem:
--   `user_profiles` has RLS policy "Users can read and update own profile"
--   (`for all using (auth.uid() = id) with check (auth.uid() = id)`), added in
--   20260215000000_user_profiles.sql. This is a row-ownership check only —
--   Postgres RLS in this project has never restricted *which columns* an
--   owner can write. Every subscription write in the app so far
--   (lib/subscription-access.ts `updateSubscriptionProfile`) has gone through
--   the client's own anon-key + user-JWT session, the same credentials any
--   authenticated user already has. That means any signed-in user can call
--   the Supabase REST/JS API directly (their own session, no exploit needed)
--   and run e.g.:
--
--     supabase.from('user_profiles')
--       .update({ subscription_status: 'active', is_trial_active: false })
--       .eq('id', myOwnId)
--
--   ...and hasPaidAccess() (lib/subscription-access.ts) trusts that column
--   directly. This bypasses RevenueCat/Apple/Google billing entirely, and
--   because syncProfileWithRevenueCat() deliberately never demotes a
--   Supabase row that already shows paid access (to protect real
--   subscribers from a transient RC/network hiccup), a single fabricated
--   write like this persists indefinitely.
--
-- The fix:
--   A BEFORE UPDATE trigger that reverts the protected entitlement columns
--   to their OLD values whenever the write is NOT made by the service role.
--   Reading these columns is unaffected — the existing row-ownership SELECT
--   policy is untouched, and this trigger only ever intervenes on UPDATE.
--   Client writes to non-protected columns (full_name, onboarding,
--   notification_settings, privacy_settings, has_seen_paywall,
--   paywall_view_count, last_active_at, etc.) are unaffected.
--
--   Going forward, the ONLY way to legitimately set these columns is via the
--   `sync-subscription` Edge Function (supabase/functions/sync-subscription),
--   which authenticates the caller from their own JWT, independently
--   verifies their entitlement against RevenueCat's REST API using a
--   server-side secret key, and only then writes via the service-role
--   client. See that function's file for the full design + deploy steps.
--
-- IMPORTANT — deployment order:
--   Applying this migration BEFORE the sync-subscription Edge Function is
--   deployed and EXPO_PUBLIC_USE_SYNC_SUBSCRIPTION_FN-gated client change is
--   shipped will break the app's own ability to grant access to real
--   paying users (their client-side writes will be silently reverted by
--   this same trigger). Deploy the Edge Function FIRST, ship the client
--   update that calls it, verify a real purchase/restore/trial flow
--   end-to-end in sandbox, and only then apply this migration to
--   production.

create or replace function public.protect_subscription_columns()
returns trigger as $$
begin
  -- service_role requests carry role "service_role" in the JWT claims that
  -- PostgREST/Supabase surfaces via auth.role(). Anything else (anon,
  -- authenticated) is a client session and must not be able to move these
  -- columns.
  if auth.role() <> 'service_role' then
    new.subscription_status       := old.subscription_status;
    new.subscription_tier         := old.subscription_tier;
    new.is_trial_active           := old.is_trial_active;
    new.trial_started_at          := old.trial_started_at;
    new.trial_ends_at             := old.trial_ends_at;
    new.trial_started_count       := old.trial_started_count;
    new.current_period_ends_at    := old.current_period_ends_at;
    new.original_purchase_date    := old.original_purchase_date;
    new.will_renew                := old.will_renew;
    new.cancelled_at              := old.cancelled_at;
    new.store                     := old.store;
    new.product_id                := old.product_id;
    new.currency                  := old.currency;
    new.price_paid                := old.price_paid;
    new.revenuecat_app_user_id    := old.revenuecat_app_user_id;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists protect_subscription_columns_trigger on public.user_profiles;
create trigger protect_subscription_columns_trigger
  before update on public.user_profiles
  for each row execute function public.protect_subscription_columns();
