import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveAuthenticatedUser } from "@/lib/auth-session";
import { canonicalBarcodeKey } from "@/lib/barcode-normalize";

// Products the user wants to buy next time ("Add to list" on Discover). Kept
// on-device per user, like the open trip; History → Shopping shows it.
const KEY_PREFIX = "gutsy:shopping-list:v1:";

export type ShoppingListItem = {
  barcode: string;
  name: string;
  brand: string;
  imageUrl?: string;
  addedAt: string;
  checked: boolean;
};

type Listener = (items: ShoppingListItem[]) => void;
const listeners = new Set<Listener>();
let cache: { key: string; items: ShoppingListItem[] } | null = null;

async function storageKey(): Promise<string> {
  try {
    const { user } = await resolveAuthenticatedUser();
    return `${KEY_PREFIX}${user?.id ?? "anon"}`;
  } catch {
    return `${KEY_PREFIX}anon`;
  }
}

function sameProduct(a: string, b: string): boolean {
  return (canonicalBarcodeKey(a) || a) === (canonicalBarcodeKey(b) || b);
}

async function write(items: ShoppingListItem[]): Promise<void> {
  const key = await storageKey();
  cache = { key, items };
  try {
    await AsyncStorage.setItem(key, JSON.stringify(items));
  } finally {
    listeners.forEach((l) => l(items));
  }
}

export async function getShoppingList(): Promise<ShoppingListItem[]> {
  const key = await storageKey();
  if (cache?.key === key) return cache.items;
  let items: ShoppingListItem[] = [];
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      items = parsed.filter(
        (i): i is ShoppingListItem => i && typeof i.barcode === "string" && typeof i.name === "string",
      );
    }
  } catch {
    items = [];
  }
  cache = { key, items };
  return items;
}

export function isOnShoppingList(items: ShoppingListItem[], barcode: string): boolean {
  return items.some((i) => sameProduct(i.barcode, barcode));
}

/** Adds to the top of the list; adding a product that is already there un-checks it instead. */
export async function addToShoppingList(item: Omit<ShoppingListItem, "addedAt" | "checked">): Promise<void> {
  const items = await getShoppingList();
  if (isOnShoppingList(items, item.barcode)) {
    await write(items.map((i) => (sameProduct(i.barcode, item.barcode) ? { ...i, checked: false } : i)));
    return;
  }
  await write([{ ...item, addedAt: new Date().toISOString(), checked: false }, ...items]);
}

export async function removeFromShoppingList(barcode: string): Promise<void> {
  const items = await getShoppingList();
  await write(items.filter((i) => !sameProduct(i.barcode, barcode)));
}

export async function toggleShoppingListItem(barcode: string): Promise<void> {
  const items = await getShoppingList();
  await write(items.map((i) => (sameProduct(i.barcode, barcode) ? { ...i, checked: !i.checked } : i)));
}

export async function clearCheckedShoppingListItems(): Promise<void> {
  const items = await getShoppingList();
  await write(items.filter((i) => !i.checked));
}

export function subscribeToShoppingList(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
