/**
 * Dev-only timing for opening a product: from the tap or barcode read to the
 * record, the first card and the finished card. Logs `[ProductTiming]` lines;
 * does nothing in release builds.
 */
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";

declare const __DEV__: boolean | undefined;

// A start older than this belongs to an earlier open of the same product.
const STALE_MS = 60_000;
const starts = new Map<string, number>();

function enabled(): boolean {
  return typeof __DEV__ !== "undefined" && Boolean(__DEV__);
}

/** Mark the moment the user asked for this product (tap, press-in or barcode read). */
export function startProductTiming(barcode: string, via: string): void {
  if (!enabled()) return;
  const key = canonicalBarcodeKey(barcode) || barcode;
  const at = starts.get(key);
  if (at != null && Date.now() - at < STALE_MS) return;
  starts.set(key, Date.now());
  console.log(`[ProductTiming] ${key} start (${via})`);
}

/** Log a step, with milliseconds since the start. */
export function markProductTiming(barcode: string | null | undefined, step: string, detail?: string): void {
  if (!enabled() || !barcode) return;
  const key = canonicalBarcodeKey(barcode) || barcode;
  const at = starts.get(key);
  const since = at != null && Date.now() - at < STALE_MS ? `+${Date.now() - at}ms` : "(no start)";
  console.log(`[ProductTiming] ${key} ${step} ${since}${detail ? ` ${detail}` : ""}`);
}
