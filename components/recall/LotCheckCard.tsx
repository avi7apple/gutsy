import { DesignIcon } from "@/components/scan-result/DesignIcons";
import { cardStyles } from "@/components/scan-result/scan-result-styles";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { RecallDetails } from "@/lib/product-recalls";
import { parseLots, splitProducts } from "@/lib/recall-detail-model";
import React, { useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from "react-native";

const SECONDARY = "#5F6E62";
const SHOWN = 4;

/** "Do you have one?": the products and lot codes to look for, and the button that opens the check. */
export function LotCheckCard({ details }: { details: RecallDetails }) {
  const products = splitProducts(details.productDescription);
  const { lots, reliable } = parseLots(details.codeInfo);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? lots : lots.slice(0, SHOWN);
  const hasFdaText = !reliable && details.codeInfo.trim().length > 0 && details.codeInfo.trim().length <= 240 && !/^\s*n\/?a\s*$/i.test(details.codeInfo);

  return (
    <View style={[cardStyles.card, styles.card]}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <DesignIcon name="box" color="#791F1F" size={rp(19)} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>Do you have one?</Text>
          <Text style={styles.sub}>{reliable ? "Two checks, under a minute" : "Compare it with the recall notice"}</Text>
        </View>
      </View>

      <Text style={styles.eyebrow}>{reliable ? "1 · Is it one of these products?" : "Products in this recall"}</Text>
      {products.length >= 2 ? (
        <View style={styles.chips}>
          {products.map((p) => (
            <View key={p} style={styles.chip}>
              <Text style={styles.chipText}>{p}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.body}>{details.productDescription.trim() || "See the FDA notice for the product list."}</Text>
      )}

      {reliable ? (
        <>
          <Text style={[styles.eyebrow, { marginTop: rs(6) }]}>2 · Does the lot code match?</Text>
          <Text style={styles.sub}>It&apos;s printed on the package, usually near the best-by date. Look for one of these:</Text>
          <View style={styles.lots}>
            {visible.map((lot) => (
              <View key={lot.code} style={styles.lot}>
                <Text style={styles.lotCode}>{lot.code}</Text>
                {lot.note ? <Text style={styles.lotNote} numberOfLines={1}>{lot.note}</Text> : null}
              </View>
            ))}
          </View>
          {lots.length > SHOWN ? (
            <Pressable
              onPress={() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setShowAll((v) => !v);
              }}
              accessibilityRole="button"
              style={styles.more}
            >
              <Text style={styles.moreText}>{showAll ? "Show fewer" : `Show all ${lots.length} lot codes`}</Text>
            </Pressable>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.sub}>
            The FDA didn&apos;t list specific lot codes for this recall.
            {hasFdaText ? " It describes what's affected like this:" : " Compare your package with the official notice."}
          </Text>
          {hasFdaText ? (
            <View style={styles.lot}>
              <Text style={[styles.lotCode, { letterSpacing: 0 }]}>{details.codeInfo.trim()}</Text>
            </View>
          ) : null}
        </>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: rs(20), padding: rs(16), gap: rs(12) },
  header: { flexDirection: "row", alignItems: "center", gap: rs(10) },
  headerIcon: { width: rs(36), height: rs(36), borderRadius: rs(12), backgroundColor: "#FCEBEB", alignItems: "center", justifyContent: "center" },
  headerText: { flex: 1, minWidth: 0 },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(17), letterSpacing: rp(-0.2), color: ScanResultColors.textPrimary },
  sub: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(18), color: SECONDARY },
  eyebrow: { fontFamily: Fonts.pageTitle, fontSize: rf(11), letterSpacing: rp(1), textTransform: "uppercase", color: SECONDARY, marginTop: rs(4) },
  body: { fontFamily: "Manrope_400Regular", fontSize: rf(14), lineHeight: rf(20), color: "#2B2B2B" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: rs(6) },
  chip: { minHeight: rs(30), paddingHorizontal: rs(12), paddingVertical: rs(5), borderRadius: rs(15), backgroundColor: "#EEF1EE", justifyContent: "center" },
  chipText: { fontFamily: Fonts.scoreNumber, fontSize: rf(13), color: "#3D4D40" },
  lots: { gap: rs(6) },
  lot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: rs(8), paddingVertical: rs(10), paddingHorizontal: rs(12), borderRadius: rs(12), backgroundColor: ScanResultColors.neutralBg },
  lotCode: { fontFamily: Fonts.cardTitle, fontSize: rf(14), letterSpacing: rp(0.5), color: "#1A1A1A" },
  lotNote: { flexShrink: 1, fontFamily: "Manrope_400Regular", fontSize: rf(12), color: SECONDARY },
  more: { alignItems: "center", paddingVertical: rs(6), minHeight: rp(44), justifyContent: "center" },
  moreText: { fontFamily: Fonts.pageTitle, fontSize: rf(13), color: ScanResultColors.primary },
});
