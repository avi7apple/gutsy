/**
 * Pure-logic checks for the haul feature (no network, no photos).
 * Run: npx tsx test-haul.ts
 */
import { parseHaulResponse } from "@/lib/haul/parse-haul";
import { isConfidentMatch } from "@/lib/haul/match";
import { computeCartScore, haulSwapLine, pickBestAndWorst, trendVsPrevious } from "@/lib/haul/haul-stats";
import type { Haul, HaulItem } from "@/lib/haul/types";
import { applyDecision, applySwap, countSkippedLow, gotItems, removeTripItem, swapGain, tripItemKey, tripSwapSummary, tripToHaul } from "@/lib/trip/trip-logic";
import type { Trip } from "@/lib/trip/types";
import type { ProductInfo } from "@/lib/product-lookup";

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const product = (name: string, brand: string): ProductInfo => ({
  name, brand, barcode: "1", nutrition: {}, source: "openfoodfacts",
});
const item = (id: string, score: number | null): HaulItem => ({
  id, name: id, brand: null, kind: "packaged", score, matchedName: null, barcode: null,
});

// --- parseHaulResponse
const good = parseHaulResponse(
  'Sure! {"items":[{"name":"Greek Yogurt","brand":"Siggi\'s","kind":"packaged"},' +
  '{"name":"Bananas","brand":null,"kind":"fresh"},' +
  '{"name":"greek yogurt","brand":"siggi\'s","kind":"packaged"},' +
  '{"name":"","brand":"x"},{"brand":"y"},"junk",' +
  '{"name":"Oat Milk","brand":"unknown"}]} thanks',
);
check("parse: keeps valid items, drops blanks/junk/dupes", good.length === 3);
check("parse: fresh kind preserved", good[1].kind === "fresh");
check("parse: 'unknown' brand becomes null", good[2].brand === null);
check("parse: non-JSON returns []", parseHaulResponse("I can't see any food").length === 0);
check("parse: wrong shape returns []", parseHaulResponse('{"items":"nope"}').length === 0);
const many = JSON.stringify({ items: Array.from({ length: 80 }, (_, i) => ({ name: `Item ${i}`, brand: null, kind: "packaged" })) });
check("parse: caps at 40 items", parseHaulResponse(many).length === 40);

// --- isConfidentMatch
check("match: same product", isConfidentMatch({ name: "Greek Yogurt", brand: "Siggi's" }, product("Siggi's Plain Greek Yogurt", "Siggis")));
check("match: wrong product rejected", !isConfidentMatch({ name: "Greek Yogurt", brand: "Siggi's" }, product("Chocolate Chip Cookies", "Tates")));
check("match: right name, wrong brand rejected", !isConfidentMatch({ name: "Oat Milk", brand: "Malk" }, product("Oat Milk", "Oatly")));
check("match: no brand given is allowed", isConfidentMatch({ name: "Marinara Sauce", brand: null }, product("Rao's Marinara Sauce", "Rao's")));
check("match: empty name rejected", !isConfidentMatch({ name: "", brand: null }, product("Anything", "X")));

// --- stats
check("cart score ignores unscored", computeCartScore([item("a", 80), item("b", null), item("c", 60)]) === 70);
check("cart score null when nothing scored", computeCartScore([item("a", null)]) === null);
const bw = pickBestAndWorst([item("a", 80), item("b", 30), item("c", 60)]);
check("best/worst picked", bw.best?.id === "a" && bw.worst?.id === "b");
check("single scored item has no worst", pickBestAndWorst([item("a", 80)]).worst === null);
const hauls = [{ cartScore: 71 }, { cartScore: 62 }, { cartScore: null }] as Haul[];
check("trend: +9 vs previous", trendVsPrevious(hauls, 0) === 9);
check("trend: null when previous unscored", trendVsPrevious(hauls, 1) === null);
check("trend: null for oldest haul", trendVsPrevious(hauls, 2) === null);

