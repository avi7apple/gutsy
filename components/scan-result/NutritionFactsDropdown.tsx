import { Fonts, ScanResultColors } from "@/constants/theme";
import {
  dailyValuePercent,
  formatAmount,
  gutNote,
  parseServingGrams,
  rateFiber,
  rateSodium,
  rateSugar,
  scaleNutrition,
  type NutrientKey,
  type Rating,
  type RatingTone,
} from "@/lib/scan-result/nutrition-facts";
import type { ScanNutrition } from "@/types/scan";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CollapsibleDetails } from "./CollapsibleDetails";
import { DesignIcon } from "./DesignIcons";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";

const SECONDARY = "#5F6E62";

const TONE: Record<RatingTone, { bg: string; text: string; dot: string }> = {
  good: { bg: ScanResultColors.riskGreenBg, text: ScanResultColors.riskGreenText, dot: ScanResultColors.riskGreen },
  watch: { bg: ScanResultColors.riskAmberBg, text: ScanResultColors.riskAmberText, dot: ScanResultColors.riskAmber },
  high: { bg: ScanResultColors.riskRedBg, text: ScanResultColors.riskRedText, dot: ScanResultColors.riskRed },
};

function RatingPill({ rating, small }: { rating: Rating; small?: boolean }) {
  const t = TONE[rating.tone];
  return (
    <View style={[styles.pill, small && styles.pillSmall, { backgroundColor: t.bg }]}>
      <Text style={[styles.pillText, small && styles.pillTextSmall, { color: t.text }]}>{rating.label}</Text>
    </View>
  );
}

type Row = { key: NutrientKey; label: string; unit: string; sub?: boolean; rating?: (per100: number) => Rating };
const ROWS: Row[] = [
  { key: "calories", label: "Calories", unit: "" },
  { key: "fat_g", label: "Total fat", unit: "g" },
  { key: "saturated_fat_g", label: "Saturated fat", unit: "g", sub: true },
  { key: "sodium_mg", label: "Sodium", unit: "mg", rating: rateSodium },
  { key: "carbs_g", label: "Total carbs", unit: "g" },
  { key: "fiber_g", label: "Fiber", unit: "g", sub: true, rating: rateFiber },
  { key: "sugar_g", label: "Total sugars", unit: "g", sub: true, rating: rateSugar },
  { key: "protein_g", label: "Protein", unit: "g" },
];

interface Props {
  /** Per 100 g, as stored on the scan. */
  nutrition: ScanNutrition;
  /** Serving as printed, e.g. "1½ cup (39 g)". */
  servingDisplay?: string;
}

