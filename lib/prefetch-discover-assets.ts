import { getAllBundledLogoSources } from "@/lib/logo-assets";
import { getChainMenuItemImageSources } from "@/lib/menu-item-assets";
import { RETAILER_PRODUCT_CATALOG } from "@/lib/discover-retailer-catalog";
import { LEGACY_DISCOVER_GROUP_IDS } from "@/lib/food-categories";
import { getDiscoverCategoryProducts } from "@/lib/discover-category-seeds";
import { normalizeOffImageUrl } from "@/lib/off-image-utils";
import { Image } from "expo-image";
import { Image as RNImage, InteractionManager } from "react-native";

let logosPrefetched = false;
let categoryImagesPrefetched = false;
const prefetchedChains = new Set<string>();
const prefetchedRetailers = new Set<string>();

function prefetchSources(sources: Parameters<typeof RNImage.resolveAssetSource>[0][]): void {
  // react-native-web has no resolveAssetSource; bundled assets are already local there.
  if (typeof RNImage.resolveAssetSource !== "function") return;
  for (const source of sources) {
    const resolved = RNImage.resolveAssetSource(source);
    if (resolved?.uri) {
      void Image.prefetch(resolved.uri).catch(() => {});
    }
  }
}

/** Fire small URL batches sequentially so we don't saturate the network pipeline. */
async function batchPrefetchUrls(urls: string[], batchSize = 8, delayMs = 800): Promise<void> {
  for (let i = 0; i < urls.length; i += batchSize) {
    void Image.prefetch(urls.slice(i, i + batchSize)).catch(() => {});
    if (i + batchSize < urls.length) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

/** Decode bundled Discover logos once so first paint is instant. */
export function prefetchDiscoverLocalAssets(): void {
  if (logosPrefetched) return;
  logosPrefetched = true;
  // Defer past the current interaction so the tab's initial render stays fast.
  InteractionManager.runAfterInteractions(() => {
    prefetchSources(getAllBundledLogoSources());
  });
}

/** Warm the image cache for one chain's menu (8 items) before the menu tab paints. */
export function prefetchChainMenuImages(chainId: string): void {
  if (!chainId || prefetchedChains.has(chainId)) return;
  prefetchedChains.add(chainId);
  InteractionManager.runAfterInteractions(() => {
    prefetchSources(getChainMenuItemImageSources(chainId));
  });
}

/** Prefetch a single menu item — call on row press before navigation. */
export function prefetchMenuItemImage(chainId: string, menuItemId: string): void {
  prefetchSources(getChainMenuItemImageSources(chainId, menuItemId));
}

/**
 * Warm the curated category product image cache in small batches so we don't
 * flood the network on first mount — critical for keeping physical device
 * image loads fast while real visible content is still downloading.
 */
export function prefetchAllCategoryImages(): void {
  if (categoryImagesPrefetched) return;
  categoryImagesPrefetched = true;

  const urls: string[] = [];
  for (const categoryId of Object.keys(LEGACY_DISCOVER_GROUP_IDS)) {
    for (const product of getDiscoverCategoryProducts(categoryId)) {
      const url = normalizeOffImageUrl(product.imageUrl);
      if (url) urls.push(url);
    }
  }

  if (urls.length === 0) return;

  // Wait for interactions to settle, then start prefetching almost
  // immediately — on a fresh install the cache is empty and every category
  // thumbnail needs a cold network fetch, so we can't afford to wait.
  InteractionManager.runAfterInteractions(() => {
    void batchPrefetchUrls(urls, 24, 150);
  });
}

/** Warm remote product thumbnails for a store before its profile opens. */
export function prefetchRetailerProductImages(retailerId: string): void {
  if (!retailerId || prefetchedRetailers.has(retailerId)) return;
  prefetchedRetailers.add(retailerId);

  const catalog = RETAILER_PRODUCT_CATALOG[retailerId];
  if (!catalog) return;

  const urls = Object.values(catalog)
    .map((e) => e.imageUrl)
    .filter((u): u is string => !!u);

  if (urls.length > 0) {
    InteractionManager.runAfterInteractions(() => {
      void batchPrefetchUrls(urls, 8, 400);
    });
  }
}
