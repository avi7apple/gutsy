import { getFdaTermsForEntity } from "@/lib/discover-entity-recalls";
import { enrichBrandReportsWithProductImages } from "@/lib/recall-detail-params";
import { fetchBrandReportHistoryByFirmTermsOrThrow, type BrandReport } from "@/lib/product-recalls";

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
  /**
   * True when this entity IS tracked but the FDA recall request itself
   * failed (network/API error/missing key) — an empty result then means
   * "we couldn't check right now", not "verified clean". The UI must not
   * present this the same way as a genuine clean result.
   */
  checkFailed: boolean;
};

export async function fetchDiscoverEntityRecallHistory(
  entityId: string,
): Promise<DiscoverEntityRecallHistory> {
  const terms = getFdaTermsForEntity(entityId);
  if (terms.length === 0) {
    return {
      activeRecalls: [],
      recallHistory: [],
      pastRecalls: [],
      isTracked: false,
      checkFailed: false,
    };
  }

  try {
    const recallHistory = await enrichBrandReportsWithProductImages(
      await fetchBrandReportHistoryByFirmTermsOrThrow(terms),
    );
    const activeRecalls = recallHistory.filter((r) => r.recallStatus === "ongoing");
    const pastRecalls = recallHistory.filter((r) => r.recallStatus === "terminated");

    return { activeRecalls, recallHistory, pastRecalls, isTracked: true, checkFailed: false };
  } catch (error) {
    console.warn(
      `[discover-entity-safety] FDA recall check failed for entity "${entityId}":`,
      error,
    );
    return {
      activeRecalls: [],
      recallHistory: [],
      pastRecalls: [],
      isTracked: true,
      checkFailed: true,
    };
  }
}
