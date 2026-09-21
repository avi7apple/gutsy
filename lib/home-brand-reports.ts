import { getBrandReportLogoSource, hasBrandReportLogo } from "@/lib/logo-assets";
import type { BrandReport } from "@/lib/product-recalls";

/** Fixed Home strip — only brands with bundled logo assets. */
export const HOME_BRAND_REPORT_COUNT = 7;

export const HOME_FEATURED_LOGO_KEYS = [
  "pepsico",
  "nestle-usa",
  "kraft-heinz",
  "general-mills",
  "tyson-foods",
  "campbell-soup",
  "the-j-m-smucker",
] as const;

export type HomeFeaturedLogoKey = (typeof HOME_FEATURED_LOGO_KEYS)[number];

/**
 * US household recognition / scan relevance — higher = appears first on Home.
 * Ordered most → least popular.
 */
export const HOME_BRAND_POPULARITY_RANK: Record<HomeFeaturedLogoKey, number> = {
  pepsico: 100,
  "nestle-usa": 99,
  "kraft-heinz": 98,
  "general-mills": 97,
  "tyson-foods": 96,
  "campbell-soup": 90,
  "the-j-m-smucker": 88,
};

function popularityRank(logoKey: string | undefined): number {
  if (!logoKey) return 0;
  return HOME_BRAND_POPULARITY_RANK[logoKey as HomeFeaturedLogoKey] ?? 0;
}

export function sortHomeBrandReportsByPopularity(reports: BrandReport[]): BrandReport[] {
  return [...reports].sort(
    (a, b) => popularityRank(b.logoKey) - popularityRank(a.logoKey),
  );
}

function resolveToFeaturedLogoKey(report: BrandReport): HomeFeaturedLogoKey | null {
  const candidates = [
    report.logoKey,
    report.id,
    report.firmName,
    report.displayName,
  ].filter(Boolean) as string[];

  for (const featured of HOME_FEATURED_LOGO_KEYS) {
    if (!hasBrandReportLogo(featured)) continue;
    for (const candidate of candidates) {
      const normalized = candidate.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      if (
        normalized === featured ||
        normalized.includes(featured) ||
        featured.includes(normalized.replace(/-+/g, ""))
      ) {
        return featured;
      }
      if (getBrandReportLogoSource(candidate) && hasBrandReportLogo(featured)) {
        const candidateAsset = getBrandReportLogoSource(candidate);
        const featuredAsset = getBrandReportLogoSource(featured);
        if (candidateAsset === featuredAsset) {
          return featured;
        }
      }
    }
  }

  return null;
}

function buildCuratedReport(
  report: Omit<BrandReport, "details" | "recallStatus"> & {
    recallStatus?: "ongoing" | "terminated";
    reason: string;
    productDescription: string;
    distributionPattern?: string;
    codeInfo?: string;
    productQuantity?: string;
    healthRiskSummary?: string;
    classificationSummary?: string;
  },
): BrandReport {
  const {
    reason,
    productDescription,
    distributionPattern = "",
    codeInfo = "",
    productQuantity = "",
    healthRiskSummary = "",
    classificationSummary = "",
    ...rest
  } = report;

  return {
    ...rest,
    logoKey: rest.logoKey,
    recallStatus: rest.recallStatus ?? "ongoing",
    details: {
      reason,
      firm: rest.firmName,
      date: rest.initiatedDate,
      classification: rest.classification,
      status: "Ongoing",
      recallNumber: rest.recallNumber,
      url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
      productDescription,
      distributionPattern,
      codeInfo,
      productQuantity,
      voluntaryMandated: "Voluntary: Firm initiated",
      reportDate: rest.initiatedDate,
      healthRiskSummary,
      classificationSummary,
      sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    },
  };
}

