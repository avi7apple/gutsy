import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AppleAuthentication from "expo-apple-authentication";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
type Router = ReturnType<typeof useRouter>;
import { Platform } from "react-native";
import { applyOnboardingProfileToLocal, getOnboardingProfile, mergeOnboardingProfiles } from "@/lib/onboarding-storage";
import { notificationService } from "@/lib/notification-service";
import {
  hasAnyQuestionnaireProgress,
  loadAccountAnswers,
  NO_ACCOUNT_ROUTE,
  resolveOnboardingResumeRoute,
  resolvePaidRoute,
  resolvePostQuestionnaireFunnelRoute,
  userHasCompletedQuestionnaire,
} from "@/lib/onboarding-progress";
import {
  clearLocalPaywallFunnelStep,
  hasDeviceSignedInBefore,
  markDeviceHasSignedIn,
} from "@/lib/paywall-funnel-storage";
import { getPendingPurchase } from "@/lib/pending-purchase-storage";
import { evaluateSubscriptionAccess, linkRevenueCatSubscriptionForUser } from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import { formatAppleCredentialName, resolveDisplayFullName } from "@/lib/user-display-name";

// In Supabase Dashboard → Authentication → URL Configuration, add this redirect URL:
// gutsy://auth/callback (or your custom scheme + /auth/callback)

// Required for WebBrowser.authSession on web
WebBrowser.maybeCompleteAuthSession();

/** Fixed redirect URL so Supabase always redirects to the app, never to localhost. */
const APP_REDIRECT_SCHEME = "gutsy";
const APP_REDIRECT_PATH = "auth/callback";

/** Build redirect URL for OAuth. Always use app scheme to avoid localhost redirects in Expo Go. */
export function getRedirectUri(): string {
  return `${APP_REDIRECT_SCHEME}://${APP_REDIRECT_PATH}`;
}

/** Parse tokens from Supabase OAuth redirect URL (hash fragment) */
function parseSessionFromUrl(url: string): { access_token: string; refresh_token: string } | null {
  const hash = url.includes("#") ? url.split("#")[1] : "";
  if (!hash) return null;
  const params = Object.fromEntries(new URLSearchParams(hash));
  const access_token = params.access_token;
  const refresh_token = params.refresh_token;
  if (!access_token || !refresh_token) return null;
  return { access_token, refresh_token };
}

/**
 * Persist the user's full name to Supabase auth metadata and user_profiles.
 * Returns false when it didn't reach the account.
 */
async function persistUserFullName(fullName: string): Promise<boolean> {
  const trimmed = fullName.trim();
  if (!trimmed) return true;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;

  const { error: authError } = await supabase.auth.updateUser({
    data: {
      full_name: trimmed,
      name: trimmed,
    },
  });
  if (authError) {
    console.warn("persistUserFullName auth update failed:", authError.message);
  }

  const { error: profileError } = await supabase.from("user_profiles").upsert(
    {
      id: user.id,
      email: user.email ?? undefined,
      full_name: trimmed,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (profileError) {
    console.warn("persistUserFullName profile update failed:", profileError.message);
  }
  return !authError && !profileError;
}

const PENDING_APPLE_NAME_KEY = "gutsy:pending_apple_name";

/**
 * Apple shares the name only the first time someone approves the app, so it is
 * kept on the phone until it has reached the account. Without this, a sign-in
 * that fails right after Apple's sheet loses the name for good.
 */
async function savePendingAppleName(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_APPLE_NAME_KEY);
    if (!raw) return;
    const pending = JSON.parse(raw) as { appleUser: string; fullName: string };

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const apple = user?.identities?.find((identity) => identity.provider === "apple");
    // Someone else's name (a shared phone) stays put until that person signs in.
    if (!apple || (apple.identity_data?.sub ?? apple.id) !== pending.appleUser) return;

    // A name that's already on the account may have been typed in; keep it.
    const hasName = Boolean(resolveDisplayFullName(user));
    if (hasName || (await persistUserFullName(pending.fullName))) {
      await AsyncStorage.removeItem(PENDING_APPLE_NAME_KEY);
    }
  } catch (e) {
    console.warn("[auth] Saving the Apple name failed; it is retried on the next start:", e);
  }
}

/**
 * Native Sign in with Apple on iOS — captures fullName on the user's first authorization.
 */
