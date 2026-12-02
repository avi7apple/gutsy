import { Platform } from "react-native";
import type {
  CustomerInfo,
  LogInResult,
  PurchasesError,
  PurchasesOfferings,
  PurchasesPackage,
} from "react-native-purchases";
import {
  INTRO_ELIGIBILITY_STATUS,
  LOG_LEVEL,
  PURCHASES_ERROR_CODE,
} from "react-native-purchases";

type PurchasesType = typeof import("react-native-purchases").default;

// We only load the native RevenueCat module on iOS/Android builds.
let purchasesModule: PurchasesType | null = null;

if (Platform.OS !== "web") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const required = require("react-native-purchases");
    purchasesModule = required?.default ?? required;
  } catch (error) {
    console.warn("RevenueCat SDK unavailable:", error);
    purchasesModule = null;
  }
}

const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
const ENTITLEMENT_ID = process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID;

if (!ENTITLEMENT_ID) {
  console.warn(
    "[RC] EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID is not set. Entitlement checks will fall back to any active entitlement — set this before shipping to production.",
  );
}

type ConfigureOptions = {
  userId?: string | null;
};

const runtimeState = {
  configuredKey: null as string | null,
  currentUserId: null as string | null,
  logLevelSet: false,
};

function getPlatformApiKey(): string | undefined {
  return Platform.select({ ios: IOS_KEY, android: ANDROID_KEY }) ?? undefined;
}

export function isRevenueCatSupported(): boolean {
  return Boolean(purchasesModule && getPlatformApiKey());
}

function applyLogLevelOnce(): void {
  if (!purchasesModule || runtimeState.logLevelSet) return;
  try {
    purchasesModule.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN);
  } catch {
    // Older SDKs may not support setLogLevel; non-fatal.
  }
  runtimeState.logLevelSet = true;
}

/** Configure RC if needed without logging out the current identified user. */
export async function ensureRevenueCatConfigured(): Promise<boolean> {
  if (!purchasesModule) return false;
  const apiKey = getPlatformApiKey();
  if (!apiKey) return false;

  const needsFreshConfigure = runtimeState.configuredKey !== apiKey;

  if (needsFreshConfigure) {
    applyLogLevelOnce();
    purchasesModule.configure({
      apiKey,
      appUserID: runtimeState.currentUserId ?? undefined,
    });
    runtimeState.configuredKey = apiKey;
  }

  return true;
}

export async function configureRevenueCat(
  options: ConfigureOptions = {},
): Promise<boolean> {
  if (!purchasesModule) return false;
  const apiKey = getPlatformApiKey();
  if (!apiKey) return false;

  const { userId } = options;
  const needsFreshConfigure = runtimeState.configuredKey !== apiKey;

  if (needsFreshConfigure) {
    applyLogLevelOnce();
    purchasesModule.configure({
      apiKey,
      appUserID: userId ?? runtimeState.currentUserId ?? undefined,
    });
    runtimeState.configuredKey = apiKey;
    runtimeState.currentUserId = userId ?? runtimeState.currentUserId ?? null;
  }

  // Identity switching (logIn) is logInRevenueCatUser's job, not this
  // function's — it's the only caller that ever passes a userId here, and it
  // handles logIn itself right after calling this. Doing it here too was a
  // redundant extra logIn() round-trip to RC's servers on every call.
  return true;
}

export async function logInRevenueCatUser(userId: string): Promise<CustomerInfo | null> {
  if (!userId) return null;
  const ready = await configureRevenueCat({ userId });
  if (!ready || !purchasesModule) return null;

  // A fresh configure() above may have already identified this exact user
  // (passing appUserID at configure time is equivalent to being logged in) —
  // skip the redundant logIn() call and just fetch their info.
  if (runtimeState.currentUserId === userId) {
    return getRevenueCatCustomerInfo();
  }

  try {
    const result: LogInResult = await purchasesModule.logIn(userId);
    runtimeState.currentUserId = userId;
    return result.customerInfo;
  } catch (error) {
    console.warn("[RC] logIn failed:", error);
    return null;
  }
}

