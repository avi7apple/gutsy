import AsyncStorage from "@react-native-async-storage/async-storage";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import type { ProductInfo } from "@/lib/product-lookup";

/**
 * Pieces of search-as-you-type that don't need the network: "Did you mean"
 * and the products this user already scanned or opened, which show at the
 * top of the list the moment they match what's typed.
 */

export { suggestSpelling } from "@/lib/spelling";

// ── Products this user already knows ─────────────────────────────────────────

export type MyProduct = { barcode: string; name: string; brand: string; imageUrl?: string; at: number };

const STORAGE_KEY = "gutsy:my-products:v1";
const MAX_PRODUCTS = 200;

let loaded: Promise<MyProduct[]> | null = null;
let list: MyProduct[] = [];

export function loadMyProducts(): Promise<MyProduct[]> {
  loaded ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      const parsed = raw ? (JSON.parse(raw) as MyProduct[]) : [];
      list = Array.isArray(parsed) ? parsed.filter((p) => p?.barcode && p?.name) : [];
      return list;
    })
    .catch(() => list);
  return loaded;
}

const keyOf = (barcode: string) => canonicalBarcodeKey(barcode) || barcode;

/** Remember a product the user scanned or opened (newest first, deduped by barcode). */
export function rememberMyProduct(product: Pick<ProductInfo, "barcode" | "name" | "brand" | "imageUrl">): void {
  if (!product.barcode?.trim() || !product.name?.trim()) return;
  void loadMyProducts().then(() => {
    const key = keyOf(product.barcode);
    list = [
      {
        barcode: product.barcode,
        name: product.name.trim(),
        brand: (product.brand ?? "").trim(),
        imageUrl: product.imageUrl,
        at: Date.now(),
      },
      ...list.filter((p) => keyOf(p.barcode) !== key),
    ].slice(0, MAX_PRODUCTS);
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list)).catch(() => undefined);
  });
}

/** Merge products from scan history (no network: whatever was already fetched) into one list. */
export function mergeMyProducts(stored: MyProduct[], fromHistory: MyProduct[]): MyProduct[] {
  const seen = new Set<string>();
  return [...stored, ...fromHistory]
    .sort((a, b) => b.at - a.at)
    .filter((p) => {
      const key = keyOf(p.barcode);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
