# Gutsy App Audit Checklist

Full-app edge case audit conducted 2026-09-22. Ordered easy → hard within each
severity band so fixes land roughly in that order. Status legend: ⬜ not started · 🔄 in progress · ✅ fixed · ❌ won't fix (with reason)

## Critical

- ⬜ **RLS policy lets any signed-in user self-grant `subscription_status: active`** — `supabase/migrations/20260215000000_user_profiles.sql:13`. Policy is `for all using (auth.uid() = id)` with no column protection; client can write subscription columns directly via anon key + own session.
- ⬜ **Failed recall fetches render as "verified clean" safety status** — `lib/product-recalls.ts:455`, `lib/discover-entity-safety.ts:28`. Network/API errors are swallowed into an empty success result indistinguishable from a genuine clean check.

## High

- ⬜ **Duplicate achievement/milestone notifications fire twice per scan** — `app/scan-result.tsx` (`loadScanResult` + `loadAlternativesForResult` both call `checkAchievementsAfterScan`).
- ⬜ **OAuth deep-link failure can strand an authenticated user with a stuck spinner** — `app/create-account.tsx:40` `handleOAuthRedirect` has no try/catch, no `setLoading(null)` on failure.
- ⬜ **Onboarding answers/notification prefs can permanently fail to sync to account** — `lib/auth.ts:187` `syncOnboardingToAccount` has no retry after a failed push.
- ✅ **Sign-out doesn't clear local onboarding/paywall-funnel data** — `app/(tabs)/profile.tsx:212` `handleSignOut`. Fixed: added `clearOnboardingProfile()`/`clearOnboardingProgress()`/`clearOnboardingNotificationPreferences()` and wired them into sign-out. Deliberately left the "has signed in before" / funnel-step flags alone — those exist so a returning user goes straight to sign-in rather than replaying the trial funnel; only per-user profile data (name, answers) is wiped.

## Medium