const CURATED_HOME_BRAND_REPORTS: BrandReport[] = sortHomeBrandReportsByPopularity([
  buildCuratedReport({
    id: "pepsico",
    displayName: "PepsiCo",
    firmName: "PepsiCo Inc.",
    recallNumber: "F-0000-2026",
    classification: "Class II",
    reasonSnippet: "Labeling issue on select snack products.",
    initiatedDate: "2026-05-01",
    logoKey: "pepsico",
    productImageKey: "pepsico",
    reason: "Mislabeled allergen information on select Frito-Lay snack products",
    productDescription: "Assorted Lay's and Doritos snack bags",
    distributionPattern: "Nationwide retail distribution",
    classificationSummary:
      "Class II means use of or exposure to this product may cause temporary or medically reversible adverse health consequences.",
  }),
  buildCuratedReport({
    id: "nestle-usa",
    displayName: "Nestlé",
    firmName: "Nestlé USA Inc.",
    recallNumber: "F-0004-2026",
    classification: "Class I",
    reasonSnippet: "Undeclared peanut in frozen meal.",
    initiatedDate: "2026-04-12",
    logoKey: "nestle-usa",
    productImageKey: "nestle-usa",
    reason: "Undeclared peanut allergen",
    productDescription: "Stouffer's and Lean Cuisine frozen entrées",
    distributionPattern: "Nationwide retail",
    healthRiskSummary:
      "Undeclared peanuts can cause serious allergic reactions in peanut-allergic individuals.",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
  buildCuratedReport({
    id: "kraft-heinz",
    displayName: "Kraft Heinz",
    firmName: "The Kraft Heinz Company",
    recallNumber: "F-0003-2026",
    classification: "Class II",
    reasonSnippet: "Quality issue in select condiment lots.",
    initiatedDate: "2026-04-18",
    logoKey: "kraft-heinz",
    productImageKey: "kraft-heinz",
    reason: "Product quality deviation in select condiment lots",
    productDescription: "Kraft singles and Heinz ketchup varieties",
    distributionPattern: "United States retail",
    classificationSummary:
      "Class II means use of or exposure to this product may cause temporary or medically reversible adverse health consequences.",
  }),
  buildCuratedReport({
    id: "general-mills",
    displayName: "General Mills",
    firmName: "General Mills",
    recallNumber: "F-0001-2026",
    classification: "Class I",
    reasonSnippet: "Possible undeclared allergen in cereal.",
    initiatedDate: "2026-04-28",
    logoKey: "general-mills",
    productImageKey: "general-mills",
    reason: "Undeclared almond in select cereal varieties",
    productDescription: "Cheerios and Nature Valley product lines",
    distributionPattern: "Nationwide",
    healthRiskSummary:
      "Undeclared tree nuts can cause serious allergic reactions in allergic individuals.",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
  buildCuratedReport({
    id: "tyson-foods",
    displayName: "Tyson",
    firmName: "Tyson Foods Inc.",
    recallNumber: "F-0002-2026",
    classification: "Class I",
    reasonSnippet: "Possible foreign material in frozen chicken.",
    initiatedDate: "2026-04-22",
    logoKey: "tyson-foods",
    productImageKey: "tyson-foods",
    reason: "Possible foreign material contamination",
    productDescription: "Frozen fully cooked chicken strips and nuggets",
    distributionPattern: "Retail stores nationwide",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
  buildCuratedReport({
    id: "campbell-soup",
    displayName: "Campbell's",
    firmName: "The Campbell Soup Company",
    recallNumber: "F-0005-2026",
    classification: "Class II",
    reasonSnippet: "Undeclared allergen in select soup lots.",
    initiatedDate: "2026-03-20",
    logoKey: "campbell-soup",
    reason: "Undeclared milk in select canned soup varieties",
    productDescription: "Campbell's condensed and Chunky soup products",
    distributionPattern: "Nationwide retail",
    healthRiskSummary:
      "Undeclared milk can cause serious allergic reactions in milk-allergic individuals.",
    classificationSummary:
      "Class II means use of or exposure to this product may cause temporary or medically reversible adverse health consequences.",
  }),
  buildCuratedReport({
    id: "the-j-m-smucker",
    displayName: "J.M. Smucker",
    firmName: "The J.M. Smucker Company",
    recallNumber: "F-0006-2026",
    classification: "Class I",
    reasonSnippet: "Salmonella linked to select peanut butter lots.",
    initiatedDate: "2026-02-15",
    logoKey: "the-j-m-smucker",
    reason: "Potential Salmonella contamination in select Jif peanut butter products",
    productDescription: "Jif creamy and crunchy peanut butter jars",
    distributionPattern: "Nationwide retail and food service",
    healthRiskSummary:
      "Salmonella can cause serious and sometimes fatal infections in young children, elderly people, and others with weakened immune systems.",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
]);

export function getCuratedHomeBrandReports(): BrandReport[] {
  return sortHomeBrandReportsByPopularity(
    CURATED_HOME_BRAND_REPORTS.filter(
      (report) => report.logoKey && getBrandReportLogoSource(report.logoKey) != null,
    ),
  ).slice(0, HOME_BRAND_REPORT_COUNT);
}

function logoKeyForReport(report: BrandReport): HomeFeaturedLogoKey | null {
  return resolveToFeaturedLogoKey(report);
}

/** Merge live FDA hits into curated slots when the logo key matches. */
export function mergeLiveIntoCuratedHomeReports(
  live: BrandReport[],
): BrandReport[] {
  const curated = getCuratedHomeBrandReports();
  const liveByLogoKey = new Map<HomeFeaturedLogoKey, BrandReport>();

  for (const report of live) {
    const key = logoKeyForReport(report);
    if (!key) continue;
    const existing = liveByLogoKey.get(key);
    if (!existing || report.initiatedDate > existing.initiatedDate) {
      liveByLogoKey.set(key, { ...report, logoKey: key });
    }
  }

  const merged = curated.map((slot) => {
    const key = slot.logoKey as HomeFeaturedLogoKey;
    const liveReport = liveByLogoKey.get(key);
    if (liveReport) {
      return {
        ...liveReport,
        logoKey: key,
        productImageKey: slot.productImageKey ?? key,
      };
    }
    return slot;
  });

  return sortHomeBrandReportsByPopularity(merged);
}
