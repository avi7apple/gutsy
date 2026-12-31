import { Fonts, ScanResultColors } from "@/constants/theme";
import { isAdditiveRow } from "@/lib/product-ingredients";
import type { ProductIngredient } from "@/types/product-scan";
import React, { useMemo, useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from "react-native";
import { CollapsibleDetails } from "./CollapsibleDetails";
import { DesignIcon } from "./DesignIcons";
import type { IngredientProductContext, IngredientRouteParams } from "./IngredientAnalysisCard";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";

const SECONDARY = "#5F6E62";

type Tag = { label: string; bg: string; text: string; dot: string };

const TAGS = {
  good: { label: "Good", bg: ScanResultColors.riskGreenBg, text: ScanResultColors.riskGreenText, dot: ScanResultColors.riskGreen },
  neutral: { label: "Neutral", bg: "#EEF1EE", text: "#3D4D40", dot: "#8A9A8D" },
  watch: { label: "Watch", bg: ScanResultColors.riskAmberBg, text: ScanResultColors.riskAmberText, dot: ScanResultColors.riskAmber },
  additive: { label: "Additive", bg: "#E6EEF8", text: "#1D4E89", dot: "#1D4E89" },
  high: { label: "High risk", bg: ScanResultColors.riskRedBg, text: ScanResultColors.riskRedText, dot: ScanResultColors.riskRed },
} as const satisfies Record<string, Tag>;

/** Good / Neutral / Watch / Additive (or High risk), in the design's four plain words. */
export function tagFor(ing: ProductIngredient): Tag {
  if (ing.level === "hi") return TAGS.high;
  if (isAdditiveRow(ing)) return TAGS.additive;
  if (ing.level === "ben") return TAGS.good;
  if (ing.level === "med" || ing.level === "lo") return TAGS.watch;
  return TAGS.neutral;
}

/** The small line under the name. An additive tagged "High risk" says here that it is one. */
function noteFor(ing: ProductIngredient): string {
  const parts = [ing.quantityContext?.trim() || ing.role];
  if (isAdditiveRow(ing) && ing.level === "hi" && parts[0] !== ing.role) parts.unshift("Additive");
  if (ing.additivesInside?.length) parts.push(`Additives inside: ${ing.additivesInside.join(", ")}`);
  return parts.join(" · ");
}

/** How many seed oils the at-a-glance text names (it is null, "None" or a list). */
export function countSeedOils(seedOils: string | null | undefined): number {
  const s = seedOils?.trim();
  if (!s || /^(no|none|0)\b/i.test(s)) return 0;
  return s.split(/,|;|\band\b/).filter((p) => p.trim()).length;
}

function Chip({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipValue}>{value}</Text>
      <Text style={styles.chipLabel}>{label}</Text>
    </View>
  );
}

interface Props {
  ingredients: ProductIngredient[];
  /** Ingredients exactly as printed on the label. */
  rawLabelIngredients?: string[];
  additivesCount: number;
  seedOils: string | null;
  realFoodRatio: number;
  productContext: IngredientProductContext;
  onIngredientPress: (params: IngredientRouteParams) => void;
}

