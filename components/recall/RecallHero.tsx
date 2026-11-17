import { CachedImage } from "@/components/ui/CachedImage";
import { DesignIcon } from "@/components/scan-result/DesignIcons";
import { Fonts } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { RecallDetails } from "@/lib/product-recalls";
import { CLASS_LABEL, classLevel, formatRecallDate, plainHeadline } from "@/lib/recall-detail-model";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

const RED = "#C62F2E";

/** "COMBOS CHEDDAR CHEESE CRACKER" → "Combos Cheddar Cheese Cracker". Mixed-case names are left alone. */
function tidyCase(text: string): string {
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length < 4 || letters !== letters.toUpperCase()) return text;
  return text.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

function shortProductName(details: RecallDetails, productName: string): string {
  const name = productName.trim();
  if (name && name.length <= 48) return tidyCase(name);
  const first = details.productDescription.split(/[;,]|\s-\s|net\s*w/i)[0]?.trim() ?? "";
  return tidyCase((first || name || details.firm).slice(0, 60));
}

function ProductTile({ photoUrl, tone }: { photoUrl?: string | null; tone: "active" | "past" }) {
  return (
    <View style={[styles.tile, tone === "past" && styles.tilePast]}>
      {photoUrl ? (
        <CachedImage source={{ uri: photoUrl }} style={styles.tileImage} contentFit="cover" recyclingKey={photoUrl} />
      ) : (
        <DesignIcon name="box" color={tone === "active" ? "#C62F2E" : "#8A9A8D"} size={rp(30)} />
      )}
    </View>
  );
}

interface Props {
  details: RecallDetails;
  isActive: boolean;
  productName: string;
  brandName: string;
  photoUrl?: string | null;
}

/** The first thing on the page: what is wrong (active) or that it is over (past), in plain words. */
export function RecallHero({ details, isActive, productName, brandName, photoUrl }: Props) {
  const level = classLevel(details.classification);
  const name = shortProductName(details, productName);
  const sub = brandName || details.firm;

  if (isActive) {
    return (
      <View style={[styles.card, styles.cardActive]}>
        <View style={styles.pills}>
          <View style={[styles.pill, styles.pillOnRed]}>
            <DesignIcon name="alert" color="#FFFFFF" size={rp(14)} strokeWidth={2.4} />
            <Text style={[styles.pillText, { color: "#FFFFFF" }]}>Active recall</Text>
          </View>
          {level ? (
            <View style={[styles.pill, { backgroundColor: level === 1 ? "#FFFFFF" : "#FCF0DC" }]}>
              <Text style={[styles.pillText, { color: level === 1 ? RED : "#7A4A06" }]}>{CLASS_LABEL[level]} risk</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.productRow}>
          <ProductTile photoUrl={photoUrl} tone="active" />
          <View style={styles.productText}>
            <Text style={styles.productNameActive} numberOfLines={3}>{name}</Text>
            <Text style={styles.productSubActive} numberOfLines={2}>{sub}</Text>
          </View>
        </View>
        <Text style={styles.headline}>{plainHeadline(details.reason)}</Text>
        {details.healthRiskSummary ? (
          <View style={styles.riskBox}>
            <DesignIcon name="profile" color="#FFFFFF" size={rp(18)} />
            <Text style={styles.riskText}>{details.healthRiskSummary}</Text>
          </View>
        ) : null}
      </View>
    );
  }

  const closed = formatRecallDate(details.terminationDate);
  return (
    <View style={[styles.card, styles.cardPast]}>
      <View style={styles.pills}>
        <View style={[styles.pill, { backgroundColor: "#EAF3DE" }]}>
          <DesignIcon name="check" color="#27500A" size={rp(14)} strokeWidth={2.6} />
          <Text style={[styles.pillText, { color: "#27500A" }]}>Resolved</Text>
        </View>
        {closed ? <Text style={styles.closed}>Closed {closed}</Text> : null}
      </View>
      <View style={styles.productRow}>
        <ProductTile photoUrl={photoUrl} tone="past" />
        <View style={styles.productText}>
          <Text style={styles.productNamePast} numberOfLines={3}>{name}</Text>
          <Text style={styles.productSubPast} numberOfLines={2}>
            {[brandName || details.firm, formatRecallDate(details.date).slice(-4)].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </View>
      <View style={styles.overBox}>
        <View style={styles.overIcon}>
          <DesignIcon name="check" color="#FFFFFF" size={rp(18)} strokeWidth={2.6} />
        </View>
        <View style={styles.overText}>
          <Text style={styles.overTitle}>This recall is over</Text>
          <Text style={styles.overBody}>
            The FDA has closed it{closed ? ` as of ${closed}` : ""}. It&apos;s listed here so you know the brand&apos;s track record.
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: rs(24), padding: rs(18), gap: rs(14) },
  cardActive: { backgroundColor: RED },
  cardPast: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E8EDEA" },
  pills: { flexDirection: "row", alignItems: "center", gap: rs(8), flexWrap: "wrap" },
  pill: { flexDirection: "row", alignItems: "center", gap: rs(5), height: rs(26), paddingHorizontal: rs(10), borderRadius: rs(13) },
  pillOnRed: { backgroundColor: "rgba(255,255,255,0.18)" },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12) },
  closed: { fontFamily: Fonts.button, fontSize: rf(12), color: "#5F6E62" },
  productRow: { flexDirection: "row", alignItems: "center", gap: rs(14) },
  productText: { flex: 1, minWidth: 0 },
  tile: { width: rs(84), height: rs(84), borderRadius: rs(18), backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  tilePast: { width: rs(72), height: rs(72), backgroundColor: "#F4F7F4" },
  tileImage: { width: "100%", height: "100%" },
  productNameActive: { fontFamily: Fonts.pageTitle, fontSize: rf(22), lineHeight: rf(27), letterSpacing: rp(-0.4), color: "#FFFFFF" },
  productSubActive: { fontFamily: "Manrope_400Regular", fontSize: rf(13), color: "#FFE3E2", marginTop: rp(3) },
  productNamePast: { fontFamily: Fonts.pageTitle, fontSize: rf(22), lineHeight: rf(27), letterSpacing: rp(-0.4), color: "#1A1A1A" },
  productSubPast: { fontFamily: "Manrope_400Regular", fontSize: rf(13), color: "#5F6E62", marginTop: rp(3) },
  headline: { fontFamily: Fonts.pageTitle, fontSize: rf(18), lineHeight: rf(24), letterSpacing: rp(-0.2), color: "#FFFFFF" },
  riskBox: { flexDirection: "row", gap: rs(10), alignItems: "flex-start", padding: rs(12), borderRadius: rs(14), backgroundColor: "rgba(255,255,255,0.14)" },
  riskText: { flex: 1, fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(19), color: "#FFFFFF" },
  overBox: { flexDirection: "row", gap: rs(12), alignItems: "flex-start", padding: rs(14), borderRadius: rs(16), backgroundColor: "#EAF3DE" },
  overIcon: { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "#3B6D11", alignItems: "center", justifyContent: "center" },
  overText: { flex: 1, minWidth: 0 },
  overTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(16), color: "#1F3A26" },
  overBody: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(19), color: "#27500A", marginTop: rp(3) },
});
