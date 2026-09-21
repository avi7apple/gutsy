import {
  getAllAdditiveProfileNames,
  getRiskLevelLabel,
  lookupAdditiveProfile,
  type AdditiveRiskLevel,
} from "@/lib/additive-profiles";

export type DiscoverIngredient = {
  name: string;
  riskLevel: AdditiveRiskLevel;
  riskLabel: string;
  teaser: string;
  categoryTag?: string;
};

/** Curated display order for Home horizontal strip — each name must resolve in additive-profiles. */
const HOME_SPOTLIGHT_NAMES = [
  "Red 40",
  "High fructose corn syrup",
  "Aspartame",
  "BHA",
  "Partially hydrogenated oils",
  "Yellow 5/6",
  "Sucralose",
  "Carrageenan",
] as const;

const RISK_SORT: Record<AdditiveRiskLevel, number> = {
  high: 0,
  moderate: 1,
  low: 2,
};

function firstSentence(text: string): string {
  const match = text.match(/^[^.!?]+[.!?]?/);
  return match ? match[0].trim() : text.trim();
}

function buildIngredient(name: string): DiscoverIngredient | null {
  const profile = lookupAdditiveProfile(name);
  if (!profile) return null;
  return {
    name: profile.name,
    riskLevel: profile.riskLevel,
    riskLabel: getRiskLevelLabel(profile.riskLevel),
    teaser: firstSentence(profile.healthEffects),
    categoryTag: profile.commonIn.split(",")[0]?.trim(),
  };
}

function sortIngredients(items: DiscoverIngredient[]): DiscoverIngredient[] {
  return [...items].sort((a, b) => {
    const riskDiff = RISK_SORT[a.riskLevel] - RISK_SORT[b.riskLevel];
    if (riskDiff !== 0) return riskDiff;
    return a.name.localeCompare(b.name);
  });
}

let cachedHome: DiscoverIngredient[] | null = null;
let cachedGrid: DiscoverIngredient[] | null = null;

export function getHomeIngredientSpotlights(): DiscoverIngredient[] {
  if (cachedHome) return cachedHome;
  cachedHome = HOME_SPOTLIGHT_NAMES.map(buildIngredient).filter(
    (item): item is DiscoverIngredient => item !== null,
  );
  return cachedHome;
}

export function getDiscoverIngredientGrid(): DiscoverIngredient[] {
  if (cachedGrid) return cachedGrid;
  const items = getAllAdditiveProfileNames()
    .map(buildIngredient)
    .filter((item): item is DiscoverIngredient => {
      if (!item) return false;
      return item.riskLevel === "high" || item.riskLevel === "moderate";
    });
  cachedGrid = sortIngredients(items);
  return cachedGrid;
}

export function searchDiscoverIngredients(query: string): DiscoverIngredient[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];
  return getDiscoverIngredientGrid().filter((item) => {
    if (item.name.toLowerCase().includes(trimmed)) return true;
    if (item.teaser.toLowerCase().includes(trimmed)) return true;
    if (item.categoryTag?.toLowerCase().includes(trimmed)) return true;
    const profile = lookupAdditiveProfile(item.name);
    return profile?.aliases?.some((alias) => alias.toLowerCase().includes(trimmed)) ?? false;
  });
}