// --- shopping trip
const empty: Trip = { id: "t", startedAt: "2026-10-14T10:00:00Z", items: [] };
const yogurt = { name: "Plain Greek Yogurt", brand: "Siggi's", barcode: "111", score: 81 };
const cheerios = { name: "Honey Nut Cheerios", brand: "General Mills", barcode: "222", score: 42 };
const chips = { name: "Spicy Chips", brand: null, barcode: null, score: 18 };
let trip = applyDecision(empty, yogurt, "got");
trip = applyDecision(trip, cheerios, "skipped");
trip = applyDecision(trip, chips, "skipped");
check("trip: records three decisions", trip.items.length === 3);
trip = applyDecision(trip, cheerios, "got");
check("trip: re-scan replaces decision, no duplicate", trip.items.length === 3 && trip.items.find((i) => i.barcode === "222")?.decision === "got");
check("trip: key uses barcode when present", tripItemKey("222", "x") === "b:222");
check("trip: key falls back to normalized name", tripItemKey(null, "  Spicy   CHIPS ") === "n:spicy chips");
check("trip: remove by key", removeTripItem(trip, "b:111").items.length === 2);
const haul = tripToHaul(trip, new Date("2026-10-14T12:00:00Z"));
check("trip→haul: only 'got' items become the cart", haul.items.length === 2);
check("trip→haul: cart score = avg of got (81, 42)", haul.cartScore === 62);
check("trip→haul: skipped kept for the card", haul.skipped?.length === 1 && haul.skipped[0].name === "Spicy Chips");
check("trip→haul: source is trip", haul.source === "trip");
check("skipped low counts only scores under 40", countSkippedLow([{ score: 18 }, { score: 55 }, { score: null }]) === 1);
check("skipped low handles missing list", countSkippedLow(undefined) === 0);
check("trip→haul: empty trip has null cart score", tripToHaul(empty).cartScore === null);

// --- swaps
const lays = { name: "Classic Potato Chips", brand: "Lay's", barcode: "028400090858", score: 40 };
const snackish = { name: "Salt Kissed Potato Crisps", brand: "Snackish", barcode: "850074575528", score: 78 };
let s1 = applySwap(empty, lays, snackish);
check("swap: undecided original becomes swapped_out", s1.items.find((i) => i.barcode === lays.barcode)?.decision === "swapped_out");
check("swap: replacement is in the cart", gotItems(s1).length === 1 && gotItems(s1)[0].barcode === snackish.barcode);
check("swap: replacement remembers what it replaced", gotItems(s1)[0].swappedFrom?.name === lays.name);
check("swap: gain is +38", swapGain(gotItems(s1)[0]) === 38);
let s2 = applyDecision(empty, lays, "got");
s2 = applySwap(s2, lays, snackish);
check("swap: an already-added original is replaced, not doubled", gotItems(s2).length === 1 && s2.items.length === 2);
check("swap: summary 1 swap, +38", tripSwapSummary(s2).count === 1 && tripSwapSummary(s2).points === 38);
const s3 = applyDecision(s2, snackish, "got");
check("swap: re-scanning the swap and keeping it keeps the swap", gotItems(s3)[0].swappedFrom?.name === lays.name);
check("swap: swapping a product for itself does nothing", applySwap(empty, lays, lays) === empty);
const unknownScore = applySwap(empty, { ...lays, score: null }, snackish);
check("swap: unknown original score gives no gain", swapGain(gotItems(unknownScore)[0]) === null && tripSwapSummary(unknownScore).points === 0);
const swapHaul = tripToHaul(applyDecision(s2, cheerios, "skipped"));
check("swap→haul: cart is the replacement only", swapHaul.items.length === 1 && swapHaul.cartScore === 78);
check("swap→haul: swap recorded", swapHaul.swaps?.length === 1 && swapHaul.swaps[0].from.score === 40 && swapHaul.swaps[0].to.score === 78);
check("swap→haul: swapped-out original isn't counted as skipped", swapHaul.skipped?.length === 1 && swapHaul.skipped[0].name === cheerios.name);
check("haul line: one swap", haulSwapLine(swapHaul) === "Swapped Lay's (40) for Snackish (78) · +38");
check("haul line: several swaps summed", haulSwapLine({ ...swapHaul, swaps: [swapHaul.swaps![0], { from: { name: "Ranch", brand: "Hidden Valley", score: 43 }, to: { name: "Greek", brand: "Primal Kitchen", score: 80 } }] }) === "Made 2 swaps · +75 pts");
check("haul line: no swaps, no line", haulSwapLine(tripToHaul(trip)) === null);
const oldTrip = JSON.parse(JSON.stringify(trip)) as Trip;
check("old saved trips (no swaps) still convert", tripToHaul(oldTrip).items.length === 2 && tripToHaul(oldTrip).swaps?.length === 0);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
