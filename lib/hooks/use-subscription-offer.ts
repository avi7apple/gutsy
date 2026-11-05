import {
  getRevenueCatIntroEligibility,
  getRevenueCatOfferings,
  isRevenueCatSupported,
  type RevenueCatPackage,
} from "@/lib/revenuecat";
import {
  findPackage,
  getFreeTrialDays,
  type IntroEligibility,
} from "@/lib/subscription-offer";
import { useCallback, useEffect, useState } from "react";

type LoadedOffer = {
  packages: RevenueCatPackage[];
  eligibility: IntroEligibility;
};

let pending: Promise<LoadedOffer> | null = null;

async function fetchOffer(): Promise<LoadedOffer> {
  if (!isRevenueCatSupported()) return { packages: [], eligibility: {} };
  const offerings = await getRevenueCatOfferings();
  const packages = offerings?.current?.availablePackages ?? [];
  const eligibility = await getRevenueCatIntroEligibility(
    packages.map((pkg) => pkg.product.identifier),
  );
  return { packages, eligibility };
}

function loadOffer(): Promise<LoadedOffer> {
  pending ??= fetchOffer()
    .then((offer) => {
      // An empty result is a failed load, not an answer: let the next caller retry.
      if (offer.packages.length === 0) pending = null;
      return offer;
    })
    .catch((err) => {
      console.warn("Failed to load subscription offer:", err);
      pending = null;
      return { packages: [], eligibility: {} };
    });
  return pending;
}

/** Start loading early so the funnel's copy is ready before those screens appear. */
export function prefetchSubscriptionOffer(): void {
  void loadOffer();
}

/** The real plans and trial this user would get. Every price or trial claim reads from here. */
export function useSubscriptionOffer() {
  const [offer, setOffer] = useState<LoadedOffer | null>(null);

  const reload = useCallback(() => {
    setOffer(null);
    void loadOffer().then(setOffer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadOffer().then((loaded) => {
      if (!cancelled) setOffer(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const packages = offer?.packages ?? [];
  const eligibility = offer?.eligibility ?? {};
  const weekly = findPackage(packages, "WEEKLY");
  const yearly = findPackage(packages, "ANNUAL");

  return {
    loading: offer === null,
    packages,
    eligibility,
    weekly,
    yearly,
    /** The trial on the plan we lead with, if this user can get one. */
    leadTrialDays: getFreeTrialDays(yearly ?? weekly, eligibility),
    reload,
  };
}