export function IngredientsDropdown({
  ingredients,
  rawLabelIngredients,
  additivesCount,
  seedOils,
  realFoodRatio,
  productContext,
  onIngredientPress,
}: Props) {
  const [openName, setOpenName] = useState<string | null>(null);
  const [labelOpen, setLabelOpen] = useState(false);

  // Label order: the first ingredient is the most of the product.
  const ordered = useMemo(
    () => [...ingredients].sort((a, b) => (a.labelIndex ?? 999) - (b.labelIndex ?? 999)),
    [ingredients],
  );
  const total = ordered.length || rawLabelIngredients?.length || 0;
  const hasLabel = (rawLabelIngredients?.length ?? 0) > 0;
  const animate = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

  return (
    <CollapsibleDetails
      title="Ingredients"
      subtitle={`${total} ingredient${total === 1 ? "" : "s"} · ${additivesCount} additive${additivesCount === 1 ? "" : "s"}`}
    >
      {ordered.length > 0 ? (
        <>
          <View style={styles.chips}>
            <Chip value={String(total)} label="ingredients" />
            <Chip value={String(additivesCount)} label="additives" />
            <Chip value={String(countSeedOils(seedOils))} label="seed oils" />
            {Number.isFinite(realFoodRatio) ? <Chip value={`${Math.round(realFoodRatio)}%`} label="real food" /> : null}
          </View>
          <Text style={styles.order}>Listed by amount, most first</Text>

          {ordered.map((ing, i) => {
            const tag = tagFor(ing);
            const open = openName === ing.name;
            const gut = (ing.healthImpact || ing.gutImpact || "").trim();
            return (
              <View key={`${ing.name}-${i}`} style={styles.item}>
                <Pressable
                  style={styles.itemRow}
                  onPress={() => {
                    animate();
                    setOpenName(open ? null : ing.name);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                >
                  <Text style={styles.num}>{i + 1}</Text>
                  <View style={styles.itemText}>
                    <View style={styles.nameRow}>
                      <View style={[styles.dot, { backgroundColor: tag.dot }]} />
                      <Text style={styles.name} numberOfLines={2}>{ing.name}</Text>
                    </View>
                    <Text style={styles.note} numberOfLines={open ? undefined : 2}>
                      {noteFor(ing)}
                    </Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: tag.bg }]}>
                    <Text style={[styles.pillText, { color: tag.text }]}>{tag.label}</Text>
                  </View>
                  <DesignIcon name={open ? "up" : "chevron"} size={rp(16)} color="#9AA79D" />
                </Pressable>
                {open ? (
                  <View style={styles.detail}>
                    {ing.whatItIs ? <Text style={styles.detailText}>{ing.whatItIs}</Text> : null}
                    {gut ? <Text style={styles.gut}>For your gut: <Text style={styles.gutBody}>{gut}</Text></Text> : null}
                    <Pressable
                      onPress={() =>
                        onIngredientPress({
                          data: JSON.stringify(ing),
                          productName: productContext.productName,
                          brandName: productContext.brandName,
                          gutsyScore: String(productContext.gutsyScore),
                          hasAlternatives: productContext.hasAlternatives ? "1" : "0",
                          productImage: productContext.productImageUrl ?? undefined,
                        })
                      }
                      accessibilityRole="link"
                      style={styles.more}
                    >
                      <Text style={styles.moreText}>Full details</Text>
                      <DesignIcon name="chevron" size={rp(14)} color={ScanResultColors.primary} strokeWidth={2.4} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </>
      ) : null}

      {hasLabel ? (
        <View style={styles.labelBox}>
          <Pressable
            style={styles.labelRow}
            onPress={() => {
              animate();
              setLabelOpen((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: labelOpen }}
          >
            <Text style={styles.labelTitle}>See the label as printed</Text>
            <DesignIcon name={labelOpen ? "up" : "chevron"} size={rp(16)} color={SECONDARY} />
          </Pressable>
          {labelOpen ? <Text style={styles.labelText}>{rawLabelIngredients!.join(", ")}</Text> : null}
        </View>
      ) : null}
    </CollapsibleDetails>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", gap: rs(8), paddingBottom: rs(10) },
  chip: { flex: 1, minWidth: rs(0), paddingVertical: rs(10), paddingHorizontal: rs(4), borderRadius: rs(14), backgroundColor: ScanResultColors.neutralBg, alignItems: "center" },
  chipValue: { fontFamily: Fonts.pageTitle, fontSize: rf(17), color: ScanResultColors.textPrimary },
  chipLabel: { fontFamily: Fonts.button, fontSize: rf(11), color: SECONDARY, marginTop: rs(1) },
  order: { fontFamily: "Manrope_400Regular", fontSize: rf(12), color: SECONDARY, marginTop: rs(4) },
  item: { paddingVertical: rs(12), borderBottomWidth: 1, borderBottomColor: ScanResultColors.divider },
  itemRow: { flexDirection: "row", alignItems: "center", gap: rs(12), minHeight: rs(44) },
  num: { width: rs(22), textAlign: "center", fontFamily: Fonts.pageTitle, fontSize: rf(12), color: "#8A9A8D" },
  itemText: { flex: 1, minWidth: rs(0) },
  nameRow: { flexDirection: "row", alignItems: "center", gap: rs(6) },
  dot: { width: rs(7), height: rs(7), borderRadius: rs(4) },
  name: { flexShrink: 1, fontFamily: Fonts.cardTitle, fontSize: rf(15), lineHeight: rf(19), color: ScanResultColors.textPrimary },
  note: { fontFamily: "Manrope_400Regular", fontSize: rf(12), lineHeight: rf(16), color: SECONDARY, marginTop: rs(2) },
  pill: { height: rs(24), paddingHorizontal: rs(9), borderRadius: rs(12), alignItems: "center", justifyContent: "center" },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12) },
  detail: { marginTop: rs(10), marginLeft: rs(34), padding: rs(12), borderRadius: rs(12), backgroundColor: ScanResultColors.neutralBg, gap: rs(8) },
  detailText: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(19), color: "#2B2B2B" },
  gut: { fontFamily: Fonts.scoreNumber, fontSize: rf(12), lineHeight: rf(17), color: ScanResultColors.riskGreenText },
  gutBody: { fontFamily: "Manrope_600SemiBold" },
  more: { flexDirection: "row", alignItems: "center", gap: rs(4), alignSelf: "flex-start", minHeight: rs(32) },
  moreText: { fontFamily: Fonts.scoreNumber, fontSize: rf(13), color: ScanResultColors.primary },
  labelBox: { marginTop: rs(12), borderRadius: rs(12), backgroundColor: ScanResultColors.neutralBg, paddingHorizontal: rs(12) },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: rs(48) },
  labelTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(13), color: ScanResultColors.textPrimary },
  labelText: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(20), color: ScanResultColors.textBody, paddingBottom: rs(12) },
});
