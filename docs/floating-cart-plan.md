# Floating cart: plan

Status: built 2026-12-16 on `feature/floating-cart`. Design approved from the chat mockup the same day.

## Goal

A shopping trip is something you do now, but it lives in History, which is about the past. During a trip, the cart should follow you around the app. History keeps finished trips only.

## What people will see

1. **Start a trip** from Home, the scanner, or History > Shopping, as today.
2. **A green cart bar appears** just above the tab bar on Home, Discover, History and Profile, and at the bottom of the scanner. It shows the number of items, the cart score and an up arrow.
3. **Tap it or pull it up** to open the full cart over whatever screen you're on:
   - cart score, item count, swaps and points gained
   - items, including swapped out and left on the shelf, each with a remove button
   - what's still on the shopping list, which can be ticked off
   - **Keep scanning**, **Finish trip**, and a small **Cancel trip** that asks first
4. **Swipe down**, tap outside it, or press Android's back button to close it. You're still where you were.
5. **Finish trip** saves the trip, removes the bar and opens the receipt page.
6. With no trip open, none of this is on screen.

The Scan button in the tab bar gets a ring in the color of the cart score during a trip.

### Differences from the mockup

- Finish opens the existing receipt page, where sharing lives. The mockup went to Home with a short message.
- Cancel trip is added. The mockup left it out, but the app has it today.

## Where the bar does not show

- **On an open scan result.** Got it / Skip is already at the bottom there.
- **On pages opened on top of the tabs**, such as product pages, recalls, Discover search, settings and the receipt. It's back when you return to a tab.
- **In the onboarding scanner.**

## Changes

### 1. One source for the bar and the cart
- New `lib/trip/cart-view.ts`, with no UI code so it can be tested: item count, score, swap summary, and whether the trip looks forgotten. Uses the existing `computeCartScore`, so the number matches the receipt.
- New `lib/trip/finish-trip.ts`: the finish and cancel steps now inside `ShoppingHistory.tsx`. A haul is saved before the trip is closed, as today, so a failed save never loses the trip.
- `useActiveTrip` refreshes on screen focus, and the tab bar isn't a screen. The bar needs a version that loads once, listens for changes and reloads when the signed-in user changes.

### 2. The cart bar
- New `components/trip/CartBar.tsx`, drawn with the tab bar in `components/LiquidGlassTabBar.tsx`.
- The tab bar hides itself on the scanner, so the scanner draws the same component itself.
- The bar is solid brand green, a plain fill and not a second layer of glass.
- Ring on the Scan button, drawn in the same file.

### 3. The pull-up cart
- New `components/trip/CartSheet.tsx`, placed once in `app/(tabs)/_layout.tsx` over all the tabs. Opening a product from the cart and going back returns to the open cart.
- Reuses the rows from `CurrentTripCard.tsx` and the checklist from `ShoppingListCard.tsx`.
- Built with the gesture and animation libraries already installed. Long carts scroll, with the buttons fixed at the bottom.

### 4. The scanner (`app/scan-content.tsx`)
- "Start shopping trip" stays at the top when no trip is open. During a trip the bar replaces it.
- The Photo mode status message and the three-photo capture button move up so the bar never covers them.
- Scanning pauses while the cart is open, so nothing is scanned behind it.

### 5. Home and History
- Home's trip button opens the cart during a trip, instead of going to History.
- History > Shopping loses the trip-in-progress card. It keeps the start card, the shopping list and finished trips.
- Home, Discover, History and Profile get extra space at the bottom during a trip, so the bar never hides the last row.

## Details that are easy to miss

| Case | What happens |
|---|---|
| Trip just started | "Cart is empty", no score, and Finish is off |
| Items without a score | Counted as items, left out of the score, as today |
| Forgotten trip | After 4 hours with no activity the bar says "Still shopping?". It never ends a trip by itself and sends no notification. |
| App closed mid-trip | The bar returns on the next launch. Trips are already saved on the phone. |
| Signed out or another account | The bar follows that account's trip only |
| VoiceOver | The bar reads "Open your cart, 4 items, cart score 76" |
| Reduce Motion | The cart appears without sliding |
| iPad and small iPhones | Sized with `rp()`. Checked on iPad mini, iPhone SE size and 17 Pro. |

## Analytics

One new event, `cart_opened`, with the screen and item count. `trip_started`, `trip_finished` and `trip_cancelled` stay as they are, so we can compare how many trips get finished before and after.

## Not included

- No change to scoring, swaps, the receipt design or saved trip data.
- No AI calls, server changes or new native code.
- The cart score chart and "Your swaps" list stay in item 3 and come after this.
- The Lock Screen cart is a separate, later project.

## Order of work

1. Shared trip logic and its tests.
2. Cart bar on the tabs, with the Scan ring and bottom spacing.
3. Pull-up cart with finish and cancel.
4. Scanner.
5. Home and History clean-up.
6. Checks.

Built on its own branch, `feature/floating-cart`, from master. The uncommitted photo work also edits `app/scan-content.tsx`, including the Photo mode area, so expect a small merge there. Keep the scanner edits few and separate.

## Checks

- New `test-cart-view.ts`: empty cart, items with no score, swaps, forgotten trip, and bar score equal to receipt score.
- Existing trip, haul, haul sync and score tests, `tsc` and eslint.
- Simulator: a full trip from start to receipt, every tab, remove, swap, cancel, app restart, and the three screen sizes.
- The camera itself needs a phone, because the simulator has none.
