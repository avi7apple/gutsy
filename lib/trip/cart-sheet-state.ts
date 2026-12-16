import { track } from "@/lib/analytics";
import { useSyncExternalStore } from "react";

// The pull-up cart is drawn once over all the tabs; the bar, Home and the
// scanner open it from wherever they are.
let open = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (open === next) return;
  open = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `from` is the screen it was opened on, `items` how many products are in the cart. */
export function openCartSheet(from: string, items: number): void {
  if (open) return;
  track("cart_opened", { from, items });
  set(true);
}

export function closeCartSheet(): void {
  set(false);
}

export function useCartSheetOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => open);
}
