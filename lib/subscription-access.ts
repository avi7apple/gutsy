import {
  addRevenueCatCustomerInfoListener,
  getActiveRevenueCatEntitlement,
  getRevenueCatCustomerInfo,
  isRevenueCatSupported,
  logInRevenueCatUser,
  restoreRevenueCatPurchases,
} from "@/lib/revenuecat";
import { setPersonProperties } from "@/lib/analytics";
import { notificationService } from "@/lib/notification-service";
import {
  clearPendingPurchase,
  getPendingPurchase,
  type PendingPurchaseContext,
} from "@/lib/pending-purchase-storage";
import { withTimeLimit } from "@/lib/network-errors";
import { wasRecentlyPaid } from "@/lib/paid-access-cache";
import { supabase } from "@/lib/supabase";
import type { CustomerInfo } from "react-native-purchases";

export type SubscriptionProfile = {
  subscription_status: string | null;
  subscription_tier: string | null;
  has_seen_paywall: boolean | null;
  is_trial_active: boolean | null;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  current_period_ends_at: string | null;
  product_id: string | null;
};

export type SubscriptionAccessResult = {
  profile: SubscriptionProfile | null;
  hasPaidAccess: boolean;
  paidViaRevenueCat: boolean;
  /** The server couldn't be reached; access is what this phone last knew. */
  offline?: boolean;
};

export type PurchaseContext = PendingPurchaseContext;

export type SubscriptionSyncOptions = {
  /**
   * When false (default), a missing RevenueCat entitlement must never demote a
   * paid Supabase profile — RC sync failures and sandbox mismatches are common.
   * Only set true for explicit revalidation (e.g. foreground expiry checks).
   */
  allowDemotion?: boolean;
};

const DEFAULT_SYNC_OPTIONS: Required<SubscriptionSyncOptions> = {
  allowDemotion: false,
};

function resolveSyncOptions(
  options?: SubscriptionSyncOptions,
): Required<SubscriptionSyncOptions> {
  return { ...DEFAULT_SYNC_OPTIONS, ...options };
}

export async function getSubscriptionProfile(
  userId: string,
): Promise<SubscriptionProfile | null> {
  const { data, error } = await supabase
    .from("user_profiles")
    .select(
      "subscription_status, subscription_tier, has_seen_paywall, is_trial_active, trial_started_at, trial_ends_at, current_period_ends_at, product_id",
    )
    .eq("id", userId)
    .single();

  if (error) {
    if (error.code === "PGRST116") {
      return null;
    }
    throw error;
  }

  return data;
}

export function hasPaidAccess(profile: SubscriptionProfile | null): boolean {
  if (!profile) return false;

  const normalizedStatus = (profile.subscription_status ?? "").toLowerCase();
  if (normalizedStatus === "active") return true;

  if (normalizedStatus === "trialing") {
    return isTrialNotExpired(profile.trial_ends_at);
  }

  if (profile.is_trial_active) {
    return isTrialNotExpired(profile.trial_ends_at);
  }

  return false;
}

