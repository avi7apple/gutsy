# App Store Readiness & Growth Audit

Source: "Gutsy — pre-launch audit" Google Doc (not code-verified when written — several
items below were already fixed by unrelated work earlier in this project). Cross-checked
against the current codebase on 2026-09-23, then worked through item by item with explicit
decisions on each before any code changed. This is a separate, personal tracking doc —
not merged into `AUDIT_CHECKLIST.md`, which covers a different (security/edge-case) audit.

Status legend: ✅ done · 🔄 partially addressed / left as-is deliberately · ⚠️ decision made, no code change needed · ❌ skipped for now (by choice)

## App Store rejection risk

- ✅ **Terms of Service / Privacy Policy links not tappable on create-account footer.** Doc claims neither word is tappable — false as of current code. Both are wrapped in `<Link>`/`<TouchableOpacity>` routing to real, substantial screens. Already done, no action needed.
- ✅ **No `SKStoreReviewAPI` / review-prompt call anywhere.** False — already wired up via `expo-store-review`, triggered on a better signal (5 scans or a high gut score) than the doc's suggestion (a low score, which would prime a negative reaction). Already done, no action needed.
- 🔄 **reminder-promise screen claims "we'll remind you 24 hours before your trial ends."** Backed by real, precisely-matching functionality (first trial-end reminder fires at exactly 24h before end for a 3-day trial), and permission is explicitly requested right after this screen. Decision: leave the copy as-is — standard, low-risk mobile behavior, not worth softening.

## Production risk — fixed

- ✅ **Leftover `TEMP` 40px spacing hack above "Better Alternatives."** Removed — `components/scan-result/ProductScanResultScreen.tsx` now uses the standard `gap` style; the one-off `alternativesTopGap` style is gone.
- ✅ **`app/index.tsx` rendered a fully blank view while resolving auth/onboarding routing.** Now shows the Gutsy logo, centered, instead of a blank background.
- ✅ **History loading 200+ scans at once.** Already fixed by the earlier full-app audit this session (100 at a time, "Load older scans" button).
- ✅ **No crash reporting.** Sentry SDK installed and wired: `lib/sentry.ts` initializes it in `app/_layout.tsx`, the root `ErrorBoundary`'s `onError` now reports caught component errors, and the root layout is wrapped with `Sentry.wrap()` for automatic breadcrumbs. Sentry account created, project created, `EXPO_PUBLIC_SENTRY_DSN` set in `.env` — crash reporting is live. **Not yet verified end-to-end** — haven't confirmed a real triggered error actually shows up in the Sentry dashboard.

## Conversion — fixed

- ✅ **`ShareCard.tsx` existed but wasn't wired into the app anywhere.** Wired in: new `components/scan-result/ShareScanButton.tsx` renders `ShareCard` off-screen, captures it as a PNG via `react-native-view-shot` on tap, and opens the native share sheet via the newly-installed `expo-sharing`. Added to the scan-result CTA row (shows on every scan result). **Not yet tested on a real device/simulator** — native view capture + native share sheet is the kind of interaction that needs a live check before shipping; ask me to verify via the iOS Simulator when you're ready.
- ✅ **Bookmark/favorite feature for repeatedly-scanned products.** Reused an already-existing but unused `is_favorite` column on `meal_scans` rather than adding a new table. `lib/favorites.ts` has the read/write helpers; a bookmark toggle now shows in the scan-result header (top-right) once a scan is saved; a new "★ Saved" filter chip on the History tab shows only favorited scans. Also fixed a latent bug found while wiring this: `ScanResultSheet.tsx` declared a `savedScanId` prop but never actually passed it down or used a reactive value for it — deep-linked/barcode scan results never got a real scan id available in time. Fixed properly (state, not just a ref, updated everywhere a scan gets saved).
- ⬜ **Paywall has no real social proof.** Confirmed gap (the "testimonial" is a product stat, not a rating/review/quote) — **blocked on data, not code**: I can't fabricate ratings or testimonials. Give me real numbers (App Store rating, review count) or real user quotes whenever you have them, and this is a quick wire-up.

## Decisions made, no code change

- ⚠️ **Onboarding free-scan taste vs. hard paywall.** Clarified: the one free onboarding scan *is* the intended "try it" moment, and the hard paywall applies to everything after that — this was already working as designed, not a gap. No change made.
- ⚠️ **5-tab bar with Scan hidden from the visible tab bar.** Decision: leave as-is. An IA/navigation redesign, not a quick fix — scope separately if revisited later.
- ⬜ **Lock-screen / home-screen streak widget.** Decision: skip for now. Confirmed this needs a real native WidgetKit extension (no `ios/` widget target exists) — by far the largest item on the original list, deliberately not bundled into this pass.

## Still outstanding

Nothing on the technical side. Both live-tested in the simulator:
- ✅ Sentry confirmed receiving events (test crash appeared in the dashboard as GUTSY-1)
- ✅ Share flow confirmed working end to end (native share sheet opens with a correctly-rendered card image, not blank)

Only remaining item is **real social proof for the paywall** (see above) — blocked on you, whenever you have real numbers/quotes.
3. **Real social proof for the paywall** — blocked on you: a real rating/review count and/or 2-3 real user quotes, whenever you have them. No code work until then.
