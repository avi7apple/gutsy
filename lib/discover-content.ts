import {
  getAllDiscoverSubcategories,
  getDiscoverSubcategoryById,
  getLegacyDiscoverGroups,
  type DiscoverSubcategory,
} from "@/lib/food-categories";
import {
  DISCOVER_CHAINS,
  type DiscoverChainGuide,
  type DiscoverChainGuideItem,
} from "@/lib/discover-chains";

export type { DiscoverChainGuide, DiscoverChainGuideItem };
export type { DiscoverMenuItemPreview } from "@/lib/discover-menus";

export type DiscoverCategory = DiscoverSubcategory;

export type DiscoverRetailer = {
  id: string;
  title: string;
  subtitle: string;
  accentColor?: string;
  /** Short profile blurb for the retailer detail page */
  about?: string;
  /** Private-label lines shown in the profile hero */
  storeBrandNames?: string[];
  /** Open Food Facts search terms for store-brand / private-label products */
  searchTerms: string[];
  /** Validated UPC fallbacks when live search returns nothing */
  seedBarcodes: string[];
  /** When true, show only seedBarcodes in listed order (no live OFF search). */
  curatedOnly?: boolean;
  /** Product names to drop after lookup (e.g. bad OFF collisions). */
  excludedProductNames?: string[];
  featured?: boolean;
};

const RETAILERS: DiscoverRetailer[] = [
  {
    id: "trader-joes",
    title: "Trader Joe's",
    subtitle: "Fan favorites worth a closer look",
    accentColor: "#C41E3A",
    featured: true,
    about:
      "A specialty grocer built around private-label products and seasonal finds. Most shelf items carry the Trader Joe's brand rather than national labels.",
    storeBrandNames: ["Trader Joe's"],
    curatedOnly: true,
    searchTerms: [],
    seedBarcodes: [
      "00614207",
      "26073378",
      "00964289",
      "00806657",
      "00991421",
      "00785761",
      "00558600",
      "00592482",
      "00670104",
      "00745734",
      "00001526",
      "00133036",
      "00534413",
      "00265270",
      "00957328",
    ],
  },
  {
    id: "costco",
    title: "Costco",
    subtitle: "Kirkland and bulk staples",
    accentColor: "#E31837",
    featured: true,
    about:
      "Members-only warehouse club known for Kirkland Signature private label and bulk pantry staples sold in large formats.",
    storeBrandNames: ["Kirkland Signature"],
    curatedOnly: true,
    searchTerms: [],
    seedBarcodes: [
      "096619878673",
      "096619225798",
      "096619440498",
      "096619469598",
      "096619483556",
      "096619106806",
      "096619896639",
      "096619760961",
      "096619308293",
      "096619031955",
      "096619228027",
      "096619816927",
      "096619313945",
      "096619267965",
      "096619274802",
    ],
  },
  {
    id: "whole-foods",
    title: "Whole Foods",
    subtitle: "365 and store-brand picks",
    accentColor: "#00674b",
    featured: true,
    about:
      "Natural and organic grocer with the 365 by Whole Foods Market line plus prepared foods and national organic brands.",
    storeBrandNames: ["365 by Whole Foods Market"],
    curatedOnly: true,
    searchTerms: ["365 by Whole Foods Market", "365 Whole Foods Market", "365 Everyday Value"],
    seedBarcodes: [
      "099482465568",
      "099482454302",
      "099482405144",
      "099482504762",
      "099482479794",
      "099482439040",
      "099482471460",
      "099482519339",
      "099482469542",
      "099482447557",
      "099482452711",
      "099482406486",
      "099482473808",
    ],
  },
  {
    id: "target",
    title: "Target",
    subtitle: "Good & Gather and national brands",
    accentColor: "#CC0000",
    featured: true,
    about:
      "Big-box retailer with Good & Gather and Favorite Day house brands alongside mainstream national labels.",
    storeBrandNames: ["Good & Gather", "Favorite Day"],
    curatedOnly: true,
    searchTerms: ["Good & Gather", "Good & Gather Signature", "Favorite Day"],
    seedBarcodes: [
      "085239053409",
      "085239041475",
      "085239045893",
      "085239044865",
      "085239042687",
      "085239047330",
      "085239095546",
      "085239053898",
      "085239002100",
      "085239058404",
    ],
  },
  {
    id: "walmart",
    title: "Walmart",
    subtitle: "Great Value and everyday staples",
    accentColor: "#0071CE",
    featured: false,
    storeBrandNames: ["Great Value", "Marketside"],
    curatedOnly: true,
    searchTerms: ["Great Value", "Marketside", "Walmart"],
    seedBarcodes: [
      "078742040370",
      "078742088198",
      "078742127088",
      "078742369266",
      "078742365466",
      "078742373591",
      "078742072531",
      "194346196845",
      "078742228983",
      "078742000183",
      "078742033587",
      "078742007908",
      "078742366906",
      "078742254524",
    ],
  },
  {
    id: "sprouts",
    title: "Sprouts",
    subtitle: "Sprouts Farmers Market store-brand picks",
    accentColor: "#1B6B45",
    featured: false,
    about:
      "Natural and organic grocer with a broad Sprouts Farmers Market private-label line across dairy, snacks, pantry staples, and bakery.",
    storeBrandNames: ["Sprouts Farmers Market", "Sprouts"],
    curatedOnly: true,
    searchTerms: ["Sprouts Farmers Market", "Sprouts"],
    seedBarcodes: [
      "646670518218",
      "646670316609",
      "646670535345",
      "646670319198",
      "646670311062",
      "646670310270",
      "646670314742",
      "646670523946",
      "646670313998",
    ],
  },
  {
    id: "aldi",
    title: "Aldi",
    subtitle: "Simply Nature, Millville, and Aldi store-brand picks",
    accentColor: "#00529B",
    featured: false,
    about:
      "Discount grocer with strong private-label lines — Simply Nature for organic staples, Millville for breakfast, Clancy's for snacks, and Friendly Farms for dairy.",
    storeBrandNames: ["Simply Nature", "Millville", "Clancy's", "Friendly Farms"],
    curatedOnly: true,
    searchTerms: [
      "Simply Nature",
      "Millville",
      "Clancy's",
      "Friendly Farms",
      "Aldi",
    ],
    seedBarcodes: [
      "4099100253092",
      "4099100333985",
      "4099100013177",
      "4099100021608",
      "4099100207156",
      "4099100031065",
      "4099100112658",
      "4099100066692",
      "4099100066456",
      "4099100131901",
    ],
  },
  {
    id: "kroger",
    title: "Kroger",
    subtitle: "Simple Truth, Kroger, and Private Selection picks",
    accentColor: "#004C97",
    featured: false,
    about:
      "Kroger-family banners (Ralphs, Fred Meyer, Harris Teeter, and more) with Simple Truth organic staples, everyday Kroger brand items, and premium Private Selection pantry goods.",
    storeBrandNames: [
      "Simple Truth",
      "Simple Truth Organic",
      "Kroger",
      "Private Selection",
    ],
    curatedOnly: true,
    searchTerms: [
      "Simple Truth",
      "Simple Truth Organic",
      "Kroger",
      "Private Selection",
    ],
    excludedProductNames: [
      "fromage blanc nature",
      "fromage blanc 0%",
      "perly",
      "sidi ali",
    ],
    seedBarcodes: [
      "0011110141149",
      "0011110079305",
      "0011110119438",
      "0011110121189",
      "0011110029553",
      "0011110860057",
      "0011110904768",
      "0011110084804",
      "0011110867490",
      "0011110142061",
    ],
  },
];

