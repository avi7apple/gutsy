# Edge Functions

## groq-proxy

**Every Groq call the app makes goes through this function.** The Groq key is a Supabase secret (`GROQ_API_KEY`) and is never in the app bundle. The app (`lib/groq-client.ts` → `fetchGroqChat`) posts the same chat-completions body it used to send Groq; the function checks it (model allowlist, `max_tokens`/`temperature` clamped, 8 MB body cap), forwards it, and returns Groq's JSON unchanged.

Callers are told apart by the JWT the gateway already verified (so **never deploy with `--no-verify-jwt`**):
- signed-in users (`role: authenticated`) — limited per account: 90/min, 3000/day
- pre-signup, e.g. the onboarding scan (`role: anon`, public anon key) — limited per salted-hashed IP: 60/min, 600/day

Counters live in `public.groq_rate_limits` (migration `20261126000000_groq_rate_limits.sql`). The check runs in parallel with the Groq call, so it adds no latency; if the counter errors, the request is allowed. Tune the caps in `LIMITS` in `groq-proxy/index.ts`.

### Providers

The function forwards to one provider, picked by secrets: Azure OpenAI (`AZURE_OPENAI_*`), any OpenAI-compatible API (`AI_COMPAT_BASE_URL`, `AI_COMPAT_API_KEY`, `AI_COMPAT_MODEL`, optional `AI_COMPAT_VISION_MODEL` and `AI_COMPAT_EXTRA_BODY` JSON), or Groq (`GROQ_API_KEY`). Set `AI_PROVIDER=azure|compat|groq` to force one; otherwise the first configured in that order wins. The app's model names are mapped to the provider's.

### Deploy

