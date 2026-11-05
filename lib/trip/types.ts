/**
 * got: in the cart. skipped: left on the shelf. swapped_out: replaced in the
 * cart by a better alternative (the replacement is a "got" item that carries
 * `swappedFrom`).
 */
export type TripDecision = "got" | "skipped" | "swapped_out";

/** The product a swap replaced, as it was shown when the swap happened. */
export type TripSwapSource = {
  key: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  score: number | null;
};

export type TripItem = {
  /** Barcode when we have one, otherwise a normalized name — used to de-duplicate re-scans. */
  key: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  /** The same Gutsy score the scan result screen showed. */
  score: number | null;
  decision: TripDecision;
  decidedAt: string;
  /** Set when this item went into the cart as a swap for another product. */
  swappedFrom?: TripSwapSource;
};

export type Trip = {
  id: string;
  startedAt: string;
  items: TripItem[];
};
