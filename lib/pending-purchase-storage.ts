import {
  getActiveRevenueCatEntitlement,
  getRevenueCatEntitlementId,
} from "@/lib/revenuecat";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { CustomerInfo, PurchasesPackage } from "react-native-purchases";

const PENDING_PURCHASE_KEY = "gutsy:pending_revenuecat_purchase";

/**
 * A pending purchase should sync within seconds of a normal purchase flow.
 * If it's still sitting here after this long, the app was almost certainly
 * killed mid-flow and this record is stale — re-applying it (e.g. after a
 * legitimate later cancellation) would incorrectly re-grant access.
 */
const PENDING_PURCHASE_TTL_MS = 48 * 60 * 60 * 1000;

export type PendingPurchaseContext = {
  pricePaid?: number | null;
  currency?: string | null;
  productId?: string | null;
  packageType?: string | null;
  periodType?: string | null;
  expirationDate?: string | null;
  originalPurchaseDate?: string | null;
  hasIntroOffer?: boolean;
  introIsFreeTrial?: boolean;
};

export type PendingPurchaseRecord = {
  savedAt: string;
  customerInfo: CustomerInfo;
  purchase?: PendingPurchaseContext;
};

/** Capture entitlement + product signals at purchase time for trial detection. */
export function buildPurchaseContext(
  selectedPackage: PurchasesPackage,
  purchaseInfo: CustomerInfo,
): PendingPurchaseContext {
  const entitlement =
    getActiveRevenueCatEntitlement(purchaseInfo) ??
    (() => {
      const entitlementId = getRevenueCatEntitlementId();
      if (!entitlementId) return null;
      return purchaseInfo.entitlements?.active?.[entitlementId] ?? null;
    })();
  const intro = selectedPackage.product.introPrice;

  return {
    pricePaid: selectedPackage.product.price ?? null,
    currency: selectedPackage.product.currencyCode ?? null,
    productId: selectedPackage.product.identifier,
    packageType: String(selectedPackage.packageType ?? ""),
    periodType: entitlement?.periodType ?? null,
    expirationDate: entitlement?.expirationDate ?? null,
    originalPurchaseDate: entitlement?.originalPurchaseDate ?? null,
    hasIntroOffer: Boolean(intro),
    introIsFreeTrial: intro != null && intro.price <= 0.01,
  };
}

export async function savePendingPurchase(
  customerInfo: CustomerInfo,
  purchase?: PendingPurchaseContext,
): Promise<void> {
  const record: PendingPurchaseRecord = {
    savedAt: new Date().toISOString(),
    customerInfo,
    purchase,
  };
  await AsyncStorage.setItem(PENDING_PURCHASE_KEY, JSON.stringify(record));
}

export async function getPendingPurchase(): Promise<PendingPurchaseRecord | null> {
  const raw = await AsyncStorage.getItem(PENDING_PURCHASE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as PendingPurchaseRecord;
    if (!parsed?.customerInfo) return null;

    const savedAtMs = Date.parse(parsed.savedAt);
    if (Number.isFinite(savedAtMs) && Date.now() - savedAtMs > PENDING_PURCHASE_TTL_MS) {
      await clearPendingPurchase();
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function clearPendingPurchase(): Promise<void> {
  await AsyncStorage.removeItem(PENDING_PURCHASE_KEY);
}
