# Plan: faster product pages (Discover and scan)

## What happens today

Both ways into the product page end up in the same function, `analyzeScan`. It waits for the product record, then shows the page. The AI text fills in afterwards.

The wait for the product record is the part that feels slow. Here is how each path gets it.

**Scan (feels fine).**
- The camera screen warms up connections to Open Food Facts and our server when it opens, so they're ready by the time a barcode is read.
- After the barcode read, two lookups start:
  - The prefetch calls `lookupProduct` (Open Food Facts and USDA, waiting for both).
  - `resolveCanonicalProduct` reads our shared cache (up to 1.5 s), then calls `lookupProduct` again.
  - `lookupProduct` doesn't merge identical calls that overlap, so the same requests often go out twice.

**Discover search (feels slow).**
1. The search list has no nutrition facts. Since Nov 2026 Search-a-licious stopped returning them, so nothing is cached when you tap.
2. On tap, the prefetch uses a **different** lookup, `lookupProductForCuratedIdentity`. It does an Open Food Facts barcode read, sometimes followed by a name search. The page itself uses `resolveCanonicalProduct` → shared cache → `lookupProduct`.
   - So the prefetch rarely saves the page any work. Both run side by side and compete for the phone's Open Food Facts allowance.
3. Connections are only warmed at the moment of the tap, not while you're typing. The first request pays the full connection setup cost, which is slow from far-away networks.
4. Nothing starts before the tap, even though the user usually taps one of the top few results.

From here, an Open Food Facts barcode read takes about 0.5 s on a warm connection. The shared cache answers in one query for many barcodes at once.

## The rule nothing may break

**One product, one score** (`lib/canonical-product.ts`): every screen must score the same record. So none of these changes alters *which* record is picked. They only fetch it sooner and stop fetching it twice. In particular, `lookupProduct` keeps merging Open Food Facts with USDA, because dropping USDA could change scores.

## Changes

### 1. Measure first (small)
- Add a dev-only `[ProductTiming]` log:
  - tap or barcode read → record ready → page shown → AI text in.
  - Log which source answered: memory, shared cache, or Open Food Facts.
- Check about 10 products both ways on the simulator, so each later change has a before and after.

### 2. One lookup, not two (both paths)
- `prefetchBarcodeScan` calls `resolveCanonicalProduct`, the exact call the page makes. The page then joins the prefetch already running instead of starting its own.
  - This drops `lookupProductForCuratedIdentity` from the Discover prefetch and the bare `lookupProduct` from the scan prefetch.
  - Search taps pass no curated identity, which is the same as what the page does today, so the chosen record doesn't change.
- `lookupProduct` gets an in-flight map: two calls for the same barcode share one request.

### 3. Start before the tap (Discover)
- **Warm connections when the search screen opens**: Open Food Facts, Search-a-licious and our server. That's the same `warmUpConnections` the camera screen already uses.
- **One shared-cache read for the top results.** When typing pauses and the list settles, read records for the top ~8 barcodes in **one** shared-cache query (`readSharedProducts` already takes a list).
  - Products anyone has opened before are then already in memory when tapped, and the page opens immediately.
  - This costs no Open Food Facts allowance.
- **Prefetch on press-in.** Start `prefetchBarcodeScan` on `onPressIn`, not on press. That gains the ~100–200 ms between finger down and finger up.
- For top results not in the shared cache, the app asks our server to cache them; `fillSharedProducts` exists for this. It doesn't fetch them from Open Food Facts on the phone, so typing never burns the allowance.

### 4. Don't make Open Food Facts wait for the shared cache (both paths)
- Today a shared-cache miss adds up to 1.5 s before Open Food Facts is even asked.
- Change: read the shared cache first, but if it hasn't answered within ~300 ms, start the Open Food Facts lookup alongside it. Use whichever full record arrives first. If both arrive, prefer the shared-cache record, since it's the same raw Open Food Facts data parsed the same way.
- This speeds up first-time products both from scans and from Discover.

### 5. Show the page shell straight away (Discover, how it feels)
- The skeleton already shows the search row's name. Also show the row's photo and brand in the header right away, so the page looks like the product instantly and only the score and facts fill in.
  - These are display-only. They're never used for the score.
- No made-up score or placeholder number, ever.

### 6. Scan-side extras
- The scan path benefits from steps 2 and 4: no duplicate lookup, and no 1.5 s cache wait on a first-time product.
- The barcode result already opens before the AI text, so nothing to change there.
- The photo-mode work on `feature/photo-on-device` is a separate track and doesn't touch this.

## What I'll test
- A new test script, `test:product-speed`:
  - Two overlapping lookups for one barcode share one request.
  - The prefetch and page share one resolve.
  - The shared-cache hedge returns the same record as before.
  - Search-tap and scan both produce the same score for 10 sample barcodes, before and after.
- The existing scripts `test:photo-match`, `test:photo-on-device` and `tsc` still pass.
- In the simulator, the timing log before and after for:
  - Discover: a popular product (shared cache) and a rare one.
  - Scan: same two, via the sample-barcode path.

## Expected gains (to confirm with step 1)
- **Discover, product someone opened before:** near-instant (memory hit on tap) instead of a full lookup.
- **Discover, first-time product:** about 0.5–1.5 s faster, from warm connections, no duplicate lookup and no cache wait.
- **Scan, first-time product:** up to ~1 s faster, from no cache wait.

## Not in this plan
- No server or database changes. `off_product_cache` and its Edge Function already exist; nothing is deployed.
- No change to scoring, to which record is chosen, or to the AI text.
