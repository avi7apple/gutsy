/**
 * Pure-logic checks for the floating cart (no network, no UI).
 * Run: npm run test:cart-view
 */
import { cartView, FORGOTTEN_TRIP_MS } from "@/lib/trip/cart-view";
import { applyDecision, applySwap, removeTripItem, tripItemKey, tripToHaul } from "@/lib/trip/trip-logic";
import type { Trip } from "@/lib/trip/types";

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const START = new Date("2026-12-16T10:00:00Z");
const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000);
const product = (name: string, score: number | null) => ({ name, brand: null, barcode: null, score });
const empty: Trip = { id: "t", startedAt: START.toISOString(), items: [] };

const fresh = cartView(empty, at(1));
check("a new trip has an empty cart and no score", fresh.count === 0 && fresh.score === null);
check("a new trip says the cart is empty", fresh.title === "Cart is empty" && fresh.subtitle === "Shopping trip");

let trip = applyDecision(empty, product("Oats", 88), "got", at(2));
check("one item is singular", cartView(trip, at(3)).title === "1 item in cart");
trip = applyDecision(trip, product("Chips", 41), "got", at(4));
trip = applyDecision(trip, product("Cookies", 12), "skipped", at(5));
check("skipped products don't count or score", cartView(trip, at(6)).count === 2 && cartView(trip, at(6)).score === 65);

const unscored = applyDecision(trip, product("Market bread", null), "got", at(7));
check("a product without a score counts but doesn't move the score", cartView(unscored, at(8)).count === 3 && cartView(unscored, at(8)).score === 65);
const onlyUnscored = cartView(applyDecision(empty, product("Market bread", null), "got", at(1)), at(2));
check("a cart with only unscored products has no score", onlyUnscored.count === 1 && onlyUnscored.score === null);
check("no score is read out when there isn't one", onlyUnscored.accessibilityLabel === "Open your cart, 1 item");

const swapped = applySwap(trip, product("Chips", 41), product("Baked chips", 70), at(9));
const s = cartView(swapped, at(10));
check("a swap replaces the product", s.count === 2 && s.score === 79);
check("a swap shows its points", s.swaps.count === 1 && s.swaps.points === 29);

check("the bar's score is the receipt's score", [trip, unscored, swapped].every((t) => cartView(t, at(11)).score === tripToHaul(t, at(11)).cartScore));
check("removing the last item empties the cart", cartView(removeTripItem(applyDecision(empty, product("Oats", 88), "got"), tripItemKey(null, "Oats"))).count === 0);

const quiet = new Date(at(5).getTime() + FORGOTTEN_TRIP_MS);
check("just under four hours is still shopping", !cartView(trip, new Date(quiet.getTime() - 1)).forgotten);
check("four quiet hours asks if you're still shopping", cartView(trip, quiet).subtitle === "Still shopping?");
check("scanning again clears the question", !cartView(applyDecision(trip, product("Milk", 60), "got", quiet), quiet).forgotten);
check("an empty trip can be forgotten too", cartView(empty, new Date(START.getTime() + FORGOTTEN_TRIP_MS)).forgotten);
check("the label reads naturally", cartView(trip, at(6)).accessibilityLabel === "Open your cart, 2 items, cart score 65");

console.log(failures === 0 ? "\nAll cart checks passed" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
