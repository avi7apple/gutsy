import type { RevenueCatPackage } from "@/lib/revenuecat";

/** Product id → whether this user can still redeem its intro offer. */
export type IntroEligibility = Record<string, boolean>;

const DAYS_PER_UNIT: Record<string, number> = {
  DAY: 1,
  WEEK: 7,
  MONTH: 30,
  YEAR: 365,
};

export function findPackage(
  packages: RevenueCatPackage[],
  type: "WEEKLY" | "ANNUAL",
): RevenueCatPackage | null {
  return (
    packages.find(
      (pkg) => String(pkg.packageType ?? "").toUpperCase() === type,
    ) ?? null
  );
}

/** Free-trial length this user will really get on this package, or null if they won't get one. */
export function getFreeTrialDays(
  pkg: RevenueCatPackage | null,
  eligibility: IntroEligibility,
): number | null {
  const intro = pkg?.product.introPrice;
  if (!pkg || !intro || intro.price !== 0) return null;
  if (eligibility[pkg.product.identifier] === false) return null;
  const perUnit = DAYS_PER_UNIT[String(intro.periodUnit ?? "").toUpperCase()];
  if (!perUnit) return null;
  return intro.periodNumberOfUnits * intro.cycles * perUnit;
}

export function formatMoney(
  amount: number,
  currencyCode?: string | null,
): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currencyCode || "USD",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

export function weeklyEquivalent(pkg: RevenueCatPackage): string {
  return (
    pkg.product.pricePerWeekString ??
    formatMoney(pkg.product.price / 52, pkg.product.currencyCode)
  );
}

/** "$0" in the store's own format: Hermes renders Intl currency as "US$0.00". */
export function zeroPrice(pkg: RevenueCatPackage): string {
  return pkg.product.priceString.replace(/\d[\d.,\s]*/, "0");
}

/** Real saving of the yearly plan against 52 weekly payments, or null if there isn't one. */
export function yearlySavingsPercent(
  weekly: RevenueCatPackage | null,
  yearly: RevenueCatPackage | null,
): number | null {
  if (!weekly || !yearly || weekly.product.price <= 0) return null;
  if (weekly.product.currencyCode !== yearly.product.currencyCode) return null;
  const percent = Math.floor(
    (1 - yearly.product.price / (weekly.product.price * 52)) * 100,
  );
  return percent > 0 ? percent : null;
}

export function dateAfterDays(days: number, from: Date = new Date()): string {
  const date = new Date(from);
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** RevenueCat offering that holds the one-time offer shown when the paywall is closed. */
export const EXIT_OFFER_OFFERING_ID = "exit_offer";

/** Real percent off the offer is against the regular yearly price, or null if it isn't cheaper. */
export function offerDiscountPercent(
  regular: RevenueCatPackage | null,
  offer: RevenueCatPackage | null,
): number | null {
  if (!regular || !offer || regular.product.price <= 0) return null;
  if (regular.product.currencyCode !== offer.product.currencyCode) return null;
  const percent = Math.floor((1 - offer.product.price / regular.product.price) * 100);
  return percent > 0 ? percent : null;
}

/**
 * Only a first-timer gets the offer: never shown before on this device, never
 * bought anything, still able to take the regular trial, and the store actually
 * returned an offer that is cheaper than the regular yearly plan.
 */
export function shouldShowExitOffer(input: {
  regularYearly: RevenueCatPackage | null;
  offer: RevenueCatPackage | null;
  alreadySeen: boolean;
  purchasedBefore: boolean;
  eligibility: IntroEligibility;
}): boolean {
  const { regularYearly, offer, alreadySeen, purchasedBefore, eligibility } = input;
  if (alreadySeen || purchasedBefore || !regularYearly || !offer) return false;
  if (eligibility[regularYearly.product.identifier] === false) return false;
  return offerDiscountPercent(regularYearly, offer) !== null;
}