export async function signInWithAppleNative(): Promise<{ error: Error | null }> {
  try {
    const available = await AppleAuthentication.isAvailableAsync();
    if (!available) {
      return signInWithOAuth("apple");
    }

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });

    if (!credential.identityToken) {
      return { error: new Error("No identity token from Apple") };
    }

    // Before the server is asked: it may refuse, and Apple won't send the name again.
    const fullName = formatAppleCredentialName(credential.fullName);
    if (fullName) {
      await AsyncStorage.setItem(
        PENDING_APPLE_NAME_KEY,
        JSON.stringify({ appleUser: credential.user, fullName }),
      ).catch(() => {});
    }

    const { error: signInError } = await supabase.auth.signInWithIdToken({
      provider: "apple",
      token: credential.identityToken,
    });
    if (signInError) return { error: signInError };

    await savePendingAppleName();

    return { error: null };
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "ERR_REQUEST_CANCELED") {
      return { error: new Error("Sign in cancelled") };
    }
    return {
      error: error instanceof Error ? error : new Error("Apple sign in failed"),
    };
  }
}

/**
 * Sign in with apple | google. On iOS, Apple uses the native sheet so we can
 * read the user's name from their Apple ID on first sign-in.
 */
export async function signInWithProvider(provider: "apple" | "google"): Promise<{ error: Error | null }> {
  if (provider === "apple" && Platform.OS === "ios") {
    return signInWithAppleNative();
  }
  return signInWithOAuth(provider);
}

/**
 * Sign in with OAuth provider (apple | google).
 * Opens browser, then sets session from redirect URL.
 */
export async function signInWithOAuth(provider: "apple" | "google"): Promise<{ error: Error | null }> {
  const redirectTo = getRedirectUri();
  const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (oauthError) return { error: oauthError };
  if (!data?.url) return { error: new Error("No auth URL returned") };

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

  if (result.type !== "success" || !result.url) {
    return { error: new Error(result.type === "cancel" ? "Sign in cancelled" : "Sign in failed") };
  }

  const tokens = parseSessionFromUrl(result.url);
  if (!tokens) return { error: new Error("Could not get session from redirect") };

  const { error: sessionError } = await supabase.auth.setSession({
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
  });

  if (sessionError) return { error: sessionError };

  return { error: null };
}

const ONBOARDING_SYNC_PENDING_KEY = "gutsy:onboarding_sync_pending";

/**
 * After sign-in: sync local onboarding data to Supabase user_profiles.
 * Call this once the session is established.
 *
 * If the upsert fails (e.g. a network drop right after account creation),
 * a "pending" flag is left in AsyncStorage so retryPendingOnboardingSync()
 * can pick this up again later — without a retry mechanism, a failed sync
 * here means the user's questionnaire answers and notification prefs never
 * reach their account, silently, forever.
 */
export async function syncOnboardingToAccount(): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const local = await getOnboardingProfile();
  const { data: existingProfile } = await supabase
    .from("user_profiles")
    .select("full_name, onboarding")
    .eq("id", user.id)
    .maybeSingle();

  const cloudOnboarding = (existingProfile?.onboarding as Partial<typeof local> | null) ?? null;

  await applyOnboardingProfileToLocal(cloudOnboarding ?? {});
  const refreshedLocal = await getOnboardingProfile();
  const profile = mergeOnboardingProfiles(refreshedLocal, cloudOnboarding);
  const hasOnboarding = Boolean(profile.goal);

  const fullName = resolveDisplayFullName(user, existingProfile?.full_name);

  const payload: Record<string, unknown> = {
    id: user.id,
    email: user.email ?? undefined,
    updated_at: new Date().toISOString(),
  };

  if (fullName) {
    payload.full_name = fullName;
  }

  // Push merged onboarding when either side has answers — never wipe cloud
  // data with empty local storage (e.g. fresh install on a second device).
  if (hasOnboarding) {
    payload.onboarding = {
      goal: profile.goal,
      skinConcern: profile.skinConcern,
      skinType: profile.skinType,
      water: profile.water,
      trigger: profile.trigger,
      skinFeel: profile.skinFeel,
      bloating: profile.bloating,
      digestion: profile.digestion,
      energyMood: profile.energyMood,
      processedFood: profile.processedFood,
      allergies: profile.allergies,
      sensitivities: profile.sensitivities,
      diet: profile.diet,
      household: profile.household,
      country: profile.country,
    };
  }

  const { error: upsertError } = await supabase.from("user_profiles").upsert(payload, { onConflict: "id" });

  if (upsertError) {
    await AsyncStorage.setItem(ONBOARDING_SYNC_PENDING_KEY, "1").catch(() => {});
    throw upsertError;
  }
  await AsyncStorage.removeItem(ONBOARDING_SYNC_PENDING_KEY).catch(() => {});
}

