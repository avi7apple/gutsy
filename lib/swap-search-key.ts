/**
 * Keys for the shared swap search cache (lib/swap-search-cache.ts). Pure, so
 * scripts can use it. The Edge Function checks keys with the same pattern
 * (supabase/functions/swap-search-cache/trim.ts, isValidSwapSearchKey).
 */

/** The key a search is stored under: "term:greek yogurt", "cat:en:yogurts". */
export function swapSearchKey(kind: "term" | "cat", value: string): string {
  return `${kind}:${value.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

export const SWAP_SEARCH_KEY_RE = /^(term:[a-z0-9 '&.,+-]{2,80}|cat:[a-z0-9:_-]{2,80})$/;
