import { hasSeenExitOffer } from "@/lib/exit-offer-storage";
import {
  getRevenueCatCustomerInfo,
  getRevenueCatIntroEligibility,
  getRevenueCatOfferings,
  isRevenueCatSupported,
  type RevenueCatPackage,
} from "@/lib/revenuecat";
import { EXIT_OFFER_OFFERING_ID, findPackage, type IntroEligibility } from "@/lib/subscription-offer";
import { useEffect, useState } from "react";

type LoadedExitOffer = {
  offer: RevenueCatPackage | null;
  eligibility: IntroEligibility;
  purchasedBefore: boolean;
  alreadySeen: boolean;
};

const EMPTY: LoadedExitOffer = {
  offer: null,
  eligibility: {},
  purchasedBefore: false,
  alreadySeen: true,
};

let pending: Promise<LoadedExitOffer> | null = null;

async function fetchExitOffer(): Promise<LoadedExitOffer> {
  const alreadySeen = await hasSeenExitOffer();
  if (!isRevenueCatSupported()) return { ...EMPTY, alreadySeen };
  const [offerings, info] = await Promise.all([
    getRevenueCatOfferings(),
    getRevenueCatCustomerInfo(),
  ]);
  const packages = offerings?.all?.[EXIT_OFFER_OFFERING_ID]?.availablePackages ?? [];
  const offer = findPackage(packages, "ANNUAL") ?? packages[0] ?? null;
  const eligibility = offer
    ? await getRevenueCatIntroEligibility([offer.product.identifier])
    : {};
  const purchasedBefore =
    (info?.allPurchasedProductIdentifiers?.length ?? 0) > 0 ||
    Object.keys(info?.entitlements?.all ?? {}).length > 0;
  return { offer, eligibility, purchasedBefore, alreadySeen };
}

function loadExitOffer(): Promise<LoadedExitOffer> {
  pending ??= fetchExitOffer()
    .then((loaded) => {
      // A missing offer may be a failed load; let the next caller retry.
      if (!loaded.offer) pending = null;
      return loaded;
    })
    .catch((err) => {
      console.warn("Failed to load exit offer:", err);
      pending = null;
      return EMPTY;
    });
  return pending;
}

/** Forget the cached "seen" answer once the offer has been shown. */
export function noteExitOfferSeen(): void {
  if (pending) pending = pending.then((loaded) => ({ ...loaded, alreadySeen: true }));
}

/** The one-time offer behind the paywall's close button, with what's needed to decide who gets it. */
export function useExitOffer() {
  const [loaded, setLoaded] = useState<LoadedExitOffer | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadExitOffer().then((result) => {
      if (!cancelled) setLoaded(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    loading: loaded === null,
    offer: loaded?.offer ?? null,
    eligibility: loaded?.eligibility ?? {},
    purchasedBefore: loaded?.purchasedBefore ?? false,
    alreadySeen: loaded?.alreadySeen ?? true,
  };
}
