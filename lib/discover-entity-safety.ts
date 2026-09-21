import { getFdaTermsForEntity } from "@/lib/discover-entity-recalls";
import { enrichBrandReportsWithProductImages } from "@/lib/recall-detail-params";
import { fetchBrandReportHistoryByFirmTerms, type BrandReport } from "@/lib/product-recalls";

export type DiscoverEntityRecallHistory = {
  /** Currently active (Ongoing) FDA recalls */
  activeRecalls: BrandReport[];
  /** Full published FDA recall history, newest first */
  recallHistory: BrandReport[];
  /** Terminated / closed recalls only */
  pastRecalls: BrandReport[];
  /**
   * False when this entity has no openFDA search terms mapped for it, so an
   * empty result means "we've never checked" rather than "verified clean" —
   * the UI must not present these the same way.
   */
  isTracked: boolean;
};

export async function fetchDiscoverEntityRecallHistory(
  entityId: string,
): Promise<DiscoverEntityRecallHistory> {
  const terms = getFdaTermsForEntity(entityId);
  if (terms.length === 0) {
    return { activeRecalls: [], recallHistory: [], pastRecalls: [], isTracked: false };
  }

  const recallHistory = await enrichBrandReportsWithProductImages(
    await fetchBrandReportHistoryByFirmTerms(terms),
  );
  const activeRecalls = recallHistory.filter((r) => r.recallStatus === "ongoing");
  const pastRecalls = recallHistory.filter((r) => r.recallStatus === "terminated");

  return { activeRecalls, recallHistory, pastRecalls, isTracked: true };
}
