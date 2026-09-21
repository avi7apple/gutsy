import { Image, type ImageSourcePropType } from "react-native";

/**
 * Central logo registry for brand reports, Discover stores, and restaurants.
 * Drop PNGs into the folders listed in assets/images/logos/README.md
 * (filename = id, e.g. costco.png), then register the require() below.
 */

const BRAND_REPORT_LOGOS: Record<string, ImageSourcePropType> = {
  "general-mills": require("@/assets/images/brand-logos/general-mills.png"),
  "kraft-heinz": require("@/assets/images/brand-logos/kraft-heinz.png"),
  "campbell-soup": require("@/assets/images/brand-logos/campbells.png"),
  "nestle-usa": require("@/assets/images/brand-logos/nestle.png"),
  pepsico: require("@/assets/images/brand-logos/pepsico.png"),
  "tyson-foods": require("@/assets/images/brand-logos/tyson.png"),
  "the-j-m-smucker": require("@/assets/images/brand-logos/smuckers.png"),
  "trader-joes": require("@/assets/images/brand-logos/trader-joes.png"),
  "fly-by-jing": require("@/assets/images/logos/brands/fly-by-jing.png"),
  "hometown-food-company": require("@/assets/images/logos/brands/hometown-food-company.png"),
  "straus-family-creamery": require("@/assets/images/logos/brands/straus-family-creamery.png"),
};

const STORE_LOGOS: Record<string, ImageSourcePropType> = {
  "trader-joes": require("@/assets/images/logos/stores/trader-joes.png"),
  costco: require("@/assets/images/logos/stores/costco.png"),
  "whole-foods": require("@/assets/images/logos/stores/whole-foods.png"),
  target: require("@/assets/images/logos/stores/target.png"),
  walmart: require("@/assets/images/logos/stores/walmart.png"),
  sprouts: require("@/assets/images/logos/stores/sprouts.png"),
  aldi: require("@/assets/images/logos/stores/aldi.png"),
  kroger: require("@/assets/images/logos/stores/kroger.png"),
};

const RESTAURANT_LOGOS: Record<string, ImageSourcePropType> = {
  chipotle: require("@/assets/images/logos/restaurants/chipotle.png"),
  starbucks: require("@/assets/images/logos/restaurants/starbucks.png"),
  subway: require("@/assets/images/logos/restaurants/subway.png"),
  "chick-fil-a": require("@/assets/images/logos/restaurants/chick-fil-a.png"),
  mcdonalds: require("@/assets/images/logos/restaurants/mcdonalds.png"),
  wendys: require("@/assets/images/logos/restaurants/wendys.png"),
  popeyes: require("@/assets/images/logos/restaurants/popeyes.png"),
  "in-n-out": require("@/assets/images/logos/restaurants/in-n-out.png"),
  "taco-bell": require("@/assets/images/logos/restaurants/taco-bell.png"),
  "five-guys": require("@/assets/images/logos/restaurants/five-guys.png"),
  dominos: require("@/assets/images/logos/restaurants/dominos.png"),
  "pizza-hut": require("@/assets/images/logos/restaurants/pizza-hut.png"),
  arbys: require("@/assets/images/logos/restaurants/arbys.png"),
  dunkin: require("@/assets/images/logos/restaurants/dunkin.png"),
  "burger-king": require("@/assets/images/logos/restaurants/burger-king.png"),
};

/** Matches each logo PNG canvas so letterboxing never shows a mismatched tint. */
const STORE_LOGO_BACKGROUNDS: Record<string, string> = {
  "trader-joes": "#FDF7EC",
  costco: "#FFFFFF",
  "whole-foods": "#FFFFFF",
  target: "#F8F9F9",
  walmart: "#FFFFFF",
  sprouts: "#FFFFFF",
  aldi: "#FFFFFF",
  kroger: "#FFFFFF",
};

