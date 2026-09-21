-- Allow newer RevenueCat store values (TEST_STORE, PADDLE, GALAXY) so
-- subscription sync writes don't fail the user_profiles_store_check constraint.
alter table public.user_profiles
  drop constraint if exists user_profiles_store_check;

alter table public.user_profiles
  add constraint user_profiles_store_check
  check (
    store is null
    or store in (
      'APP_STORE',
      'MAC_APP_STORE',
      'PLAY_STORE',
      'STRIPE',
      'PROMOTIONAL',
      'AMAZON',
      'RC_BILLING',
      'EXTERNAL',
      'UNKNOWN_STORE',
      'TEST_STORE',
      'PADDLE',
      'GALAXY'
    )
  );
