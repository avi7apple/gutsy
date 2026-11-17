import { finalizePostAuth, syncOnboardingToAccount } from "@/lib/auth";
import { identify, track } from "@/lib/analytics";
import { markFunnelPurchased } from "@/lib/hooks/use-funnel-analytics";
import { saveLocalPaywallFunnelStep } from "@/lib/paywall-funnel-storage";
import {
  buildPurchaseContext,
  savePendingPurchase,
} from "@/lib/pending-purchase-storage";
import {
  getRevenueCatEntitlementId,
  isRevenueCatPurchaseCancelled,
  isRevenueCatSupported,
  logInRevenueCatUser,
  purchaseRevenueCatPackage,
  type RevenueCatPackage,
} from "@/lib/revenuecat";
import {
  linkRevenueCatSubscriptionForUser,
  recordPaywallFunnelStep,
} from "@/lib/subscription-access";
import { supabase } from "@/lib/supabase";
import type { useRouter } from "expo-router";

type Router = ReturnType<typeof useRouter>;

export type FunnelPurchaseResult = "purchased" | "cancelled";

/**
 * Buys a plan from the onboarding funnel and moves the user on: to account
 * creation if they have no account yet, otherwise into the app. Used by the
 * paywall and by the one-time exit offer so both behave the same after purchase.
 * Throws on a real failure; a user cancel resolves as "cancelled".
 */
export async function purchaseFromFunnel(options: {
  pkg: RevenueCatPackage;
  plan: string;
  trialDays: number | null;
  paywall: "trial_timeline" | "exit_offer";
  router: Router;
}): Promise<FunnelPurchaseResult> {
  const { pkg, plan, trialDays, paywall, router } = options;
  track("purchase_started", {
    plan,
    paywall,
    package_id: pkg.identifier,
    price: pkg.product.price,
    currency: pkg.product.currencyCode,
    trial_days: trialDays,
  });
  try {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    // Link RC to Supabase before purchase so the transaction isn't stranded
    // on an anonymous App User ID.
    if (authUser && isRevenueCatSupported()) {
      await logInRevenueCatUser(authUser.id);
      identify(authUser.id);
    }

    const purchaseInfo = await purchaseRevenueCatPackage(pkg);
    if (!purchaseInfo) {
      throw new Error("We couldn't complete the purchase. Please try again.");
    }

    markFunnelPurchased();
    track("purchase_completed", {
      plan,
      paywall,
      package_id: pkg.identifier,
      price: pkg.product.price,
      currency: pkg.product.currencyCode,
    });

    await savePendingPurchase(purchaseInfo, buildPurchaseContext(pkg, purchaseInfo));

    const entitlementId = getRevenueCatEntitlementId() ?? "pro";
    const diagEnt = purchaseInfo?.entitlements?.active?.[entitlementId];
    console.log("[RC-DIAG] post-purchase entitlement", {
      entitlementId,
      paywall,
      packageId: pkg.identifier,
      productId: pkg.product.identifier,
      productPrice: pkg.product.price,
      productCurrency: pkg.product.currencyCode,
      hasIntroPrice: Boolean(pkg.product.introPrice),
      introPrice: pkg.product.introPrice,
      entActive: Boolean(diagEnt),
      entIdentifier: diagEnt?.identifier ?? null,
      periodType: diagEnt?.periodType ?? null,
      willRenew: diagEnt?.willRenew ?? null,
      originalPurchaseDate: diagEnt?.originalPurchaseDate ?? null,
      latestPurchaseDate: diagEnt?.latestPurchaseDate ?? null,
      expirationDate: diagEnt?.expirationDate ?? null,
      store: diagEnt?.store ?? null,
      productIdOnEnt: diagEnt?.productIdentifier ?? null,
      originalAppUserId: purchaseInfo?.originalAppUserId ?? null,
    });

    if (!authUser) {
      await saveLocalPaywallFunnelStep("create_account");
      // The exit offer is a full-screen modal. Pushing onto it makes iOS show
      // create-account as a drag-down page sheet, and the whole app after
      // sign-up then lives inside that sheet (drag it down and you're back on
      // the offer). Replacing the modal puts create-account in the main stack.
      if (paywall === "exit_offer") router.replace("/create-account");
      else router.push("/create-account");
      return "purchased";
    }

    await syncOnboardingToAccount();

    const unlocked = await linkRevenueCatSubscriptionForUser(authUser.id, {
      allowDemotion: false,
    });
    if (unlocked) {
      await recordPaywallFunnelStep(authUser.id, "purchase_completed");
      router.replace("/(tabs)" as any);
      return "purchased";
    }

    await finalizePostAuth(router);
    return "purchased";
  } catch (err) {
    if (isRevenueCatPurchaseCancelled(err)) {
      track("purchase_cancelled", { plan, paywall });
      return "cancelled";
    }
    track("purchase_failed", {
      plan,
      paywall,
      reason: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