1. Install [Supabase CLI](https://supabase.com/docs/guides/cli) and link your project:
   ```bash
   supabase link --project-ref YOUR_PROJECT_REF
   ```
2. Set the Groq API key (Dashboard → Edge Functions → Secrets, or CLI). Use a **new** key — the old one was in `eas.json`/git:
   ```bash
   supabase secrets set GROQ_API_KEY=your_new_groq_api_key
   ```
3. Create the rate-limit table + function, then deploy:
   ```bash
   supabase db push
   supabase functions deploy groq-proxy
   ```

Deploy this **before** shipping an app build that uses it — builds from this change no longer have a Groq key and get no AI text until the function is live (scores still work; AI text falls back to rule-based where a fallback exists).

## delete-account

Permanently deletes the calling user's `auth.users` row using the service-role key. The mobile app cannot call `auth.admin.deleteUser` directly because it only has the anon key; without this function the in-app delete leaves orphan `auth.users` rows, which causes old scans/profile data to reappear when the same Apple/Google identity signs in again.

### Deploy

```bash
supabase functions deploy delete-account
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are auto-injected by Supabase at runtime — no manual secret setup required on the hosted platform. For local `supabase functions serve`, export them in your shell first.

### How the app calls it

The Profile screen invokes it via `supabase.functions.invoke("delete-account", { method: "POST" })`, which automatically attaches the user's JWT in the `Authorization` header. The function resolves the caller from that JWT (never trusts a `user_id` in the body), then deletes the row. FK `on delete cascade` constraints on `user_profiles` and `meal_scans` clean up everything else.

### Removing Gutsy from the person's Apple Account

Apple asks apps with Sign in with Apple to revoke the person's token on deletion ([TN3194](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple)). For accounts that use Apple, the app shows Apple's sheet and sends the one-time code as `{ "apple_authorization_code": "…" }`; after the account is deleted, `apple-revoke.ts` swaps it for a token and revokes that. The reply's `apple` field is `revoked`, `not_revoked` or `not_apple`. Apple never blocks a deletion: on `not_revoked` the app shows how to remove Gutsy by hand.

Secrets (from a Sign in with Apple key made at developer.apple.com → Certificates, Identifiers & Profiles → Keys). Never put the `.p8` file in this repo:

```bash
npx supabase secrets set APPLE_TEAM_ID=<10 characters, Membership details> APPLE_KEY_ID=<10 characters, on the key's page>
npx supabase secrets set APPLE_PRIVATE_KEY="$(cat ~/Downloads/AuthKey_<key id>.p8)"
```

This is separate from the Apple provider's OAuth secret in Supabase Auth, which stays empty (native sign-in only).

Tests: `npm run test:account-deletion`.

## sync-subscription

**Security-critical — closes a paywall bypass.** Until this function existed, the app wrote `subscription_status`/`subscription_tier`/trial fields on `user_profiles` directly from the client (anon key + the user's own session). RLS there only checks row ownership, not which columns are touched, so any signed-in user could call the Supabase REST API themselves and set `subscription_status: 'active'` with no involvement from RevenueCat/Apple/Google billing — a complete paywall bypass requiring only a valid login, no jailbreak or exploit. See `supabase/migrations/20260922000000_lock_subscription_columns.sql` for the full writeup and `supabase/functions/sync-subscription/index.ts` for the function's design comments.

This function is now the only legitimate way to set those columns: it resolves the caller from their own JWT, independently re-fetches their real entitlement from RevenueCat's REST API using a server-side secret key, and refuses to write `subscription_status: 'active' | 'trialing'` unless that verified data actually shows an active entitlement. It does **not** reimplement the app's full trial-detection business logic (intro offers, annual-trial windows, etc.) — that stays in `lib/subscription-access.ts`, unchanged. It only gatekeeps the one thing that matters for security: you cannot claim paid access without a real RevenueCat entitlement backing it.

### Deploy — READ THE ORDERING NOTE FIRST

Deploying the DB migration before this function is live (and verified working) will break the app's own ability to grant access to real paying users, because the migration's trigger reverts any subscription-column write that isn't made by the service role — including the app's *current* direct-write path. Deploy in this order:

1. Set secrets (the RevenueCat key here is your **secret** API key from Dashboard → Project Settings → API Keys — different from the public SDK keys already in `.env`, and it must never be put in an `EXPO_PUBLIC_*` variable):
   ```bash
   supabase secrets set REVENUECAT_SECRET_KEY=sk_...
   supabase secrets set REVENUECAT_ENTITLEMENT_ID=<same value as EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID in .env>
   ```
2. Deploy the function:
   ```bash
   supabase functions deploy sync-subscription
   ```
3. Ship the app update — `lib/subscription-access.ts`'s `updateSubscriptionProfile()` already calls this function first and only falls back to the old direct write if the call fails (so this is safe to ship even before step 4).
4. **Test end to end before applying the migration**: a real sandbox purchase, a trial start, and a restore-purchases call. Confirm `subscription_status`/`trial_ends_at`/etc. land correctly on `user_profiles` via this function (check your Supabase logs for the function's invocations, and that no `[RC-SYNC] sync-subscription Edge Function call failed` warning appears in the app logs).
5. Only once step 4 is verified, apply the migration:
   ```bash
   supabase db push
   ```
   (or run `supabase/migrations/20260922000000_lock_subscription_columns.sql` directly in the SQL editor). After this, the fallback direct-write path becomes a harmless no-op — the DB trigger silently reverts it — so this function is the only path that can actually grant access.

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are auto-injected the same as for `delete-account` — no manual setup needed for those three.

## revenuecat-webhook

Keeps `user_profiles` subscription columns current when the app isn't open (trial ended, renewal, cancellation, refund, billing issue). On every RevenueCat event it takes only the user id(s) from the payload, asks RevenueCat's REST API for that user's real state, and writes it with the service role, so a forged call can't grant access.

Setup:

1. `supabase secrets set REVENUECAT_WEBHOOK_TOKEN=<long random string>` (reuses `REVENUECAT_SECRET_KEY` / `REVENUECAT_ENTITLEMENT_ID` from sync-subscription).
2. `supabase functions deploy revenuecat-webhook` (JWT verification stays on).
3. RevenueCat → Integrations → Webhooks: URL `https://<project>.supabase.co/functions/v1/revenuecat-webhook?token=<same string>`, Authorization header `Bearer <anon key>`, both environments.
4. Send a test event: expect 200.
