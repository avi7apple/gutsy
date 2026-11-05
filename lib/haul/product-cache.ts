import AsyncStorage from "@react-native-async-storage/async-storage";
import { matchTokens } from "@/lib/haul/match";
import type { ProductInfo } from "@/lib/product-lookup";

// Open Food Facts rate-limits text search hard, and people buy the same things
// every week. Remembering confidently-matched products makes later hauls
// mostly instant. We cache the product (not the score) so scores still follow
// the user's current profile.
const KEY = "gutsy:haul-products:v1";
const MAX_ENTRIES = 300;
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

type Entry = { product: ProductInfo; at: number };

let memory: Record<string, Entry> | null = null;
let dirty = false;

function keyFor(name: string, brand: string | null): string {
  return `${matchTokens(name).sort().join(" ")}|${matchTokens(brand ?? "").sort().join(" ")}`;
}

async function load(): Promise<Record<string, Entry>> {
  if (memory) return memory;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    memory = parsed && typeof parsed === "object" ? (parsed as Record<string, Entry>) : {};
  } catch {
    memory = {};
  }
  return memory;
}

export async function getCachedProduct(name: string, brand: string | null): Promise<ProductInfo | null> {
  const entry = (await load())[keyFor(name, brand)];
  if (!entry || Date.now() - entry.at > TTL_MS) return null;
  return entry.product;
}

export async function putCachedProduct(name: string, brand: string | null, product: ProductInfo): Promise<void> {
  const store = await load();
  store[keyFor(name, brand)] = { product, at: Date.now() };
  dirty = true;
}

/** Write the cache once per haul instead of once per item. */
export async function flushProductCache(): Promise<void> {
  if (!dirty || !memory) return;
  dirty = false;
  const entries = Object.entries(memory).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_ENTRIES);
  memory = Object.fromEntries(entries);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Cache is best-effort.
  }
}
