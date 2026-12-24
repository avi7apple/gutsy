import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import {
  DISCOVER_AISLES,
  chooseComparator,
  chooseForYou,
  choosePickOfWeek,
  everydayComparators,
  getAisle,
  getAisleProducts,
  getAllAisleProducts,
  rankByScore,
  weekNumber,
  type AisleId,
  type DiscoverAisle,
  type ForYouPick,
  type ForYouProfile,
  type Ranked,
} from "@/lib/discover-shelves";
import { getCachedCanonicalProduct, hydrateCanonicalProducts, scoreCanonicalProduct } from "@/lib/canonical-product";
import { useCanonicalScores } from "@/lib/hooks/use-canonical-scores";
import { useTriedBarcodes } from "@/lib/hooks/use-discover-personal";
import { getOnboardingProfile, subscribeOnboardingAnswers } from "@/lib/onboarding-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";

/** Every barcode Discover can show: all aisle products plus the everyday products picks are compared with. */
function allShelfBarcodes(): string[] {
  const out = new Set<string>();
  for (const p of getAllAisleProducts()) out.add(p.barcode);
  for (const aisle of DISCOVER_AISLES) {
    for (const leaf of aisle.leaves) for (const p of everydayComparators(leaf)) out.add(p.barcode);
  }
  return [...out];
}

let barcodes: string[] | null = null;

const WARM_AT_ONCE = 4;
const WARM_PAUSE_MS = 20;
let warmed = false;

/** Work out Discover's scores a few at a time while Home is open, so the tab opens without a wait. */
export async function warmDiscoverScores(): Promise<void> {
  if (warmed) return;
  warmed = true;
  const [profile] = await Promise.all([getOnboardingProfile().catch(() => null), hydrateCanonicalProducts()]);
  barcodes ??= allShelfBarcodes();
  for (let i = 0; i < barcodes.length; i += WARM_AT_ONCE) {
    for (const barcode of barcodes.slice(i, i + WARM_AT_ONCE)) {
      const product = getCachedCanonicalProduct(barcode);
      if (product) scoreCanonicalProduct(product, profile);
    }
    await new Promise((resolve) => setTimeout(resolve, WARM_PAUSE_MS));
  }
}

export type RankedRow = Ranked & { rank: number; tried: boolean };

export type AisleShelf = {
  aisle: DiscoverAisle;
  pick: Ranked | null;
  comparator: Ranked | null;
  /** Full ranking with true ranks (the pick included). */
  ranked: RankedRow[];
};

/** Score, ranking and personal context behind the Discover tab and the shelf list screen. */
export function useDiscoverShelves() {
  if (!barcodes) barcodes = allShelfBarcodes();
  const computed = useCanonicalScores(barcodes);
  const tried = useTriedBarcodes();
  const [profile, setProfile] = useState<ForYouProfile | null>(null);
  const [week, setWeek] = useState(() => weekNumber());

  // The pick turns over at local Monday 00:00. Tabs stay mounted for days, so
  // re-check the week whenever the screen regains focus or the app foregrounds.
  const refreshWeek = useCallback(() => setWeek(weekNumber()), []);
  useFocusEffect(refreshWeek);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshWeek();
    });
    return () => sub.remove();
  }, [refreshWeek]);

  useEffect(() => {
    let cancelled = false;
    const read = () =>
      void getOnboardingProfile()
        .catch(() => null)
        .then((p) => {
          if (!cancelled) setProfile({ goal: p?.goal ?? null, trigger: p?.trigger ?? null, answers: p });
        });
    read();
    const stop = subscribeOnboardingAnswers(read);
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  const scores = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [barcode, s] of Object.entries(computed)) {
      if (typeof s?.gut_score === "number") out[barcode] = Math.round(s.gut_score);
    }
    return out;
  }, [computed]);

  const ready = profile !== null && Object.keys(scores).length > 0;

  const isTried = useMemo(() => (barcode: string) => tried.has(canonicalBarcodeKey(barcode) || barcode), [tried]);

  const forYou = useMemo<ForYouPick[]>(
    () => (ready ? chooseForYou(getAllAisleProducts(), scores, profile!, tried, 20) : []),
    [ready, scores, profile, tried],
  );

  const shelfFor = useMemo(
    () =>
      (id: AisleId): AisleShelf | null => {
        const aisle = getAisle(id);
        if (!aisle || !ready) return null;
        const ranked = rankByScore(getAisleProducts(aisle), scores);
        const pick = choosePickOfWeek(ranked, week);
        const comparator = pick ? chooseComparator(pick, everydayComparators(pick.product.leaf), scores) : null;
        return {
          aisle,
          pick,
          comparator,
          ranked: ranked.map((r, i) => ({
            ...r,
            rank: i + 1,
            tried: isTried(r.product.barcode),
          })),
        };
      },
    [ready, scores, week, isTried],
  );

  return { ready, forYou, shelfFor, isTried, profile };
}