const RESTAURANT_LOGO_BACKGROUNDS: Record<string, string> = {
  chipotle: "#FFFFFF",
  starbucks: "#FFFFFF",
  subway: "#FFFFFF",
  "chick-fil-a": "#FFFFFF",
  mcdonalds: "#FFFFFF",
  wendys: "#FFFFFF",
  popeyes: "#FFFFFF",
  "in-n-out": "#FFFFFF",
  "taco-bell": "#FFFFFF",
  "five-guys": "#FFFFFF",
  dominos: "#FFFFFF",
  "pizza-hut": "#FFFFFF",
  arbys: "#FFFFFF",
  dunkin: "#FFFFFF",
  "burger-king": "#FFFFFF",
};

const CATEGORY_IMAGES: Record<string, ImageSourcePropType> = {
  snacks: require("@/assets/images/logos/categories/snacks.png"),
  drinks: require("@/assets/images/logos/categories/drinks.png"),
  breakfast: require("@/assets/images/logos/categories/breakfast.png"),
  condiments: require("@/assets/images/logos/categories/condiments.png"),
};

/** Recall product photos for Home brand report cards (key = logoKey). */
const BRAND_REPORT_PRODUCT_IMAGES: Record<string, ImageSourcePropType> = {
  pepsico: require("@/assets/images/brand-products/pepsico.png"),
  "general-mills": require("@/assets/images/brand-products/general-mills.png"),
  "tyson-foods": require("@/assets/images/brand-products/tyson-foods.png"),
  "kraft-heinz": require("@/assets/images/brand-products/kraft-heinz.png"),
  "nestle-usa": require("@/assets/images/brand-products/nestle-usa.png"),
};

const BRAND_REPORT_ALIASES: Record<string, string> = {
  "general mills": "general-mills",
  "kraft heinz foods company": "kraft-heinz",
  "the kraft heinz company": "kraft-heinz",
  "kraft heinz": "kraft-heinz",
  "campbell soup company": "campbell-soup",
  "the campbell soup company": "campbell-soup",
  "campbell s": "campbell-soup",
  "nestle usa": "nestle-usa",
  "nestle usa inc": "nestle-usa",
  "pepsico inc": "pepsico",
  pepsico: "pepsico",
  "tyson foods inc": "tyson-foods",
  "tyson foods": "tyson-foods",
  "the j m smucker company": "the-j-m-smucker",
  "j m smucker": "the-j-m-smucker",
  "trader joes company": "trader-joes",
  "trader joe s": "trader-joes",
  "fly by jing": "fly-by-jing",
  "fly by jing inc": "fly-by-jing",
  "hometown food company": "hometown-food-company",
  "straus family creamery": "straus-family-creamery",
};

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

function resolveAlias(key: string, aliases: Record<string, string>): string {
  const normalized = normalizeKey(key);
  if (aliases[normalized]) return aliases[normalized];
  const spaced = key.toLowerCase().trim();
  if (aliases[spaced]) return aliases[spaced];
  return normalized;
}

export function getLogoInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function getBrandReportLogoSource(logoKey: string): ImageSourcePropType | null {
  const key = resolveAlias(logoKey, BRAND_REPORT_ALIASES);
  return BRAND_REPORT_LOGOS[key] ?? null;
}

export function hasBrandReportLogo(logoKey: string): boolean {
  return getBrandReportLogoSource(logoKey) != null;
}

export function getBrandReportProductImageSource(
  imageKey: string,
): ImageSourcePropType | null {
  const key = resolveAlias(imageKey, BRAND_REPORT_ALIASES);
  return BRAND_REPORT_PRODUCT_IMAGES[key] ?? null;
}

export function hasBrandReportProductImage(imageKey: string): boolean {
  return getBrandReportProductImageSource(imageKey) != null;
}