- ✅ **Network failures during product lookup misreported as "not in database"** — `lib/product-lookup.ts`, `app/scan-content.tsx:903`. Fixed: the 4 external source functions (OFF, USDA, UPCItemDB, BarcodeLookup) now rethrow a genuine network/timeout failure instead of silently swallowing it to `null` alongside a clean "not found" response; `lookupProduct` tracks attempts vs. network failures and throws a distinguishable network error only when *every* source failed due to connectivity (not just "none of them had it"). `scan-content.tsx`'s barcode catch blocks now check `isNetworkRequestFailure` and show a "Connection Issue" alert instead of "Product Not Found" (and no longer suggest Photo Mode, which would fail for the same reason).
- ✅ **`__DEV__`-gated test account bypass directly upserts `subscription_status: active`** — `app/create-account.tsx:137`. Fixed: removed the dev QA sign-in helper, its button, and its now-dead styles entirely, per the audit's own recommendation — it wrote the subscription column directly from the client, the exact shape of bypass this whole pass is closing, and its own comment already said to remove it before shipping. (If simulator testing without a real purchase is still needed, it should go through the same server-side path as a real purchase, not a direct client upsert.)
- ✅ **Questionnaire-completion flag can get permanently stuck "incomplete"** — `lib/onboarding-progress.ts:189`, only `profile-ready` sets the flag. Fixed: `userHasCompletedQuestionnaire` now self-heals — if all questionnaire fields are answered and the user has moved past `profile-ready`/`building-profile` (locally or in the cloud profile), it marks the flag complete instead of returning false forever.
- ✅ **Debug "Send Test Notifications" / "Reset Review Prompt Flag" UI still live in production** — `app/profile/notifications.tsx:260`. Fixed: removed the entire testing card and its now-dead handlers/styles.
- ✅ **Notification permission revocation mid-session goes undetected** — `app/profile/notifications.tsx:64`. Fixed: added an `AppState` listener that re-checks permission status whenever the app returns to foreground.
- ✅ **Duplicate daily reminder times can be added with no dedup** — `components/NotificationTimeEditor.tsx:152`, `lib/profile-settings.ts:22`. Fixed: add/edit now block duplicate times with an alert, and `parseNotificationSettings` de-dupes on load as defense-in-depth for already-saved duplicates.
- ✅ **History hard-caps at 100 scans, no pagination, no indicator** — `app/(tabs)/history.tsx:51`. Fixed: added real pagination — the first page still loads 100 scans, but a "Load older scans" button now fetches the next page (100 at a time via `.range()`) and appends it, only shown when there's actually more to load.
- ⬜ **Anonymous-purchase linking trusts stale cached CustomerInfo without re-verifying** — `lib/subscription-access.ts:239`, `lib/pending-purchase-storage.ts` (48h TTL AsyncStorage blob).
- ✅ **Discover premium guard flashes gated content before redirecting** — `app/discover/category/[id].tsx`, `chain/[id].tsx`, `retailer/[id].tsx` (same pattern as scan-result, effect-driven redirect doesn't block first render). Fixed app-wide: all 8 screens using `usePremiumAccessGuard()` (scan-result, ingredient-detail, additive-detail, recall-detail, case-detail, and the 3 discover detail screens) now capture its boolean return and render `null`/a skeleton until access is confirmed, instead of only redirecting via a `useEffect` after the first paint.

## Low

- ✅ **Review-prompt threshold left at `>=1` instead of `>=5`** — `lib/review-prompt.ts:22`. Fixed: threshold restored to 5 scans, TODO removed.
- ✅ **`scan-content.tsx` missing unmount guard during async product lookups** — no `isMountedRef` pattern (present elsewhere in `scan-result.tsx`). Fixed: added `isMountedRef`, guarded post-await `setState` calls in both barcode-analysis paths, `persistScanResult`, `loadAlternativesForResult`, and `runPhotoAnalysis`.
- ✅ **Silent failure on history swipe-to-delete** — `app/(tabs)/history.tsx:204`. Fixed: now shows an alert on delete failure instead of failing silently.
- ✅ **Local notification-scheduling failures swallowed after successful Supabase save** — `lib/notification-service.ts:169`, UI always reports "Saved". Fixed: the three schedule* methods now rethrow instead of swallowing, and `handleSave` in `app/profile/notifications.tsx` reports a distinct "saved, but reminders may not fire" message when local scheduling fails after a successful Supabase write.
- ✅ **FlatList keys include array index, causing unnecessary remounts** — `components/discover/DiscoverProductListScreen.tsx:184`. Fixed: key is now just the (already-unique) barcode.
- ✅ **Unhandled promise rejections on fire-and-forget image prefetch** — `lib/prefetch-discover-assets.ts`. Fixed: added `.catch(() => {})` to both prefetch call sites.
- ✅ **Misconfigured/missing RevenueCat entitlement ID silently falls back to "any active entitlement"** — `lib/revenuecat.ts:255`. Fixed: fallback now only applies when there's exactly one unambiguous active entitlement; otherwise fails closed instead of guessing among several.
- ✅ **Deep-link scan results lose retry button that direct scans get** — `app/scan-result.tsx:518` (barcode/chain_menu paths swallow error without enabling "Try Again"). Fixed: the `params.id` condition gating `loadError` was dropped, so network failures on any entry path (barcode, chain_menu, id) now enable the retry button.
- ✅ **Unawaited AsyncStorage write before navigation in onboarding question screens** — `app/onboarding/goal.tsx:28` and siblings. Fixed: all six question screens now `.catch()` the write and always navigate forward via `.finally()`, so a rare storage error can't strand the user on the screen via an unhandled rejection.
- ✅ **Theoretical double-tap race on sign-in buttons** — `app/create-account.tsx:118`, `disabled` prop lags one render behind tap. Fixed: added an explicit `if (loading) return;` guard at the top of `handleSignIn`.