export async function logOutRevenueCatUser(): Promise<void> {
  if (!purchasesModule) return;
  if (!runtimeState.currentUserId) return;

  // runtimeState.currentUserId is just our own in-memory guess and can drift
  // out of sync with the SDK's real identity (e.g. a JS/Fast Refresh reload
  // resets this module's state without touching the native SDK's actual
  // session) — ask the SDK directly rather than trusting the stale flag, to
  // avoid RC's "LogOut called but current user is anonymous" warning.
  try {
    const alreadyAnonymous = await purchasesModule.isAnonymous();
    if (alreadyAnonymous) {
      runtimeState.currentUserId = null;
      return;
    }
  } catch (error) {
    console.warn("[RC] isAnonymous check failed:", error);
  }

  try {
    await purchasesModule.logOut();
  } catch (error) {
    // logOut throws if already anonymous — safe to ignore.
    console.warn("[RC] logOut failed:", error);
  } finally {
    runtimeState.currentUserId = null;
  }
}

export async function getRevenueCatCustomerInfo(): Promise<CustomerInfo | null> {
  if (!purchasesModule) return null;
  const ready = await ensureRevenueCatConfigured();
  if (!ready) return null;
  try {
    return await purchasesModule.getCustomerInfo();
  } catch (error) {
    console.warn("[RC] getCustomerInfo failed:", error);
    return null;
  }
}

export async function restoreRevenueCatPurchases(): Promise<CustomerInfo | null> {
  if (!purchasesModule) return null;
  const ready = await ensureRevenueCatConfigured();
  if (!ready) return null;
  try {
    return await purchasesModule.restorePurchases();
  } catch (error) {
    console.warn("[RC] restorePurchases failed:", error);
    return null;
  }
}

export async function getRevenueCatOfferings(): Promise<PurchasesOfferings | null> {
  if (!purchasesModule) return null;
  const ready = await ensureRevenueCatConfigured();
  if (!ready) return null;
  try {
    return await purchasesModule.getOfferings();
  } catch (error) {
    console.warn("[RC] getOfferings failed:", error);
    return null;
  }
}

/**
 * Product id → whether this Apple ID can still redeem the product's intro offer.
 * "Unknown" counts as eligible: it means the check couldn't finish, not that the
 * offer was used, and Apple's purchase sheet always shows the true terms.
 */
export async function getRevenueCatIntroEligibility(
  productIds: string[],
): Promise<Record<string, boolean>> {
  const allEligible = Object.fromEntries(productIds.map((id) => [id, true]));
  if (!purchasesModule || productIds.length === 0) return allEligible;
  const ready = await ensureRevenueCatConfigured();
  if (!ready) return allEligible;
  try {
    const result =
      await purchasesModule.checkTrialOrIntroductoryPriceEligibility(productIds);
    return Object.fromEntries(
      productIds.map((id) => {
        const status = result[id]?.status;
        return [
          id,
          status !== INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE &&
            status !==
              INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS,
        ];
      }),
    );
  } catch (error) {
    console.warn("[RC] intro eligibility check failed:", error);
    return allEligible;
  }
}

export async function purchaseRevenueCatPackage(
  selectedPackage: PurchasesPackage,
): Promise<CustomerInfo | null> {
  if (!purchasesModule) return null;
  const ready = await ensureRevenueCatConfigured();
  if (!ready) return null;
  // Purchase errors (including user-cancelled) must surface to the caller.
  try {
    const result = await purchasesModule.purchasePackage(selectedPackage);
    return result.customerInfo ?? null;
  } catch (error) {
    if (!isRevenueCatInvalidReceipt(error)) throw error;
    // Apple completed the purchase but RevenueCat couldn't find it in the receipt
    // it was sent (a known StoreKit lag, common in sandbox). Re-send what the
    // device has a couple of times before giving up, so a paid user isn't stuck.
    const recovered = await syncPurchasesUntilEntitled();
    if (recovered) return recovered;
    throw new Error(
      "Apple took your payment, but we couldn't confirm it yet. Tap Restore purchases in a minute, or contact support if it still doesn't unlock.",
    );
  }
}