export function resolveBrandReportProductImageSource(report: {
  productImageUrl?: string;
  productImageKey?: string;
  logoKey?: string;
}): ImageSourcePropType | null {
  if (report.productImageUrl) {
    return { uri: report.productImageUrl };
  }

  const imageKey = report.productImageKey ?? report.logoKey;
  if (!imageKey) return null;
  return getBrandReportProductImageSource(imageKey);
}

export function resolveBrandReportProductImageUri(report: {
  productImageUrl?: string;
  productImageKey?: string;
  logoKey?: string;
}): string {
  if (report.productImageUrl) return report.productImageUrl;

  const local = resolveBrandReportProductImageSource({
    ...report,
    productImageUrl: undefined,
  });
  if (!local) return "";

  if (typeof local === "object" && "uri" in local && local.uri) {
    return local.uri;
  }

  const resolved = Image.resolveAssetSource(local);
  return resolved?.uri ?? "";
}

export function getStoreLogoSource(storeId: string): ImageSourcePropType | null {
  return STORE_LOGOS[storeId] ?? null;
}

export function getStoreLogoBackgroundColor(storeId: string): string {
  return STORE_LOGO_BACKGROUNDS[storeId] ?? "#FFFFFF";
}

export function getRestaurantLogoSource(chainId: string): ImageSourcePropType | null {
  return RESTAURANT_LOGOS[chainId] ?? null;
}

export function getRestaurantLogoBackgroundColor(chainId: string): string {
  return RESTAURANT_LOGO_BACKGROUNDS[chainId] ?? "#FFFFFF";
}

/** Store, restaurant, or brand logo for a Discover entity id. */
export function getDiscoverEntityLogoSource(entityId: string): ImageSourcePropType | null {
  return (
    getRestaurantLogoSource(entityId) ??
    getStoreLogoSource(entityId) ??
    getBrandReportLogoSource(entityId)
  );
}

/** Logo fallback for recalls/cases: prefer store/restaurant entity logo, then brand logo. */
export function resolveRecallLogoFallbackSource(input: {
  entityId?: string;
  logoKey?: string;
}): ImageSourcePropType | null {
  if (input.entityId) {
    const entityLogo = getDiscoverEntityLogoSource(input.entityId);
    if (entityLogo) return entityLogo;
  }
  if (input.logoKey) {
    return getBrandReportLogoSource(input.logoKey);
  }
  return null;
}

export function resolveRecallLogoFallbackBackground(entityId?: string): string {
  if (!entityId) return "#FFFFFF";
  return getDiscoverEntityLogoBackgroundColor(entityId);
}

export function getDiscoverEntityLogoBackgroundColor(entityId: string): string {
  if (getRestaurantLogoSource(entityId)) {
    return getRestaurantLogoBackgroundColor(entityId);
  }
  if (getStoreLogoSource(entityId)) {
    return getStoreLogoBackgroundColor(entityId);
  }
  return "#FFFFFF";
}

export function getCategoryImageSource(categoryId: string): ImageSourcePropType | null {
  return CATEGORY_IMAGES[categoryId] ?? null;
}

/** All bundled logo sources — used for startup prefetch. */
export function getAllBundledLogoSources(): ImageSourcePropType[] {
  return [
    ...Object.values(BRAND_REPORT_LOGOS),
    ...Object.values(STORE_LOGOS),
    ...Object.values(RESTAURANT_LOGOS),
    ...Object.values(CATEGORY_IMAGES),
    ...Object.values(BRAND_REPORT_PRODUCT_IMAGES),
  ];
}

/** @deprecated Use getBrandReportLogoSource */
export function getBrandLogoSource(logoKey: string): ImageSourcePropType | null {
  return getBrandReportLogoSource(logoKey);
}

/** @deprecated Use resolveAlias via getBrandReportLogoSource */
export function resolveLogoAssetKey(logoKey: string): string | null {
  const key = resolveAlias(logoKey, BRAND_REPORT_ALIASES);
  return BRAND_REPORT_LOGOS[key] ? key : null;
}