export function NutritionFactsDropdown({ nutrition, servingDisplay }: Props) {
  const servingG = parseServingGrams(servingDisplay);
  // Until the reader picks one, show per serving whenever the serving weight is known.
  const [choice, setChoice] = useState<"serving" | "100g" | null>(null);
  const basis: "serving" | "100g" = servingG ? (choice ?? "serving") : "100g";

  const shown = useMemo(
    () => (basis === "serving" && servingG ? scaleNutrition(nutrition, servingG) : nutrition),
    [basis, servingG, nutrition],
  );
  const headerNutrition = servingG ? scaleNutrition(nutrition, servingG) : nutrition;
  const kcal = headerNutrition.calories;
  const subtitle = `${servingG && servingDisplay ? servingDisplay : "Per 100 g"}${kcal != null ? ` · ${Math.round(kcal)} kcal` : ""}`;
  const note = gutNote(nutrition);

  const keyTiles = [
    { key: "sugar_g" as const, label: "Sugar", unit: "g", rating: nutrition.sugar_g != null ? rateSugar(nutrition.sugar_g) : null },
    { key: "fiber_g" as const, label: "Fiber", unit: "g", rating: nutrition.fiber_g != null ? rateFiber(nutrition.fiber_g) : null },
    { key: "sodium_mg" as const, label: "Sodium", unit: "mg", rating: nutrition.sodium_mg != null ? rateSodium(nutrition.sodium_mg) : null },
  ].filter((t) => shown[t.key] != null && t.rating);

  return (
    <CollapsibleDetails title="Nutrition facts" subtitle={subtitle}>
      {servingG ? (
        <View style={styles.tabs} accessibilityRole="tablist">
          {(["serving", "100g"] as const).map((id) => {
            const active = basis === id;
            return (
              <Pressable
                key={id}
                style={[styles.tab, active && styles.tabActive]}
                onPress={() => setChoice(id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{id === "serving" ? "Per serving" : "Per 100 g"}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {keyTiles.length > 0 ? (
        <View style={styles.tiles}>
          {keyTiles.map((t) => (
            <View key={t.key} style={styles.tile}>
              <Text style={styles.tileValue}>
                {formatAmount(shown[t.key] as number)}
                <Text style={styles.tileUnit}> {t.unit}</Text>
              </Text>
              <Text style={styles.tileLabel}>{t.label}</Text>
              <RatingPill rating={t.rating as Rating} small />
            </View>
          ))}
        </View>
      ) : null}

      {note ? (
        <View style={styles.note}>
          <DesignIcon name="leaf" size={rp(18)} color={ScanResultColors.riskGreenText} />
          <Text style={styles.noteText}>
            <Text style={styles.noteBold}>For your gut: </Text>
            {note}
          </Text>
        </View>
      ) : null}

      <View>
        {ROWS.filter((r) => shown[r.key] != null).map((r) => {
          const amount = shown[r.key] as number;
          const per100 = nutrition[r.key];
          const dv = basis === "serving" ? dailyValuePercent(r.key, amount) : undefined;
          return (
            <View key={r.key} style={[styles.row, r.sub && styles.rowSub]}>
              <Text style={[styles.rowLabel, r.sub && styles.rowLabelSub]}>{r.label}</Text>
              {r.rating && per100 != null ? <RatingPill rating={r.rating(per100)} small /> : null}
              <Text style={styles.rowValue}>
                {formatAmount(amount)}
                {r.unit ? ` ${r.unit}` : ""}
              </Text>
              <Text style={styles.rowDv}>{dv != null ? `${dv}%` : ""}</Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.footnote}>
        {basis === "serving" ? "% Daily Value based on a 2,000 calorie diet." : "Values per 100 g of the product."}
      </Text>
    </CollapsibleDetails>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", padding: rs(4), borderRadius: rs(14), backgroundColor: "#ECEFEC", marginBottom: rs(12) },
  tab: { flex: 1, height: rs(36), borderRadius: rs(10), alignItems: "center", justifyContent: "center" },
  tabActive: { backgroundColor: "#FFFFFF", shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: rp(3), shadowOffset: { width: rs(0), height: rs(1) } },
  tabText: { fontFamily: Fonts.cardTitle, fontSize: rf(13), color: SECONDARY },
  tabTextActive: { fontFamily: Fonts.pageTitle, color: ScanResultColors.textPrimary },
  tiles: { flexDirection: "row", gap: rs(8), marginBottom: rs(12) },
  tile: { flex: 1, minWidth: rs(0), padding: rs(12), paddingHorizontal: rs(8), borderRadius: rs(14), backgroundColor: ScanResultColors.neutralBg, gap: rs(6) },
  tileValue: { fontFamily: Fonts.pageTitle, fontSize: rf(20), letterSpacing: rp(-0.4), color: ScanResultColors.textPrimary },
  tileUnit: { fontFamily: Fonts.cardTitle, fontSize: rf(12), color: SECONDARY },
  tileLabel: { fontFamily: Fonts.button, fontSize: rf(11), color: SECONDARY },
  pill: { height: rs(24), paddingHorizontal: rs(9), borderRadius: rs(12), alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  pillSmall: { height: rs(22), paddingHorizontal: rs(8) },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12) },
  pillTextSmall: { fontSize: rf(11) },
  note: { flexDirection: "row", alignItems: "flex-start", gap: rs(10), padding: rs(12), borderRadius: rs(14), backgroundColor: ScanResultColors.riskGreenBg, marginBottom: rs(6) },
  noteText: { flex: 1, fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(19), color: ScanResultColors.riskGreenText },
  noteBold: { fontFamily: Fonts.pageTitle },
  row: { flexDirection: "row", alignItems: "center", gap: rs(8), paddingVertical: rs(11), borderBottomWidth: 1, borderBottomColor: ScanResultColors.divider },
  rowSub: { paddingLeft: rs(16) },
  rowLabel: { flex: 1, fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ScanResultColors.textPrimary },
  rowLabelSub: { fontFamily: "Manrope_600SemiBold", color: ScanResultColors.textBody },
  rowValue: { minWidth: rs(58), textAlign: "right", fontFamily: Fonts.pageTitle, fontSize: rf(14), color: ScanResultColors.textPrimary },
  rowDv: { width: rs(36), textAlign: "right", fontFamily: "Manrope_400Regular", fontSize: rf(12), color: SECONDARY },
  footnote: { fontFamily: "Manrope_400Regular", fontSize: rf(11), lineHeight: rf(16), color: SECONDARY, marginTop: rs(10) },
});
