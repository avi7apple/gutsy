import type { InstantProductFrame } from "@/types/scan";
import { findUsProductForPhoto, rankPhotoHits, searchPhotoHits, type PhotoMatch } from "@/lib/photo-match";
import { formatLinesForAi, rawTextQueries, RecentPackages, type TextLine } from "@/lib/photo-text";

/**
 * On-device Photo mode, after the phone has read the package's words:
 *   1. A package seen recently in this session → its match, no AI, no search.
 *   2. Otherwise the searches start from the raw words straight away, while a
 *      quick text model tidies the words into brand / name / flavor.
 *   3. The tidy reading ranks those early hits; only when none fits does it
 *      search again with the tidy words.
 * The match then goes through the barcode pipeline like any photo match.
 */

export type PackageTextMatch = {
  reading: InstantProductFrame;
  /** null when every search failed (network); `best: null` when nothing in the US fits. */
  match: PhotoMatch | null;
  source: "recent" | "early_search" | "search" | "not_a_product";
  aiMs: number;
  searchMs: number;
};

type Deps = {
  readText: (linesForAi: string) => Promise<InstantProductFrame>;
  searchHits: typeof searchPhotoHits;
  findMatch: typeof findUsProductForPhoto;
};

const defaultDeps: Deps = {
  // Loaded on first use: analyze-scan pulls in the whole scan stack.
  readText: async (linesForAi) => (await import("@/lib/analyze-scan")).readProductFromPackageText(linesForAi),
  searchHits: searchPhotoHits,
  findMatch: findUsProductForPhoto,
};

const recent = new RecentPackages<{ reading: InstantProductFrame; match: PhotoMatch }>();

/** Forget remembered packages (e.g. after "Not this product?" said one was wrong). */
export function forgetRecentPackages(): void {
  recent.clear();
}

export async function matchPackageText(lines: TextLine[], deps: Deps = defaultDeps): Promise<PackageTextMatch> {
  const remembered = recent.find(lines);
  if (remembered) return { ...remembered, source: "recent", aiMs: 0, searchMs: 0 };

  const started = Date.now();
  const early = deps.searchHits(rawTextQueries(lines)).catch(() => null);
  const reading = await deps.readText(formatLinesForAi(lines));
  const aiMs = Date.now() - started;
  if (!reading.is_product) {
    return { reading, match: { best: null, others: [] }, source: "not_a_product", aiMs, searchMs: 0 };
  }

  let match: PhotoMatch | null = null;
  let source: PackageTextMatch["source"] = "search";
  const hits = await early;
  if (hits && hits.length > 0) {
    const ranked = rankPhotoHits(reading, hits);
    if (ranked.best) {
      match = ranked;
      source = "early_search";
    }
  }
  if (!match) {
    try {
      match = await deps.findMatch(reading);
    } catch {
      match = null;
    }
  }
  const searchMs = Date.now() - started - aiMs;
  if (match?.best) recent.remember(lines, { reading, match });
  return { reading, match, source, aiMs, searchMs };
}
