import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { Fonts } from "@/constants/theme";
import type { ShareModel, ShareStyle } from "@/lib/haul/share-model";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { getScoreTierKey, SCORE_TIER_INK } from "@/lib/scan-result/score-tiers";
import Svg, { Polygon, Rect } from "react-native-svg";

/** 9:16, sized for stories. Captured to PNG by react-native-view-shot. */
export const SHARE_CARD_WIDTH = 360;
export const SHARE_CARD_HEIGHT = 640;

const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" });
const PAPER = "#FFFDF6";
const INK = "#2B2B2B";
const FADED = "#7A7562";
const RULE = "#CFCAB8";
const DEEP = "#1F3A26";
const LIME = "#B7E08F";
const GREEN = "#3B6D11";
const RECEIPT_WIDTH = 264;
const LEADER_DOTS = ".".repeat(60);

function formatStamp(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toUpperCase().replace(",", "");
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${date} · ${time}`;
}

function ZigZag({ width, flip }: { width: number; flip?: boolean }) {
  const teeth = Math.round(width / 12);
  const step = width / teeth;
  const pts: string[] = [flip ? "0,10" : "0,0"];
  for (let i = 0; i < teeth; i++) {
    pts.push(`${i * step + step / 2},${flip ? 0 : 10}`, `${(i + 1) * step},${flip ? 10 : 0}`);
  }
  return (
    <Svg width={width} height={10}>
      <Polygon points={pts.join(" ")} fill={PAPER} />
    </Svg>
  );
}

/** Decorative barcode, stable per haul. */
function Barcode({ seed, width = 200, height = 34 }: { seed: string; width?: number; height?: number }) {
  const bars = useMemo(() => {
    let h = 2166136261;
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const next = () => {
      h ^= h << 13;
      h ^= h >>> 17;
      h ^= h << 5;
      return (h >>> 0) / 4294967296;
    };
    const out: { x: number; w: number }[] = [];
    let x = 0;
    while (x < width - 4) {
      const w = [1, 1, 2, 2, 3, 4][Math.floor(next() * 6)];
      out.push({ x, w });
      x += w + [1, 2, 2, 3][Math.floor(next() * 4)];
    }
    return out;
  }, [seed, width]);
  return (
    <Svg width={width} height={height}>
      {bars.map((b) => (
        <Rect key={b.x} x={b.x} y={0} width={b.w} height={height} fill="#1F1F1F" />
      ))}
    </Svg>
  );
}

function scoreInk(score: number): string {
  const key = getScoreTierKey(score);
  return key === "great" || key === "good" ? GREEN : SCORE_TIER_INK[key];
}

/** The printed receipt shared by the Receipt and Forest cards. */
function Receipt({ model, showItemScores, tilt }: { model: ShareModel; showItemScores: boolean; tilt: string }) {
  const stamp = model.personalBest
    ? ["PERSONAL", "BEST"]
    : model.trend !== null && model.trend > 0
      ? [`+${model.trend}`, "VS LAST"]
      : null;

  return (
    <View style={[styles.receipt, { transform: [{ rotate: tilt }] }]}>
      <ZigZag width={RECEIPT_WIDTH} flip />
      <View style={styles.paper}>
        <View style={styles.center}>
          <Text style={styles.wordmark}>gutsy</Text>
          <Text style={styles.meta}>CART RECEIPT · TRIP #{model.tripNumber}</Text>
          <Text style={styles.meta}>{formatStamp(model.createdAt)}</Text>
          <Text style={styles.meta}>CASHIER: YOUR GUT</Text>
        </View>

        {showItemScores && model.lines.length > 0 ? (
          <>
            <View style={styles.dash} />
            <View style={styles.lines}>
              {model.lines.map((line) => (
                <View key={line.id} style={styles.line}>
                  <Text style={styles.lineName} numberOfLines={1}>
                    {line.name}
                  </Text>
                  <Text style={styles.leader} numberOfLines={1} ellipsizeMode="clip">
                    {LEADER_DOTS}
                  </Text>
                  <Text style={[styles.lineScore, { color: scoreInk(line.score) }]}>{line.score}</Text>
                </View>
              ))}
              {model.moreCount > 0 ? (
                <Text style={[styles.lineName, { color: FADED }]}>
                  + {model.moreCount} more item{model.moreCount === 1 ? "" : "s"}
                </Text>
              ) : null}
            </View>
          </>
        ) : null}

        <View style={styles.dash} />
        <View style={styles.kvs}>
          <KV label="ITEMS" value={String(model.itemCount)} />
          {model.swapCount > 0 ? (
            <KV label="SWAPS MADE" value={`${model.swapCount} (+${model.swapGain})`} good />
          ) : null}
          {model.trend !== null && model.trend !== 0 ? (
            <KV label="VS LAST TRIP" value={`${model.trend > 0 ? "+" : ""}${model.trend}`} good={model.trend > 0} />
          ) : null}
        </View>

        <View style={styles.dash} />
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>{"CART\nSCORE"}</Text>
          {stamp ? (
            <View style={styles.stamp}>
              <Text style={styles.stampText}>{stamp[0]}</Text>
              <Text style={styles.stampText}>{stamp[1]}</Text>
            </View>
          ) : null}
          <View style={styles.totalValue}>
            <Text style={styles.totalNumber}>{model.cartScore ?? "--"}</Text>
            <Text style={styles.totalOutOf}>/100</Text>
          </View>
        </View>

        <View style={styles.dash} />
        <View style={[styles.center, { gap: 5, paddingTop: 2 }]}>
          <Barcode seed={model.haulId} />
          <Text style={styles.barcodeText}>*SHOP CLEAN*</Text>
          <Text style={styles.thanks}>THANK YOU FOR FEEDING YOUR GUT</Text>
        </View>
      </View>
      <ZigZag width={RECEIPT_WIDTH} />
    </View>
  );
}

function KV({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvText}>{label}</Text>
      <Text style={[styles.kvText, good && { color: GREEN, fontWeight: "700" }]}>{value}</Text>
    </View>
  );
}

function ChallengePill({ score, dark }: { score: number | null; dark?: boolean }) {
  return (
    <View style={[styles.pill, { backgroundColor: dark ? DEEP : LIME }]}>
      <Text style={[styles.pillText, { color: dark ? "#FFFFFF" : DEEP }]}>
        {score !== null ? `Can you beat my ${score}?` : "Shop with me on Gutsy"}
      </Text>
      <Text style={[styles.pillUrl, { color: dark ? LIME : DEEP }]}>gutsyai.co</Text>
    </View>
  );
}

export function ReceiptShareCard({ model, showItemScores }: { model: ShareModel; showItemScores: boolean }) {
  return (
    <View style={[styles.card, { backgroundColor: "#EFE6D2", justifyContent: "center", gap: 16 }]}>
      <Receipt model={model} showItemScores={showItemScores} tilt="-2deg" />
      <ChallengePill score={model.cartScore} dark />
    </View>
  );
}

export function ForestShareCard({ model, showItemScores }: { model: ShareModel; showItemScores: boolean }) {
  return (
    <View style={[styles.card, { backgroundColor: DEEP, paddingTop: 34 }]}>
      <View style={styles.ring} />
      <Text style={styles.kicker}>MY CART THIS WEEK</Text>
      <Text style={styles.forestHeadline}>{model.headline}</Text>
      <View style={{ transform: [{ scale: 0.86 }], marginTop: -18 }}>
        <Receipt model={model} showItemScores={showItemScores} tilt="2deg" />
      </View>
      <View style={styles.bottomPill}>
        <ChallengePill score={model.cartScore} />
      </View>
    </View>
  );
}

function Polaroid({
  product,
  tint,
  crossed,
  tilt,
  size,
  onImageLoad,
}: {
  product: { name: string; brand: string | null; score: number; barcode?: string | null };
  tint: string;
  crossed?: boolean;
  tilt: string;
  size: number;
  onImageLoad?: () => void;
}) {
  const label = product.brand || product.name;
  return (
    <View style={[styles.polaroid, { width: size + 16, transform: [{ rotate: tilt }] }]}>
      <View style={[styles.polaroidPhoto, { height: size, backgroundColor: tint }]}>
        <DiscoverProductThumbnail
          barcode={product.barcode ?? ""}
          name={product.name}
          brand={product.brand ?? undefined}
          style={styles.polaroidImage}
          recyclingKey={`share-${product.barcode ?? product.name}`}
          onLoad={onImageLoad}
        />
        {crossed ? <View style={styles.cross} /> : null}
      </View>
      <View style={styles.polaroidFoot}>
        <Text style={[styles.polaroidName, crossed && styles.crossedName]} numberOfLines={1}>
          {label}
        </Text>
        <Text
          style={[
            styles.polaroidScore,
            crossed ? { color: "#791F1F", backgroundColor: "#FCEBEB" } : { color: "#27500A", backgroundColor: "#EAF3DE" },
          ]}
        >
          {product.score}
        </Text>
      </View>
    </View>
  );
}

export function SwapShareCard({ model, onImageLoad }: { model: ShareModel; onImageLoad?: () => void }) {
  const swap = model.bestSwap;
  if (!swap) return <ReceiptShareCard model={model} showItemScores />;
  const toLabel = swap.to.brand || swap.to.name;
  return (
    <View style={[styles.card, { backgroundColor: "#F3EEE2", paddingTop: 34, paddingHorizontal: 22, paddingBottom: 22 }]}>
      <Text style={[styles.kicker, { color: FADED }]}>SWAP OF THE DAY</Text>
      <Text style={styles.swapHeadline} numberOfLines={2}>
        {`Same craving.\nSwitched to ${toLabel}.`}
      </Text>

      <View style={styles.polaroids}>
        <View style={{ position: "absolute", left: 4, top: 18 }}>
          <Polaroid product={swap.from} tint="#FCEBEB" crossed tilt="-6deg" size={134} onImageLoad={onImageLoad} />
        </View>
        <View style={{ position: "absolute", right: 4, top: 40 }}>
          <Polaroid product={swap.to} tint="#EAF3DE" tilt="4deg" size={142} onImageLoad={onImageLoad} />
        </View>
        <View style={styles.swapArrow}>
          <Ionicons name="arrow-forward" size={20} color={LIME} />
        </View>
      </View>

      <View style={styles.gainRow}>
        <Text style={styles.gainNumber}>+{swap.gain}</Text>
        <Text style={styles.gainLabel}>points</Text>
      </View>

      <View style={styles.scoreStrip}>
        <View>
          <Text style={styles.stripLabel}>MY CART SCORE</Text>
          {model.trend !== null && model.trend !== 0 ? (
            <Text style={[styles.stripTrend, { color: model.trend > 0 ? GREEN : "#B26A00" }]}>
              {model.trend > 0 ? "+" : ""}
              {model.trend} vs last trip
            </Text>
          ) : null}
        </View>
        <View style={styles.totalValue}>
          <Text style={[styles.totalNumber, { fontSize: 30, lineHeight: 34 }]}>{model.cartScore ?? "--"}</Text>
          <Text style={styles.totalOutOf}>/100</Text>
        </View>
      </View>
      <View style={[styles.pill, { backgroundColor: DEEP, marginTop: 10, alignSelf: "center" }]}>
        <Text style={[styles.pillText, { color: "#FFFFFF" }]}>Find your swap</Text>
        <Text style={[styles.pillUrl, { color: LIME }]}>gutsyai.co</Text>
      </View>
    </View>
  );
}

export function ShareCard({
  style,
  model,
  showItemScores,
  onImageLoad,
}: {
  style: ShareStyle;
  model: ShareModel;
  showItemScores: boolean;
  /** Swap card only: called as each product photo draws. */
  onImageLoad?: () => void;
}) {
  if (style === "forest") return <ForestShareCard model={model} showItemScores={showItemScores} />;
  if (style === "swap") return <SwapShareCard model={model} onImageLoad={onImageLoad} />;
  return <ReceiptShareCard model={model} showItemScores={showItemScores} />;
}

const styles = StyleSheet.create({
  card: { width: SHARE_CARD_WIDTH, height: SHARE_CARD_HEIGHT, alignItems: "center", overflow: "hidden" },
  receipt: {
    width: RECEIPT_WIDTH,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 14 },
  },
  paper: { backgroundColor: PAPER, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16, gap: 9 },
  center: { alignItems: "center" },
  wordmark: { fontFamily: Fonts.pageTitle, fontSize: 20, letterSpacing: -0.4, color: DEEP },
  meta: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 1.2, color: FADED, marginTop: 2 },
  dash: { height: 1, borderWidth: 1, borderStyle: "dashed", borderColor: RULE, borderRadius: 1 },
  lines: { gap: 5 },
  line: { flexDirection: "row", alignItems: "flex-end", gap: 5 },
  lineName: { fontFamily: MONO, fontSize: 11, color: INK, flexShrink: 1, maxWidth: 170 },
  leader: { flex: 1, minWidth: 8, fontFamily: MONO, fontSize: 11, color: RULE },
  lineScore: { fontFamily: MONO, fontSize: 11, fontWeight: "700", minWidth: 18, textAlign: "right" },
  kvs: { gap: 3 },
  kv: { flexDirection: "row", justifyContent: "space-between" },
  kvText: { fontFamily: MONO, fontSize: 10.5, color: "#4A4636" },
  totalRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  totalLabel: { fontFamily: MONO, fontSize: 11, fontWeight: "700", letterSpacing: 1.3, color: INK, paddingBottom: 6 },
  stamp: {
    transform: [{ rotate: "-12deg" }],
    borderWidth: 2,
    borderColor: "#2F7A3A",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignItems: "center",
    marginBottom: 8,
    opacity: 0.9,
  },
  stampText: { fontFamily: MONO, fontSize: 9, fontWeight: "700", letterSpacing: 1.1, color: "#2F7A3A", lineHeight: 11 },
  totalValue: { flexDirection: "row", alignItems: "baseline", gap: 1 },
  totalNumber: { fontFamily: Fonts.pageTitle, fontSize: 52, lineHeight: 54, letterSpacing: -2, color: DEEP },
  totalOutOf: { fontFamily: MONO, fontSize: 12, fontWeight: "600", color: "#8A866F" },
  barcodeText: { fontFamily: MONO, fontSize: 9, letterSpacing: 2, color: "#4A4636" },
  thanks: { fontFamily: MONO, fontSize: 9.5, fontWeight: "600", color: INK, marginTop: 4 },

  pill: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  pillText: { fontFamily: Fonts.pageTitle, fontSize: 13 },
  pillUrl: { fontFamily: MONO, fontSize: 11, fontWeight: "600" },
  bottomPill: { position: "absolute", bottom: 22, left: 0, right: 0, alignItems: "center" },

  ring: {
    position: "absolute",
    right: -90,
    top: -90,
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 40,
    borderColor: "rgba(183,224,143,0.08)",
  },
  kicker: { fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: LIME },
  forestHeadline: {
    fontFamily: Fonts.pageTitle,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.8,
    color: "#FFFFFF",
    marginTop: 6,
    textAlign: "center",
    paddingHorizontal: 20,
  },

  swapHeadline: {
    fontFamily: Fonts.pageTitle,
    fontSize: 27,
    lineHeight: 31,
    letterSpacing: -0.8,
    color: DEEP,
    textAlign: "center",
    marginTop: 6,
  },
  polaroids: { width: "100%", height: 250, marginTop: 18 },
  polaroid: {
    backgroundColor: "#FFFFFF",
    padding: 8,
    paddingBottom: 12,
    borderRadius: 6,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
  },
  polaroidPhoto: { borderRadius: 3, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  polaroidImage: { width: "100%", height: "100%", backgroundColor: "transparent" },
  cross: {
    position: "absolute",
    left: -10,
    right: -10,
    top: "50%",
    height: 4,
    backgroundColor: "#E24B4A",
    transform: [{ rotate: "-24deg" }],
  },
  polaroidFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, gap: 6 },
  polaroidName: { flex: 1, fontFamily: Fonts.pageTitle, fontSize: 12, color: "#1A1A1A" },
  crossedName: { color: "#6B7A6D", textDecorationLine: "line-through" },
  polaroidScore: { fontFamily: Fonts.scoreNumber, fontSize: 13, borderRadius: 6, paddingHorizontal: 6, overflow: "hidden" },
  swapArrow: {
    position: "absolute",
    left: "50%",
    top: 100,
    marginLeft: -26,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: DEEP,
    borderWidth: 4,
    borderColor: "#F3EEE2",
    alignItems: "center",
    justifyContent: "center",
  },
  gainRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 4 },
  gainNumber: { fontFamily: Fonts.pageTitle, fontSize: 56, lineHeight: 60, letterSpacing: -2, color: GREEN },
  gainLabel: { fontFamily: Fonts.pageTitle, fontSize: 15, color: GREEN },
  scoreStrip: {
    marginTop: "auto",
    alignSelf: "stretch",
    backgroundColor: PAPER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stripLabel: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 1.3, color: FADED },
  stripTrend: { fontFamily: MONO, fontSize: 10, marginTop: 2 },
});
