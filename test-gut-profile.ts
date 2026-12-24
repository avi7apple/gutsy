/**
 * Editing allergies, sensitivities, diet and goal after onboarding, and what that
 * changes: scores, swaps and Discover's personal picks.
 *
 * Run: npm run test:gut-profile
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import bakedJson from "@/lib/alternative-seeds/baked-products.json";
import seedsJson from "@/lib/alternative-seeds/generated-seeds.json";
import { scoreCanonicalProduct } from "@/lib/canonical-product";
import { chooseForYou, getAllAisleProducts } from "@/lib/discover-shelves";
import { fromDraft, sameDraft, toDraft } from "@/lib/gut-profile-edit";
import {
  applyOnboardingProfileToLocal,
  getOnboardingProfile,
  mergeOnboardingProfiles,
  saveEditedAnswers,
  subscribeOnboardingAnswers,
  type OnboardingProfile,
} from "@/lib/onboarding-storage";
import { getInstantCuratedAlternatives } from "@/lib/product-alternatives";
import type { ProductInfo } from "@/lib/product-lookup";
import { clearOfWatchList, fitsDiet, fitsProfile } from "@/lib/profile-fit";
import type { ScanResult } from "@/types/scan";

let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || !detail ? "" : `: ${detail}`}`);
  if (!ok) failures++;
};

const EMPTY: OnboardingProfile = {
  goal: "Less bloating", skinConcern: null, skinType: null, water: null, trigger: null, skinFeel: null,
  digestion: null, energyMood: null, processedFood: null, bloating: null, allergies: ["none"],
  sensitivities: ["unsure"], diet: "No preference", household: null, country: "US",
};
const who = (p: Partial<OnboardingProfile>): OnboardingProfile => ({ ...EMPTY, ...p });
const food = (ingredients: string, extra: Partial<ProductInfo> = {}) =>
  ({ name: "Food", brand: "", barcode: "1", ingredients, nutrition: {}, source: "openfoodfacts", ...extra }) as ProductInfo;
const baked = Object.values(bakedJson as unknown as Record<string, ProductInfo>);

async function main() {
  // ── Diets ──
  const diet = (label: string, ing: string, want: boolean) =>
    check(`${label}: ${want ? "allows" : "excludes"} "${ing}"`, fitsDiet(food(ing), label) === want);
  diet("Vegan", "Chicken, salt", false);
  diet("Vegan", "Oats, honey", false);
  diet("Vegan", "Oats, oat milk, cocoa butter", true);
  diet("Vegetarian", "Tuna, water", false);
  diet("Vegetarian", "Sugar, gelatin", false);
  diet("Vegetarian", "Milk, cheese cultures, eggs", true);
  diet("Dairy-free", "Whey protein", false);
  diet("Dairy-free", "Almond milk, cocoa butter", true);
  diet("Gluten-free", "Barley malt", false);
  diet("Gluten-free", "Buckwheat, maltodextrin, gluten-free oats", true);
  diet("No preference", "Beef, milk, wheat", true);

  // ── Allergies ──
  check("allergen is never a fit", !fitsProfile(food("Oats, peanut butter"), who({ allergies: ["peanuts"] })));
  const allergic = (id: string, ing: string, want: boolean) =>
    check(`${id} allergy: ${want ? "catches" : "ignores"} "${ing}"`, !fitsProfile(food(ing), who({ allergies: [id] })) === want);
  allergic("fish", "Tomatoes, anchovies", true);
  allergic("fish", "Sardines, olive oil", true);
  allergic("shellfish", "Clams, water", true);
  allergic("shellfish", "Oyster mushrooms", false);
  allergic("sesame", "Chickpeas, tahini", true);
  allergic("treenuts", "Basil, pine nuts", true);
  allergic("eggs", "Eggplant, oil", false);
  allergic("wheat", "Durum semolina", true);
  allergic("wheat", "Buckwheat", false);
  allergic("soy", "Tofu, salt", true);
  check("unknown ingredients aren't suggested to someone with an allergy", !fitsProfile(food(""), who({ allergies: ["milk"] })));
  check("unknown ingredients are fine without restrictions", fitsProfile(food(""), who({})));
  check("a sensitivity still allows a swap, at a lower score", fitsProfile(food("Onion"), who({ sensitivities: ["fodmap"] })));
  check("but not a personal pick", !clearOfWatchList(food("Onion"), who({ sensitivities: ["fodmap"] })));

  // ── Real swaps for a sample of the catalog, for every allergy and diet ──
  const people: [string, OnboardingProfile][] = [
    ...["milk", "eggs", "peanuts", "treenuts", "wheat", "soy", "fish", "shellfish", "sesame"].map(
      (a) => [a, who({ allergies: [a] })] as [string, OnboardingProfile],
    ),
    ...["Vegan", "Vegetarian", "Gluten-free", "Dairy-free", "Keto / low-carb"].map(
      (d) => [d, who({ diet: d })] as [string, OnboardingProfile],
    ),
  ];
  const leaves = Object.values(seedsJson as unknown as Record<string, { barcode: string }[]>);
  const scans = leaves
    .flatMap((l) => l.slice(-1))
    .map((s) => (bakedJson as unknown as Record<string, ProductInfo>)[s.barcode])
    .filter(Boolean)
    .map((p) => ({
      scan_type: "barcode", food_name: p.name, product_name: p.name, manufacturer: p.brand, barcode: "000",
      identified_foods: [], gut_score: 20, bloat_score: 2, skin_score: 2, energy_score: 2, digestion_score: 2,
      analysis: { summary: "", tips: [] }, nutrition: {}, ingredients: p.ingredients ? [p.ingredients] : [],
    }) as unknown as ScanResult);
  const swapsFor = (p: OnboardingProfile) => scans.map((s) => getInstantCuratedAlternatives(s, p, 6));
  const covered = (lists: unknown[][]) => lists.filter((l) => l.length > 0).length;
  const base = covered(swapsFor(EMPTY));
  check("sample finds swaps with no restrictions", base > 20, String(base));
  for (const [name, person] of people) {
    const lists = swapsFor(person);
    const bad = lists.flat().filter((a) => !fitsProfile(a.product, person));
    check(`${name}: no unsafe swap (${covered(lists)}/${base} kinds of food still have one)`, bad.length === 0, bad[0]?.product.name);
    const scores = Object.fromEntries(baked.map((b) => [b.barcode, Math.round(scoreCanonicalProduct(b, person).gut_score)]));
    const picks = chooseForYou(getAllAisleProducts(), scores, { goal: person.goal, answers: person }, new Set(), 20);
    check(`${name}: Discover picks fit (${picks.length})`, picks.length >= 4 && picks.every((x) => clearOfWatchList(x.product.record, person)));
  }

  // ── Old answers ──
  const dairy = toDraft(who({ trigger: "Dairy products" }));
  check("old dairy answer becomes lactose", dairy.sensitivities.join() === "lactose" && dairy.oldTrigger === null);
  const milk = food("Milk, sugar", { nutrition: { sugar_g: 5 } as ProductInfo["nutrition"] });
  const saved = { ...EMPTY, ...fromDraft(dairy) } as OnboardingProfile;
  check("moving it doesn't change the score",
    scoreCanonicalProduct(milk, who({ trigger: "Dairy products" })).gut_score === scoreCanonicalProduct(milk, saved).gut_score);
  const spicy = toDraft(who({ trigger: "Spicy food" }));
  check("an old answer with no match is shown and kept", spicy.oldTrigger === "Spicy food" && fromDraft(spicy).trigger === "Spicy food");
  check("and can be turned off", fromDraft({ ...spicy, keepOldTrigger: false }).trigger === "");
  check("old goal name maps to the current one", toDraft(who({ goal: "Clear skin" })).goal === "Clearer skin");
  const a = toDraft(who({ allergies: ["milk", "soy"] }));
  check("tap order isn't a change", sameDraft(a, { ...a, allergies: ["soy", "milk"] }));
  check("removing one is", !sameDraft(a, { ...a, allergies: ["soy"] }));

  // ── Saving, and the account's older copy ──
  let told = 0;
  const stop = subscribeOnboardingAnswers(() => told++);
  const cloud = who({ allergies: ["peanuts"], sensitivities: ["gluten"], diet: "Vegan", trigger: "Dairy products" });
  await AsyncStorage.clear();
  await applyOnboardingProfileToLocal(cloud);
  await saveEditedAnswers(fromDraft({ ...toDraft(await getOnboardingProfile()), allergies: [], sensitivities: [], diet: "No preference" }));
  stop();
  check("open screens are told once", told === 1, String(told));
  await applyOnboardingProfileToLocal(cloud);
  const merged = mergeOnboardingProfiles(await getOnboardingProfile(), cloud);
  check("removed answers don't come back from the account",
    merged.allergies.join() === "none" && merged.sensitivities.join() === "unsure" && merged.diet === "No preference" && !merged.trigger,
    JSON.stringify(merged));

  console.log(failures ? `\n${failures} failed.` : "\nAll checks passed.");
  process.exit(failures ? 1 : 0);
}
void main();