/**
 * After an edit in Your gut profile, or a paid customer's onboarding: copy the answers
 * to the account. Marked pending first, so an edit made offline is sent on a later start instead of being lost.
 * Returns false when it hasn't reached the account yet.
 */
export async function syncAnswersToAccount(): Promise<boolean> {
  try {
    await AsyncStorage.setItem(ONBOARDING_SYNC_PENDING_KEY, "1");
    // Don't hold the Save button on a bad connection; the sync carries on by itself.
    await Promise.race([syncOnboardingToAccount(), new Promise((resolve) => setTimeout(resolve, 8_000))]);
    return (await AsyncStorage.getItem(ONBOARDING_SYNC_PENDING_KEY)) === null;
  } catch (e) {
    console.warn("[auth] Edited answers not synced yet:", e);
    return false;
  }
}

/**
 * Best-effort retry of a previously-failed syncOnboardingToAccount() call.
 * Safe to call on every cold start for an authenticated user — it's a no-op
 * unless a prior sync attempt actually failed and left the pending flag set.
 */
export async function retryPendingOnboardingSyncIfNeeded(): Promise<void> {
  await savePendingAppleName();
  try {
    const pending = await AsyncStorage.getItem(ONBOARDING_SYNC_PENDING_KEY);
    if (pending !== "1") return;
    await syncOnboardingToAccount();
  } catch (e) {
    console.warn("[auth] Retry of pending onboarding sync failed:", e);
  }
}

/**
 * Decide where to send the user after a successful sign-in / sign-up.
 *
 * Priority:
 * 1. No auth user → paywall (defensive, shouldn't happen).
 * 2. No answers and no purchase waiting → Welcome, which says no account was found.
 *    Checked before the subscription: linking would move it here from their real account.
 * 3. Paid access (Supabase and/or RevenueCat) → /(tabs), or the first unanswered question.
 * 4. Onboarding already completed in Supabase → /paywall (returning user, just needs to subscribe).
 * 5. Onboarding unfinished → push into the onboarding funnel so they hit the paywall there.
 */
export async function finalizePostAuth(router: Pick<Router, "replace">): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    router.replace("/paywall" as any);
    return;
  }

  // Throws when the account can't be read; the screen then offers "Try again".
  const { answers } = await loadAccountAnswers(user.id);
  if (!hasAnyQuestionnaireProgress(answers) && !(await getPendingPurchase())) {
    router.replace(NO_ACCOUNT_ROUTE as any);
    return;
  }

  // The account now exists — cancel the "come finish your account" reminder
  // scheduled when they first landed on create-account with a pending
  // anonymous purchase (no-op if none was ever scheduled).
  void notificationService.cancelCompleteAccountReminder();

  const returningDevice = await hasDeviceSignedInBefore();
  await markDeviceHasSignedIn();

  try {
    // Best-effort: a failed copy of the answers is retried on a later start, and
    // must not skip the purchase check below.
    try {
      await syncOnboardingToAccount();
    } catch (err) {
      console.warn("Post-auth onboarding sync failed:", err);
    }

    try {
      // Linked means paid, so skip the second full check: Home runs it anyway.
      if (await linkRevenueCatSubscriptionForUser(user.id, { allowDemotion: false })) {
        router.replace((await resolvePaidRoute(answers)) as any);
        return;
      }
    } catch (err) {
      console.warn("Post-auth RevenueCat sync failed:", err);
    }

    const access = await evaluateSubscriptionAccess(user.id, {
      allowDemotion: false,
    });
    if (access.hasPaidAccess) {
      router.replace((await resolvePaidRoute(answers)) as any);
      return;
    }
  } catch (err) {
    console.warn("Post-auth subscription check failed:", err);
  }

  const hasCompletedQuestionnaire = await userHasCompletedQuestionnaire(user.id);

  if (!hasCompletedQuestionnaire) {
    router.replace((await resolveOnboardingResumeRoute(user.id)) as any);
    return;
  }

  if (returningDevice) {
    await clearLocalPaywallFunnelStep();
  }

  router.replace(
    (await resolvePostQuestionnaireFunnelRoute(user.id, {
      returningDevice,
    })) as any,
  );
}
