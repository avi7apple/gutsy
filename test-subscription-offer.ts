import assert from "node:assert/strict";
import type { RevenueCatPackage } from "@/lib/revenuecat";
import { getUserAdjustments } from "@/lib/scoring-engine";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { ProductInfo } from "@/lib/product-lookup";
import {
  dateAfterDays,
  findPackage,
  getFreeTrialDays,
  offerDiscountPercent,
  shouldShowExitOffer,
  yearlySavingsPercent,
} from "@/lib/subscription-offer";

function pkg(
  packageType: string,
  price: number,
  intro?: { price: number; periodUnit: string; periodNumberOfUnits: number; cycles: number },
): RevenueCatPackage {
  return {
    packageType,
    product: { identifier: `${packageType}-id`, price, currencyCode: "USD", introPrice: intro ?? null },
  } as unknown as RevenueCatPackage;
}

const threeDays = { price: 0, periodUnit: "DAY", periodNumberOfUnits: 3, cycles: 1 };
// Live App Store prices (Dec 2026): yearly $59.99 with a 3-day trial, weekly $9.99, exit offer $29.99.
const yearly = pkg("ANNUAL", 59.99, threeDays);
const weekly = pkg("WEEKLY", 9.99);

assert.equal(getFreeTrialDays(yearly, {}), 3, "eligible by default");
assert.equal(getFreeTrialDays(yearly, { "ANNUAL-id": true }), 3);
assert.equal(getFreeTrialDays(yearly, { "ANNUAL-id": false }), null, "used trial must not be offered");
assert.equal(getFreeTrialDays(weekly, {}), null, "no intro offer");
assert.equal(getFreeTrialDays(null, {}), null);
assert.equal(
  getFreeTrialDays(pkg("ANNUAL", 59.99, { ...threeDays, price: 0.99 }), {}),
  null,
  "a paid intro price is not a free trial",
);
assert.equal(
  getFreeTrialDays(pkg("ANNUAL", 59.99, { price: 0, periodUnit: "WEEK", periodNumberOfUnits: 1, cycles: 1 }), {}),
  7,
);

assert.equal(findPackage([weekly, yearly], "ANNUAL"), yearly);
assert.equal(findPackage([yearly], "WEEKLY"), null, "a missing plan must never fall back to another");

assert.equal(yearlySavingsPercent(weekly, yearly), 88, "$59.99 vs 52 × $9.99");
assert.equal(yearlySavingsPercent(null, yearly), null);
assert.equal(yearlySavingsPercent(pkg("WEEKLY", 0.5), pkg("ANNUAL", 100)), null, "no saving, no claim");

const offer = pkg("ANNUAL", 29.99, threeDays);
assert.equal(offerDiscountPercent(yearly, offer), 50, "$29.99 vs $59.99 shows a clean 50% off");
assert.equal(offerDiscountPercent(yearly, pkg("ANNUAL", 34.99)), 41, "rounds down, never overstates");
assert.equal(offerDiscountPercent(pkg("ANNUAL", 49.99), offer), 40, "old $49.99 price gave 40%");
assert.equal(offerDiscountPercent(yearly, pkg("ANNUAL", 59.99)), null, "same price is no discount");
assert.equal(offerDiscountPercent(yearly, pkg("ANNUAL", 69.99)), null, "dearer is no discount");
assert.equal(offerDiscountPercent(yearly, null), null);
assert.equal(
  offerDiscountPercent(yearly, { ...offer, product: { ...offer.product, currencyCode: "EUR" } } as RevenueCatPackage),
  null,
  "never compare prices across currencies",
);

const firstTimer = { regularYearly: yearly, offer, alreadySeen: false, purchasedBefore: false, eligibility: {} };
assert.equal(shouldShowExitOffer(firstTimer), true);
assert.equal(shouldShowExitOffer({ ...firstTimer, alreadySeen: true }), false, "one-time means once");
assert.equal(shouldShowExitOffer({ ...firstTimer, purchasedBefore: true }), false, "not for past subscribers");
assert.equal(
  shouldShowExitOffer({ ...firstTimer, eligibility: { "ANNUAL-id": false } }),
  false,
  "someone who used the trial is not a first-timer",
);
assert.equal(shouldShowExitOffer({ ...firstTimer, offer: null }), false, "no offering, no close button");
assert.equal(shouldShowExitOffer({ ...firstTimer, regularYearly: null }), false);
assert.equal(shouldShowExitOffer({ ...firstTimer, offer: pkg("ANNUAL", 59.99) }), false, "no real saving, no offer");

assert.equal(dateAfterDays(3, new Date(2026, 0, 30)), "February 2, 2026");

const milkAllergy = { allergies: ["milk"], sensitivities: [] } as unknown as OnboardingProfile;
const hitsMilk = (ingredients: string, name = "Test bar") =>
  getUserAdjustments({ name, ingredients } as ProductInfo, milkAllergy).length > 0;

for (const dairy of [
  "sugar, milk, cocoa",
  "whey protein concentrate",
  "sodium caseinate",
  "butter, flour",
  "cream, sugar",
  "buttermilk",
  "skim milk powder",
  "cocoa butter, whole milk",
]) {
  assert.equal(hitsMilk(dairy), true, `should flag: ${dairy}`);
}
for (const plant of [
  "cocoa butter, sugar",
  "peanut butter, salt",
  "almond butter",
  "coconut milk, water",
  "oat milk",
  "cream of tartar",
  "milk thistle extract",
]) {
  assert.equal(hitsMilk(plant), false, `should not flag: ${plant}`);
}
assert.equal(
  getUserAdjustments(
    { name: "Bar", ingredients: "Cocoa Butter, Whey Protein Concentrate" } as ProductInfo,
    milkAllergy,
  )[0].matched,
  "Whey Protein Concentrate",
  "the reason shown must be the real dairy ingredient",
);

console.log("All subscription offer and allergen tests passed!");