/** Guarantee a user_profiles row exists before subscription writes. */
export async function ensureUserProfileRow(userId: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.from("user_profiles").upsert(
    {
      id: userId,
      email: user?.id === userId ? (user.email ?? undefined) : undefined,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    throw error;
  }
}

const PROFILE_WAIT_MS = 8000;

/** The profile for deciding what to open; throws instead of hanging on a weak signal. */
export function getSubscriptionProfileInTime(userId: string): Promise<SubscriptionProfile | null> {
  return withTimeLimit(getSubscriptionProfile(userId), PROFILE_WAIT_MS);
}

/**
 * For when the server can't be reached: has this person paid, as far as the phone knows?
 * RevenueCat keeps the subscription and its end date on the device, so this still lapses.
 */
export async function isKnownPaidOffline(userId: string): Promise<boolean> {
  if (await wasRecentlyPaid(userId)) return true;
  if (!isRevenueCatSupported()) return false;
  const info = await withTimeLimit(getRevenueCatCustomerInfo(), PROFILE_WAIT_MS).catch(() => null);
  return getActiveRevenueCatEntitlement(info) !== null;
}

/** Throws when the server can't be reached and the phone doesn't know of a subscription. */
export async function evaluateSubscriptionAccess(
  userId: string,
  options?: SubscriptionSyncOptions,
): Promise<SubscriptionAccessResult> {
  const syncOptions = resolveSyncOptions(options);
  let profile: SubscriptionProfile | null;
  try {
    profile = await getSubscriptionProfileInTime(userId);
  } catch (error) {
    if (!(await isKnownPaidOffline(userId))) throw error;
    return { profile: null, hasPaidAccess: true, paidViaRevenueCat: false, offline: true };
  }
  const paidViaSupabase = hasPaidAccess(profile);

  let paidViaRevenueCat = false;
  let resolvedProfile = profile;

  if (isRevenueCatSupported()) {
    let customerInfo = await logInRevenueCatUser(userId);
    if (!customerInfo) {
      customerInfo = await getRevenueCatCustomerInfo();
    }

    const pending = await getPendingPurchase();
    const purchaseContext = pending
      ? enrichPurchaseContext(pending.purchase, pending.customerInfo)
      : undefined;

    const synced = await syncProfileWithRevenueCat(
      userId,
      customerInfo,
      purchaseContext,
      syncOptions,
    );

    if (synced) {
      resolvedProfile = await getSubscriptionProfile(userId);
      // Credit RevenueCat only when it (not a pre-existing Supabase row) is
      // what grants access on this pass.
      paidViaRevenueCat =
        !paidViaSupabase &&
        getActiveRevenueCatEntitlement(customerInfo) !== null &&
        hasPaidAccess(resolvedProfile);
    }
  }

  const hasAccess =
    paidViaSupabase || paidViaRevenueCat || hasPaidAccess(resolvedProfile);

  return {
    profile: resolvedProfile,
    hasPaidAccess: hasAccess,
    paidViaRevenueCat,
  };
}

/** Foreground / scheduled revalidation — may demote when the billing period ended. */
export async function revalidateSubscriptionAccess(
  userId: string,
): Promise<SubscriptionAccessResult> {
  return evaluateSubscriptionAccess(userId, { allowDemotion: true });
}

export async function refreshRevenueCatAccess(
  userId: string,
  purchase?: PurchaseContext,
  options?: SubscriptionSyncOptions,
): Promise<boolean> {
  if (!isRevenueCatSupported()) return false;

  const syncOptions = resolveSyncOptions(options);
  const loginInfo = await logInRevenueCatUser(userId);
  if (
    loginInfo &&
    (await syncProfileWithRevenueCat(userId, loginInfo, purchase, syncOptions))
  ) {
    return true;
  }

  const cachedInfo = await getRevenueCatCustomerInfo();
  return syncProfileWithRevenueCat(userId, cachedInfo, purchase, syncOptions);
}

/**
 * Merge any anonymous RevenueCat purchases into the Supabase user, then sync
 * entitlements to user_profiles. Tries every available source in order.
 */
export async function linkRevenueCatSubscriptionForUser(
  userId: string,
  options?: SubscriptionSyncOptions,
): Promise<boolean> {
  if (!isRevenueCatSupported()) return false;

  const syncOptions = resolveSyncOptions(options);
  const pending = await getPendingPurchase();
  const purchaseContext = pending
    ? enrichPurchaseContext(pending.purchase, pending.customerInfo)
    : undefined;

  if (await applyPendingPurchaseForUser(userId)) {
    return true;
  }

  if (await refreshRevenueCatAccess(userId, purchaseContext, syncOptions)) {
    if (purchaseContext) {
      await clearPendingPurchase();
    }
    return true;
  }

  const restoredInfo = await restoreRevenueCatPurchases();
  const synced = await syncProfileWithRevenueCat(
    userId,
    restoredInfo,
    purchaseContext,
    syncOptions,
  );
  if (synced && purchaseContext) {
    await clearPendingPurchase();
  }
  return synced;
}

export async function restoreRevenueCatAccess(userId: string): Promise<boolean> {
  return linkRevenueCatSubscriptionForUser(userId, { allowDemotion: false });
}

// Only trust the locally-cached CustomerInfo blob as proof of entitlement
// when it's very fresh — long enough to bridge "just purchased, completing
// signup" but short enough that it can't be replayed as a standing bypass on
// a device where this AsyncStorage value has been tampered with. Beyond this
// window we still use it for purchase-context enrichment, but access is only
// granted by a live RevenueCat verification.
const PENDING_PURCHASE_TRUST_WINDOW_MS = 10 * 60 * 1000;

/**
 * After sign-in, apply a purchase that happened while the user was anonymous
 * (trial-timeline funnel) and sync Supabase from RevenueCat.
 */
export async function applyPendingPurchaseForUser(
  userId: string,
): Promise<boolean> {
  const pending = await getPendingPurchase();
  if (!pending) return false;

  if (isRevenueCatSupported()) {
    await logInRevenueCatUser(userId);
  }

  // After logIn, merge receipts then prefer the freshest CustomerInfo that
  // still exposes an active entitlement.
  let customerInfo = isRevenueCatSupported()
    ? (await restoreRevenueCatPurchases()) ?? (await getRevenueCatCustomerInfo())
    : null;
  if (!getActiveRevenueCatEntitlement(customerInfo)) {
    const savedAtMs = Date.parse(pending.savedAt);
    const isFresh =
      Number.isFinite(savedAtMs) &&
      Date.now() - savedAtMs <= PENDING_PURCHASE_TRUST_WINDOW_MS;
    // Beyond the trust window, don't fall back to the cached blob as proof of
    // entitlement — leave customerInfo as the (unentitled) live result and
    // let the refreshRevenueCatAccess live re-verification below decide.
    if (isFresh) {
      customerInfo = pending.customerInfo;
    }
  }

  const purchaseContext = enrichPurchaseContext(
    pending.purchase,
    pending.customerInfo,
  );

  let unlocked = await applyRevenueCatCustomerInfo(
    userId,
    customerInfo,
    purchaseContext,
  );

  if (!unlocked && isRevenueCatSupported()) {
    unlocked = await refreshRevenueCatAccess(userId, purchaseContext, {
      allowDemotion: false,
    });
  }

  if (unlocked) {
    await clearPendingPurchase();
  }

  return unlocked;
}

export async function applyRevenueCatCustomerInfo(
  userId: string,
  info: CustomerInfo | null,
  purchase?: PurchaseContext,
  options?: SubscriptionSyncOptions,
): Promise<boolean> {
  return syncProfileWithRevenueCat(userId, info, purchase, options);
}

type EntitlementSnapshot = {
  store: string | null;
  product_id: string | null;
  will_renew: boolean | null;
  current_period_ends_at: string | null;
  original_purchase_date: string | null;
  cancelled_at: string | null;
  revenuecat_app_user_id: string | null;
};

const ALLOWED_STORES = new Set([
  "APP_STORE",
  "MAC_APP_STORE",
  "PLAY_STORE",
  "STRIPE",
  "PROMOTIONAL",
  "AMAZON",
  "RC_BILLING",
  "EXTERNAL",
  "UNKNOWN_STORE",
  "TEST_STORE",
  "PADDLE",
  "GALAXY",
]);

function normalizeStoreForDb(store: string | null | undefined): string | null {
  if (!store) return null;
  if (ALLOWED_STORES.has(store)) return store;
  console.warn(`[RC-SYNC] Unknown store "${store}", writing UNKNOWN_STORE`);
  return "UNKNOWN_STORE";
}

function isTrialPeriodType(value: unknown): boolean {
  const period = String(value ?? "").toUpperCase();
  return period === "TRIAL" || period === "INTRO";
}

function isWithinTrialWindow(endsAt: string | null | undefined): boolean {
  if (!endsAt) return false;
  const endsAtMs = new Date(endsAt).getTime();
  return Number.isFinite(endsAtMs) && Date.now() < endsAtMs;
}

const ANNUAL_INTRO_TRIAL_MS = 3 * 24 * 60 * 60 * 1000;

function isWithinAnnualIntroWindow(
  originalPurchaseDate: string | null | undefined,
): boolean {
  if (!originalPurchaseDate) return false;
  const startMs = new Date(originalPurchaseDate).getTime();
  if (!Number.isFinite(startMs)) return false;
  return Date.now() < startMs + ANNUAL_INTRO_TRIAL_MS;
}

function isActiveTrialingProfile(profile: SubscriptionProfile | null): boolean {
  if (!profile) return false;
  const status = (profile.subscription_status ?? "").toLowerCase();
  if (status !== "trialing" && profile.is_trial_active !== true) return false;
  return isTrialNotExpired(profile.trial_ends_at);
}

function enrichPurchaseContext(
  purchase: PendingPurchaseContext | undefined,
  customerInfo: CustomerInfo | null,
): PendingPurchaseContext | undefined {
  const entitlement = getActiveRevenueCatEntitlement(customerInfo);
  if (!purchase && !entitlement) return undefined;

  return {
    ...purchase,
    productId: purchase?.productId ?? entitlement?.productIdentifier ?? null,
    periodType: purchase?.periodType ?? entitlement?.periodType ?? null,
    expirationDate: purchase?.expirationDate ?? entitlement?.expirationDate ?? null,
    originalPurchaseDate:
      purchase?.originalPurchaseDate ?? entitlement?.originalPurchaseDate ?? null,
  };
}

function resolveEntitlementTrialStatus(
  info: CustomerInfo | null,
  entitlement: NonNullable<ReturnType<typeof getActiveRevenueCatEntitlement>>,
  purchase?: PurchaseContext,
): boolean {
  if (isTrialPeriodType(entitlement.periodType)) return true;

  const productId = entitlement.productIdentifier;
  if (productId) {
    const subscription = info?.subscriptionsByProductIdentifier?.[productId];
    if (subscription && isTrialPeriodType(subscription.periodType)) {
      return true;
    }
  }

  if (purchase?.periodType && isTrialPeriodType(purchase.periodType)) {
    return isWithinTrialWindow(
      purchase.expirationDate ?? entitlement.expirationDate,
    );
  }

  if (
    purchase?.introIsFreeTrial &&
    isWithinTrialWindow(purchase.expirationDate ?? entitlement.expirationDate)
  ) {
    return true;
  }

  if (
    purchase?.hasIntroOffer &&
    purchase?.introIsFreeTrial &&
    purchase?.packageType?.toUpperCase() === "ANNUAL" &&
    isWithinTrialWindow(purchase.expirationDate ?? entitlement.expirationDate)
  ) {
    return true;
  }

  if (
    purchase?.hasIntroOffer &&
    purchase?.packageType?.toUpperCase() === "ANNUAL" &&
    isWithinAnnualIntroWindow(
      purchase.originalPurchaseDate ?? entitlement.originalPurchaseDate,
    ) &&
    isWithinTrialWindow(purchase.expirationDate ?? entitlement.expirationDate)
  ) {
    return true;
  }

  return false;
}

function buildTrialSnapshot(
  snapshot: EntitlementSnapshot,
  purchase?: PurchaseContext,
): EntitlementSnapshot {
  if (!purchase?.expirationDate || !isWithinTrialWindow(purchase.expirationDate)) {
    return snapshot;
  }

  const purchaseEndMs = new Date(purchase.expirationDate).getTime();
  const currentEndMs = snapshot.current_period_ends_at
    ? new Date(snapshot.current_period_ends_at).getTime()
    : Number.POSITIVE_INFINITY;

  if (!Number.isFinite(purchaseEndMs) || purchaseEndMs >= currentEndMs) {
    return snapshot;
  }

  return {
    ...snapshot,
    current_period_ends_at: purchase.expirationDate,
    original_purchase_date:
      purchase.originalPurchaseDate ?? snapshot.original_purchase_date,
  };
}

function snapshotEntitlement(
  userId: string,
  info: CustomerInfo | null,
  entitlement: NonNullable<ReturnType<typeof getActiveRevenueCatEntitlement>>,
): EntitlementSnapshot {
  const rawStore = (entitlement as { store?: string }).store
    ? String((entitlement as { store?: string }).store)
    : null;

  return {
    store: normalizeStoreForDb(rawStore),
    product_id: (entitlement as { productIdentifier?: string }).productIdentifier ?? null,
    will_renew:
      typeof (entitlement as { willRenew?: boolean }).willRenew === "boolean"
        ? ((entitlement as { willRenew?: boolean }).willRenew as boolean)
        : null,
    current_period_ends_at: entitlement.expirationDate ?? null,
    original_purchase_date: entitlement.originalPurchaseDate ?? null,
    cancelled_at:
      (entitlement as { unsubscribeDetectedAt?: string | null }).unsubscribeDetectedAt ??
      null,
    revenuecat_app_user_id: userId || info?.originalAppUserId || null,
  };
}

/**
 * Write subscription/entitlement fields via the sync-subscription Edge
 * Function, which independently re-verifies the claimed entitlement against
 * RevenueCat's servers before writing with the service role. See
 * supabase/functions/sync-subscription/index.ts and supabase/migrations/
 * 20260922000000_lock_subscription_columns.sql for the full design — this
 * closes a critical hole where any signed-in client could otherwise write
 * subscription_status: 'active' directly via its own anon-key session.
 *
 * Falls back to the legacy direct table write if the Edge Function call
 * fails for any reason (e.g. not deployed yet on this project, transient
 * network error). This fallback is intentionally kept: before the DB
 * migration above is applied, it preserves today's behavior exactly (no
 * regression); after the migration is applied, the DB trigger silently
 * reverts a non-service-role write of these columns, so the fallback
 * becomes a harmless no-op and the Edge Function is the only path that can
 * actually grant access. Remove this fallback once the Edge Function has
 * been verified in production for a while.
 */
async function updateSubscriptionProfile(
  userId: string,
  fields: Record<string, unknown>,
): Promise<void> {
  await ensureUserProfileRow(userId);

  try {
    // supabase-js automatically attaches the current session's access token
    // as the Authorization header (same as the delete-account invoke call).
    const { data, error } = await supabase.functions.invoke("sync-subscription", {
      body: { fields },
      method: "POST",
    });

    if (error) throw error;
    if (!(data as { ok?: boolean } | null)?.ok) {
      throw new Error((data as { error?: string } | null)?.error ?? "sync-subscription call failed");
    }
    return;
  } catch (fnError) {
    console.warn(
      "[RC-SYNC] sync-subscription Edge Function call failed, falling back to direct write:",
      fnError,
    );
  }

  const { data, error } = await supabase
    .from("user_profiles")
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data?.id) {
    throw new Error(
      `Subscription sync failed: no user_profiles row updated for ${userId}`,
    );
  }
}

