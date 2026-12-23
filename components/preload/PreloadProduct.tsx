/**
 * Put one inside a product card (any spot, it takes no space) and the product it
 * links to is loaded before it's tapped: everything once the card is on screen, the
 * product data and photo when it's just below. Works in lists, scroll views and
 * sideways rows alike, because it looks at where the card really is.
 *
 * One timer serves every card. Cards on a page that isn't in front don't count.
 */
import { getPrimedPaidAccess } from "@/lib/paid-access-cache";
import { isPreloaded, preloadInView, type PreloadTarget } from "@/lib/preload";
import { warmUpConnections } from "@/lib/product-lookup";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useRef } from "react";
import { AppState, Dimensions, StyleSheet, View } from "react-native";

const LOOK_EVERY_MS = 350;
const REPEAT_MS = 10_000;
/** "Just below": about five rows. */
const BELOW_SHARE = 0.55;

type Card = { view: View; target: PreloadTarget; seenOnScreen: boolean };
type Spot = { card: Card; x: number; y: number };

const cards = new Set<Card>();
let timer: ReturnType<typeof setInterval> | null = null;
let lastSent = "";
let lastSentAt = 0;
let looking = false;

/** A card being removed may never answer: count it as off screen. */
const where = (card: Card): Promise<Spot> =>
  new Promise((resolve) => {
    const giveUp = setTimeout(() => resolve({ card, x: -9_999, y: -9_999 }), 300);
    card.view.measureInWindow((x, y) => {
      clearTimeout(giveUp);
      resolve({ card, x, y });
    });
  });

async function look(): Promise<void> {
  // Product pages are for paying users; don't load what can't be opened.
  if (looking || AppState.currentState !== "active" || getPrimedPaidAccess() !== true) return;
  looking = true;
  try {
    const { width, height } = Dimensions.get("window");
    const pending = [...cards].filter((c) => !isPreloaded(c.target));
    const spots = await Promise.all(pending.map(where));
    spots.sort((a, b) => a.y - b.y || a.x - b.x);

    const onScreen: PreloadTarget[] = [];
    const justBelow: PreloadTarget[] = [];
    for (const { card, x, y } of spots) {
      const inRow = x > -40 && x < width;
      const visible = inRow && y > -40 && y < height;
      // Two looks in a row, so cards flying past in a fast scroll are skipped.
      if (visible && card.seenOnScreen) onScreen.push(card.target);
      else if (visible || (y >= 0 && y < height * (1 + BELOW_SHARE) && x > -40 && x < width * 2)) justBelow.push(card.target);
      card.seenOnScreen = visible;
    }
    const sent = `${onScreen.map((t) => t.id).join()}|${justBelow.map((t) => t.id).join()}`;
    // Same cards as last time: only repeat now and then, so failed ones get another go.
    if (sent === lastSent && Date.now() - lastSentAt < REPEAT_MS) return;
    lastSent = sent;
    lastSentAt = Date.now();
    await preloadInView(onScreen, justBelow);
  } finally {
    looking = false;
  }
}

function add(card: Card): () => void {
  cards.add(card);
  if (!timer) {
    timer = setInterval(() => void look(), LOOK_EVERY_MS);
    // Opening a connection takes longer than most answers: have them open before the first tap.
    if (getPrimedPaidAccess() === true) warmUpConnections();
  }
  return () => {
    cards.delete(card);
    if (cards.size > 0) return;
    if (timer) clearInterval(timer);
    timer = null;
    lastSent = "";
    // Left the page: drop whatever hasn't started.
    void preloadInView([], []);
  };
}

type Props = {
  barcode?: string | null;
  /** For cards that open a scan saved in History. */
  scanId?: string;
  /** The name and brand in the card's link, when it carries them. */
  curatedName?: string;
  curatedBrand?: string;
  /** False on swap cards. */
  swaps?: boolean;
};

export function PreloadProduct({ barcode, scanId, curatedName, curatedBrand, swaps = true }: Props) {
  const ref = useRef<View>(null);
  useFocusEffect(
    useCallback(() => {
      const view = ref.current;
      if (!view || (!barcode && !scanId)) return;
      const target: PreloadTarget = scanId
        ? { id: `s:${scanId}`, scanId, swaps }
        : {
            id: `p:${barcode}`,
            barcode: barcode!,
            curated: curatedName?.trim() ? { name: curatedName, brand: curatedBrand ?? "" } : null,
            swaps,
          };
      return add({ view, target, seenOnScreen: false });
    }, [barcode, scanId, curatedName, curatedBrand, swaps]),
  );
  if (!barcode && !scanId) return null;
  return <View ref={ref} collapsable={false} pointerEvents="none" style={styles.spot} />;
}

const styles = StyleSheet.create({
  spot: { position: "absolute", top: 0, left: 0, width: 1, height: 1 },
});