export function isRevenueCatInvalidReceipt(error: unknown): boolean {
  const code = (error as PurchasesError | undefined)?.code;
  return code === PURCHASES_ERROR_CODE.INVALID_RECEIPT_ERROR;
}

/** Re-post the device's purchases until the entitlement shows up (or give up). */
async function syncPurchasesUntilEntitled(attempts = 3): Promise<CustomerInfo | null> {
  if (!purchasesModule) return null;
  for (let i = 0; i < attempts; i++) {
    await new Promise((resolve) => setTimeout(resolve, 1500 * (i + 1)));
    try {
      const { customerInfo } = await purchasesModule.syncPurchasesForResult();
      if (hasActiveRevenueCatEntitlement(customerInfo)) return customerInfo;
    } catch (error) {
      console.warn("[RC] syncPurchases after invalid receipt failed:", error);
    }
  }
  return null;
}

/**
 * Subscribe to RevenueCat CustomerInfo updates (renewals, expirations,
 * deferred/Ask-to-Buy purchases, billing-issue recovery, family sharing).
 * Returns an unsubscribe function.
 */
export function addRevenueCatCustomerInfoListener(
  listener: (info: CustomerInfo) => void,
): () => void {
  if (!purchasesModule) return () => {};
  try {
    purchasesModule.addCustomerInfoUpdateListener(listener);
  } catch (error) {
    console.warn("[RC] addCustomerInfoUpdateListener failed:", error);
    return () => {};
  }
  return () => {
    try {
      purchasesModule?.removeCustomerInfoUpdateListener(listener);
    } catch {
      // ignore
    }
  };
}

export function isRevenueCatPurchaseCancelled(error: unknown): boolean {
  if (!error) return false;
  const rcError = error as PurchasesError;
  if (typeof rcError?.userCancelled === "boolean") {
    return rcError.userCancelled;
  }
  if (typeof rcError?.code === "string" || typeof rcError?.code === "number") {
    return rcError.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR;
  }
  return false;
}

export type RevenueCatPackage = PurchasesPackage;
export type RevenueCatOfferings = PurchasesOfferings;

export function hasActiveRevenueCatEntitlement(
  info: CustomerInfo | null | undefined,
): boolean {
  return getActiveRevenueCatEntitlement(info) !== null;
}

export function getRevenueCatEntitlementId(): string | undefined {
  return ENTITLEMENT_ID;
}

type ActiveEntitlement = NonNullable<
  CustomerInfo["entitlements"]["active"]
>[string];

let warnedEntitlementFallback = false;

/**
 * Resolve the active entitlement.
 *
 * Prefers the configured `ENTITLEMENT_ID`. If that exact entitlement isn't
 * present but the customer DOES have some other active entitlement, fall back
 * to it. This prevents a single dashboard/env typo from locking out the entire
 * paying user base — the safe failure mode is to grant access, not revoke it.
 */
export function getActiveRevenueCatEntitlement(
  info: CustomerInfo | null | undefined,
): ActiveEntitlement | null {
  if (!info) return null;
  const active = info.entitlements?.active ?? {};

  if (ENTITLEMENT_ID && active[ENTITLEMENT_ID]) {
    return active[ENTITLEMENT_ID];
  }

  const activeKeys = Object.keys(active);
  if (activeKeys.length === 0) return null;

  // Only fall back when there's exactly one active entitlement — that's almost
  // certainly a dashboard/env ID typo, not a real ambiguity. If the customer has
  // multiple active entitlements we can't safely guess which one is the paid
  // product tier, so we fail closed rather than risk granting access off an
  // unrelated/promotional entitlement.
  if (activeKeys.length !== 1) return null;

  if (ENTITLEMENT_ID && !warnedEntitlementFallback) {
    warnedEntitlementFallback = true;
    console.warn(
      `[RC] Configured entitlement "${ENTITLEMENT_ID}" is not active, but "${activeKeys[0]}" is. ` +
        "Falling back to it. Verify EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID matches the RevenueCat dashboard.",
    );
  }

  return active[activeKeys[0]] ?? null;
}