async function promoteProfileToActive(
  userId: string,
  snapshot: EntitlementSnapshot,
  purchase?: PurchaseContext,
): Promise<void> {
  await updateSubscriptionProfile(userId, {
    has_seen_paywall: true,
    subscription_tier: "premium",
    subscription_status: "active",
    is_trial_active: false,
    trial_ends_at: null,
    ...snapshot,
    ...(purchase?.pricePaid != null ? { price_paid: purchase.pricePaid } : {}),
    ...(purchase?.currency ? { currency: purchase.currency } : {}),
  });
}

async function promoteProfileToTrial(
  userId: string,
  snapshot: EntitlementSnapshot,
  purchase?: PurchaseContext,
): Promise<void> {
  const { data: existing } = await supabase
    .from("user_profiles")
    .select("subscription_status, trial_started_count, trial_started_at")
    .eq("id", userId)
    .maybeSingle();

  const wasAlreadyTrialing = existing?.subscription_status === "trialing";
  const incrementedTrialCount = wasAlreadyTrialing
    ? (existing?.trial_started_count ?? 0)
    : (existing?.trial_started_count ?? 0) + 1;

  const trialStartedAt =
    snapshot.original_purchase_date ??
    existing?.trial_started_at ??
    new Date().toISOString();

  await updateSubscriptionProfile(userId, {
    has_seen_paywall: true,
    subscription_tier: "premium",
    subscription_status: "trialing",
    is_trial_active: true,
    trial_started_at: trialStartedAt,
    trial_ends_at: snapshot.current_period_ends_at,
    trial_started_count: incrementedTrialCount,
    ...snapshot,
    ...(purchase?.pricePaid != null ? { price_paid: purchase.pricePaid } : {}),
    ...(purchase?.currency ? { currency: purchase.currency } : {}),
  });

  if (snapshot.current_period_ends_at) {
    await notificationService.scheduleTrialEndReminders(
      snapshot.current_period_ends_at,
      trialStartedAt,
    );
  }
}

