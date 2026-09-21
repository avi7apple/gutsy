/**
 * Curated fallback brand reports for Home when openFDA is unavailable.
 * Refresh quarterly — verify recall numbers on FDA.gov.
 */

import { selectFamousBrandReports } from "@/lib/brand-fame";
import type { BrandReport } from "@/lib/product-recalls";

function buildFallbackReport(
  report: Omit<BrandReport, "details" | "recallStatus"> & {
    recallStatus?: "ongoing" | "terminated";
    reason: string;
    productDescription: string;
    distributionPattern?: string;
    codeInfo?: string;
    productQuantity?: string;
    voluntaryMandated?: string;
    reportDate?: string;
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
    voluntaryMandated = "Voluntary: Firm initiated",
    reportDate = report.initiatedDate,
    healthRiskSummary = "",
    classificationSummary = "",
    ...rest
  } = report;

  return {
    ...rest,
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
      voluntaryMandated,
      reportDate,
      healthRiskSummary,
      classificationSummary,
      sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    },
  };
}

const FALLBACK_REPORTS: BrandReport[] = [
  buildFallbackReport({
    id: "hometown-food-company",
    displayName: "Birch Benders",
    firmName: "Hometown Food Company",
    recallNumber: "H-0903-2026",
    classification: "Class I",
    reasonSnippet: "Undeclared egg.",
    initiatedDate: "2026-05-20",
    logoKey: "hometown-food-company",
    reason: "Undeclared egg",
    productDescription:
      "Birch Benders Sweet Potato Pancake and Waffle Mix 12oz bag",
    distributionPattern: "AZ CA CO CT FL GA IA IL IN KY MD NH NJ NV NY OR PA TX WA WI",
    codeInfo: "Lot 5 265 Best if Used By MAR 24 2027",
    productQuantity: "5,340 Cases",
    healthRiskSummary:
      "Undeclared egg can cause serious allergic reactions in egg-allergic individuals.",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
  buildFallbackReport({
    id: "wilco-peanut-co",
    displayName: "Wilco Peanut",
    firmName: "Wilco Peanut Co",
    recallNumber: "H-0906-2026",
    classification: "Class I",
    reasonSnippet: "Undeclared tree nut allergen.",
    initiatedDate: "2026-05-18",
    logoKey: "wilco-peanut-co",
    reason: "Undeclared Tree Nut Allergen",
    productDescription: "Raw Shelled Peanuts (Runner Type)",
    distributionPattern: "Texas, California, Illinois, and New York",
    healthRiskSummary:
      "Tree nuts are major food allergens. Exposure can cause severe allergic reactions.",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
  buildFallbackReport({
    id: "iq-produce-llc",
    displayName: "IQ Produce",
    firmName: "IQ PRODUCE, LLC",
    recallNumber: "H-0898-2026",
    classification: "Class I",
    reasonSnippet: "Listeria found in enoki mushroom samples.",
    initiatedDate: "2026-05-14",
    logoKey: "iq-produce-llc",
    reason:
      "Imported Enoki Mushrooms samples tested positive for Listeria Monocytogenes.",
    productDescription: "Enoki Mushroom, Net Weight 150g; Product of Korea",
    distributionPattern: "Distributed to California customers.",
    codeInfo: "Lot UI775",
    healthRiskSummary:
      "Listeria can cause serious and sometimes fatal infections in vulnerable populations.",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
  buildFallbackReport({
    id: "terra-medi-llc",
    displayName: "Terra Medi",
    firmName: "Terra Medi LLC",
    recallNumber: "H-0899-2026",
    classification: "Class I",
    reasonSnippet: "Un-eviscerated fish may be contaminated with Clostridium.",
    initiatedDate: "2026-05-13",
    logoKey: "terra-medi-llc",
    reason: "Un-eviscerated fish may be contaminated with clostridium botulinum",
    productDescription: "Salted and dried fish products",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
  buildFallbackReport({
    id: "straus-family-creamery",
    displayName: "Straus Family Creamery",
    firmName: "Straus Family Creamery",
    recallNumber: "H-0895-2026",
    classification: "Class II",
    reasonSnippet: "Potential metal foreign object contamination.",
    initiatedDate: "2026-05-10",
    logoKey: "straus-family-creamery",
    reason: "Potential contamination with foreign objects (metal)",
    productDescription: "Straus Family Creamery organic dairy products",
    classificationSummary:
      "Class II means use of or exposure to this product may cause temporary or medically reversible adverse health consequences.",
  }),
  buildFallbackReport({
    id: "fly-by-jing",
    displayName: "Fly By Jing",
    firmName: "Fly By Jing Inc.",
    recallNumber: "H-0854-2026",
    classification: "Class I",
    reasonSnippet: "Possible undeclared sesame from cross-contamination.",
    initiatedDate: "2026-04-15",
    logoKey: "fly-by-jing",
    reason: "Possible cross-contamination resulting in undeclared sesame",
    productDescription: "Fly By Jing Sichuan Chili Crisp and related sauces",
    healthRiskSummary:
      "Undeclared sesame can cause serious allergic reactions in sesame-allergic individuals.",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
  buildFallbackReport({
    id: "j-and-j-bunting",
    displayName: "J & J Bunting",
    firmName: "J and J Bunting, Inc",
    recallNumber: "H-0914-2026",
    classification: "Class I",
    reasonSnippet: "Sesame seeds mislabeled as curry powder.",
    initiatedDate: "2026-05-22",
    logoKey: "j-and-j-bunting",
    reason: "Sesame Seeds White were labeled as Curry Powder Sweet",
    productDescription: "Curry Powder Sweet spice products",
    healthRiskSummary:
      "Undeclared sesame can cause serious allergic reactions in sesame-allergic individuals.",
    classificationSummary:
      "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  }),
];

export function getFallbackBrandReports(limit = 7): BrandReport[] {
  return selectFamousBrandReports(FALLBACK_REPORTS, limit);
}