const CHAINS: DiscoverChainGuide[] = DISCOVER_CHAINS;

export function getDiscoverCategories(): DiscoverCategory[] {
  return getLegacyDiscoverGroups();
}

export function getDiscoverRetailers(): DiscoverRetailer[] {
  return RETAILERS;
}

export function getDiscoverChains(): DiscoverChainGuide[] {
  return CHAINS;
}

const FEATURED_COUNT = 4;

export function getFeaturedRetailers(count = FEATURED_COUNT): DiscoverRetailer[] {
  const featured = RETAILERS.filter((r) => r.featured);
  if (featured.length >= count) return featured.slice(0, count);
  const rest = RETAILERS.filter((r) => !r.featured);
  return [...featured, ...rest].slice(0, count);
}

export function getFeaturedChains(count = FEATURED_COUNT): DiscoverChainGuide[] {
  const featured = CHAINS.filter((c) => c.featured);
  if (featured.length >= count) return featured.slice(0, count);
  const rest = CHAINS.filter((c) => !c.featured);
  return [...featured, ...rest].slice(0, count);
}

export function getCategoryById(id: string): DiscoverCategory | undefined {
  return getDiscoverSubcategoryById(id);
}

export function getRetailerById(id: string): DiscoverRetailer | undefined {
  return RETAILERS.find((r) => r.id === id);
}

export function getChainById(id: string): DiscoverChainGuide | undefined {
  return CHAINS.find((c) => c.id === id);
}