async function demoteProfileToFree(userId: string): Promise<void> {
  await updateSubscriptionProfile(userId, {
    subscription_tier: "free",
    subscription_status: "inactive",
    is_trial_active: false,
    trial_started_at: null,
    trial_ends_at: null,
    current_period_ends_at: null,
    will_renew: false,
  });

  await notificationService.cancelTrialEndReminders();
}

function hadPriorSubscription(profile: SubscriptionProfile | null): boolean {
  if (!profile) return false;

  const status = (profile.subscription_status ?? "").toLowerCase();
  if (status === "active" || status === "trialing") return true;
  if (profile.product_id) return true;
  if (profile.current_period_ends_at || profile.trial_ends_at) return true;

  return false;
}

function subscriptionPeriodHasEnded(profile: SubscriptionProfile | null): boolean {
  if (!profile) return true;

  const periodEnd = profile.current_period_ends_at ?? profile.trial_ends_at;
  if (!periodEnd) {
    // No stored end date — cannot prove expiration from Supabase alone.
    return false;
  }

  const periodMs = new Date(periodEnd).getTime();
  return Number.isFinite(periodMs) && periodMs <= Date.now();
}

async function syncProfileWithRevenueCat(
  userId: string,
  info: CustomerInfo | null,
  purchase?: PurchaseContext,
  options?: SubscriptionSyncOptions,
): Promise<boolean> {
  const { allowDemotion } = resolveSyncOptions(options);
  const activeEntitlement = getActiveRevenueCatEntitlement(info);

  if (!activeEntitlement) {
    const existing = await getSubscriptionProfile(userId);

    if (hasPaidAccess(existing)) {
      console.warn(
        "[RC-SYNC] RevenueCat entitlement missing; keeping Supabase paid access.",
        {
          userId,
          subscriptionStatus: existing?.subscription_status ?? null,
          allowDemotion,
          hadCustomerInfo: Boolean(info),
        },
      );
      return true;
    }

    if (!hadPriorSubscription(existing)) {
      return false;
    }

    const canDemote =
      allowDemotion &&
      info !== null &&
      subscriptionPeriodHasEnded(existing);

    if (!canDemote) {
      if (allowDemotion && !info) {
        console.warn(
          "[RC-SYNC] Skipping demotion — RevenueCat customer info unavailable.",
        );
      }
      return false;
    }

    console.log("[RC-SYNC] Demoting profile — entitlement ended and period lapsed.", {
      userId,
      periodEnd: existing?.current_period_ends_at ?? existing?.trial_ends_at ?? null,
    });
    await demoteProfileToFree(userId);
    return false;
  }

  const snapshot = snapshotEntitlement(userId, info, activeEntitlement);
  const isTrial = resolveEntitlementTrialStatus(info, activeEntitlement, purchase);
  const trialSnapshot = isTrial ? buildTrialSnapshot(snapshot, purchase) : snapshot;

  console.log("[RC-SYNC] subscription state", {
    entitlementPeriodType: activeEntitlement.periodType ?? null,
    subscriptionPeriodType:
      activeEntitlement.productIdentifier &&
      info?.subscriptionsByProductIdentifier?.[activeEntitlement.productIdentifier]
        ?.periodType,
    purchasePeriodType: purchase?.periodType ?? null,
    introIsFreeTrial: purchase?.introIsFreeTrial ?? null,
    isTrial,
    expirationDate: trialSnapshot.current_period_ends_at,
    productId: trialSnapshot.product_id,
  });

  if (isTrial) {
    await promoteProfileToTrial(userId, trialSnapshot, purchase);
    if (purchase) {
      await clearPendingPurchase();
    }
  } else {
    const existing = await getSubscriptionProfile(userId);
    if (isActiveTrialingProfile(existing)) {
      console.log(
        "[RC-SYNC] Preserving active trial profile — RevenueCat periodType not trial yet.",
        {
          userId,
          trialEndsAt: existing?.trial_ends_at ?? null,
          entitlementPeriodType: activeEntitlement.periodType ?? null,
        },
      );
      return true;
    }
    await promoteProfileToActive(userId, snapshot, purchase);
    if (purchase) {
      await clearPendingPurchase();
    }
  }

  return true;
}

export async function markPaywallSeen(userId: string): Promise<void> {
  await ensureUserProfileRow(userId);

  const { data: existing } = await supabase
    .from("user_profiles")
    .select("paywall_view_count")
    .eq("id", userId)
    .maybeSingle();

  const nextCount = (existing?.paywall_view_count ?? 0) + 1;
  const nowIso = new Date().toISOString();

  const { error } = await supabase
    .from("user_profiles")
    .update({
      has_seen_paywall: true,
      paywall_view_count: nextCount,
      last_paywall_seen_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", userId);

  if (error) {
    throw error;
  }
}

export type PaywallFunnelStep =
  | "try_free"
  | "reminder_promise"
  | "trial_timeline"
  | "purchase_completed";

/** Track progress through the 3-step paywall funnel in user_profiles. */
export async function recordPaywallFunnelStep(
  userId: string,
  step: PaywallFunnelStep,
): Promise<void> {
  await ensureUserProfileRow(userId);

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    has_seen_paywall: true,
    last_paywall_seen_at: nowIso,
    updated_at: nowIso,
  };

  if (step === "try_free") {
    patch.onboarding_started_at = nowIso;
  }

  if (step === "trial_timeline" || step === "purchase_completed") {
    patch.onboarding_completed_at = nowIso;
  }

  const { error } = await supabase
    .from("user_profiles")
    .update(patch)
    .eq("id", userId);

  if (error) {
    console.warn("recordPaywallFunnelStep failed:", error.message);
  }
}

export async function touchLastActive(userId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("user_profiles")
    .update({ last_active_at: nowIso })
    .eq("id", userId);

  if (error) {
    console.warn("touchLastActive failed:", error.message);
  }
}

function isTrialNotExpired(trialEndsAt: string | null): boolean {
  if (!trialEndsAt) return false;
  const endsAtMs = new Date(trialEndsAt).getTime();
  if (!Number.isFinite(endsAtMs)) return false;
  return Date.now() < endsAtMs;
}

let entitlementSyncCleanup: (() => void) | null = null;

/**
 * Register a RevenueCat CustomerInfo listener that keeps Supabase in sync in
 * real time — renewals, expirations, deferred/Ask-to-Buy purchases, and
 * billing-issue recovery. Non-destructive: a missing entitlement never demotes
 * a paid Supabase profile here. Safe to call multiple times (idempotent).
 */
export function initRevenueCatEntitlementSync(): () => void {
  if (!isRevenueCatSupported()) return () => {};
  if (entitlementSyncCleanup) return entitlementSyncCleanup;

  const unsubscribe = addRevenueCatCustomerInfoListener((info) => {
    // Lets every PostHog chart be split by free / trial / paid.
    const entitlement = getActiveRevenueCatEntitlement(info);
    setPersonProperties({
      plan_status: !entitlement
        ? "free"
        : isTrialPeriodType(entitlement.periodType)
          ? "trial"
          : "paid",
      plan_product: entitlement?.productIdentifier ?? null,
      plan_will_renew: entitlement?.willRenew ?? null,
    });
    void (async () => {
      try {
        // Use the locally cached session (no network round-trip) to identify
        // who this update belongs to.
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const userId = session?.user?.id;
        if (!userId) return;

        const pending = await getPendingPurchase();
        const purchaseContext = pending
          ? enrichPurchaseContext(pending.purchase, info)
          : undefined;

        await syncProfileWithRevenueCat(userId, info, purchaseContext, {
          allowDemotion: false,
        });
      } catch (error) {
        console.warn("[RC-SYNC] CustomerInfo listener sync failed:", error);
      }
    })();
  });

  entitlementSyncCleanup = () => {
    unsubscribe();
    entitlementSyncCleanup = null;
  };

  return entitlementSyncCleanup;
}

export type RestorePurchasesResult = "restored" | "missing" | "no-user";

export async function restorePurchasesForCurrentUser(): Promise<RestorePurchasesResult> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  // A signed-out user comes back as an AuthSessionMissingError, not a null user.
  if (error && error.name !== "AuthSessionMissingError") {
    throw error;
  }

  if (!user) {
    return "no-user";
  }

  const restored = await restoreRevenueCatAccess(user.id);
  return restored ? "restored" : "missing";
}
