import { ScanResultColors } from "@/constants/theme";
import { filterAndSortIngredients, type IngredientFilter } from "@/lib/scan-result/ingredient-sort";
import type { ProductIngredient } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { LayoutAnimation, Platform, Pressable, StyleSheet, Text, UIManager, View } from "react-native";
import { IngredientCard } from "./IngredientCard";
import { cardStyles } from "./scan-result-styles";
import { rp } from "@/lib/hooks/use-responsive";

export type IngredientRouteParams = {
  data: string;
  productName?: string;
  brandName?: string;
  gutsyScore?: string;
  hasAlternatives?: string;
  /** The product's photo, shown in the detail page's "Found in" card. */
  productImage?: string;
};

export type IngredientProductContext = {
  productName: string;
  brandName: string;
  gutsyScore: number;
  hasAlternatives: boolean;
  productImageUrl?: string | null;
};

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const FILTERS: { id: IngredientFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "high", label: "High risk" },
  { id: "warning", label: "Warning" },
  { id: "beneficial", label: "Beneficial" },
];

function countForFilter(items: ProductIngredient[], filterId: IngredientFilter): number {
  if (filterId === "all") return items.length;
  if (filterId === "high") return items.filter((i) => i.level === "hi").length;
  if (filterId === "warning") return items.filter((i) => i.level === "med" || i.level === "lo").length;
  return items.filter((i) => i.level === "ben").length;
}

function summaryLine(items: ProductIngredient[]): string {
  const counts = summaryCounts(items);
  return `${counts.total} analyzed · ${counts.flagged} flagged · ${counts.neutral} neutral`;
}

function ingredientCardKey(ing: ProductIngredient, index: number): string {
  return `${ing.name}-${ing.labelIndex ?? "n"}-${index}`;
}

function summaryCounts(items: ProductIngredient[]): { total: number; flagged: number; neutral: number } {
  const flagged = items.filter((i) => i.level === "hi" || i.level === "med" || i.level === "lo").length;
  const neutral = items.filter((i) => i.level === "neutral" || i.level === "ben").length;
  return { total: items.length, flagged, neutral };
}

interface IngredientAnalysisCardProps {
  ingredients: ProductIngredient[];
  totalAnalyzed?: number;
  rawLabelIngredients?: string[];
  productContext?: IngredientProductContext;
  onIngredientPress?: (params: IngredientRouteParams) => void;
}

export function IngredientAnalysisCard({
  ingredients,
  totalAnalyzed,
  rawLabelIngredients,
  productContext,
  onIngredientPress,
}: IngredientAnalysisCardProps) {
  const [filter, setFilter] = useState<IngredientFilter>("all");
  const [labelExpanded, setLabelExpanded] = useState(false);

  const filtered = useMemo(
    () => filterAndSortIngredients(ingredients, filter),
    [ingredients, filter],
  );

  const summaryText = useMemo(() => summaryLine(ingredients), [ingredients]);
  const hasRawLabel = Array.isArray(rawLabelIngredients) && rawLabelIngredients.length > 0;
  const showAnalysis = ingredients.length > 0;

  if (!showAnalysis && !hasRawLabel) return null;

  return (
    <View style={cardStyles.card}>
      <Text style={cardStyles.sectionLabel}>Ingredient analysis</Text>

      {showAnalysis ? (
        <>
          <Text style={styles.summary}>{summaryText}</Text>
          <View style={styles.filterRow}>
            {FILTERS.map((f) => {
              const count = countForFilter(ingredients, f.id);
              const label = count > 0 ? `${f.label} (${count})` : f.label;
              return (
                <Pressable
                  key={f.id}
                  style={[styles.filterBtn, filter === f.id && styles.filterBtnActive]}
                  onPress={() => setFilter(f.id)}
                >
                  <Text style={[styles.filterText, filter === f.id && styles.filterTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.list}>
            {filtered.length === 0 ? (
              <Text style={styles.empty}>No ingredients in this category.</Text>
            ) : (
              filtered.map((ing, idx) => (
                <IngredientCard
                  key={ingredientCardKey(ing, idx)}
                  ingredient={ing}
                  onPress={
                    onIngredientPress
                      ? () =>
                          onIngredientPress({
                            data: JSON.stringify(ing),
                            productName: productContext?.productName,
                            brandName: productContext?.brandName,
                            gutsyScore:
                              productContext != null
                                ? String(productContext.gutsyScore)
                                : undefined,
                            hasAlternatives: productContext?.hasAlternatives ? "1" : "0",
                            productImage: productContext?.productImageUrl ?? undefined,
                          })
                      : undefined
                  }
                />
              ))
            )}
          </View>
        </>
      ) : null}

      {hasRawLabel ? (
        <View style={[styles.labelSection, showAnalysis && styles.labelSectionWithAnalysis]}>
          <Pressable
            style={styles.labelHeader}
            onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setLabelExpanded((p) => !p);
            }}
          >
            <Text style={styles.labelTitle}>Full ingredients label</Text>
            <Ionicons
              name={labelExpanded ? "chevron-up" : "chevron-down"}
              size={rp(15)}
              color={ScanResultColors.chevron}
            />
          </Pressable>
          {labelExpanded ? (
            <Text style={styles.labelBody}>{rawLabelIngredients!.join(", ")}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: {
    fontSize: rp(13),
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textMuted,
    marginBottom: rp(4),
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: rp(6),
    marginBottom: rp(12),
  },
  filterBtn: {
    paddingVertical: rp(5),
    paddingHorizontal: rp(12),
    borderRadius: rp(20),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    backgroundColor: ScanResultColors.card,
    minHeight: rp(44),
    justifyContent: "center",
  },
  filterBtnActive: {
    backgroundColor: ScanResultColors.primary,
    borderColor: ScanResultColors.primary,
  },
  filterText: { fontSize: rp(13), fontFamily: "Manrope_500Medium", color: ScanResultColors.textSecondary },
  filterTextActive: { color: "#FFFFFF" },
  list: { gap: rp(8) },
  empty: { fontFamily: "Manrope_400Regular", fontSize: rp(13), color: ScanResultColors.textMuted, textAlign: "center", padding: rp(12) },
  labelSection: {
    borderTopWidth: 1,
    borderTopColor: ScanResultColors.divider,
    paddingTop: rp(12),
  },
  labelSectionWithAnalysis: {
    marginTop: rp(12),
  },
  labelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: rp(44),
  },
  labelTitle: {
    fontSize: rp(14),
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.textPrimary,
  },
  labelBody: {
    fontSize: rp(13),
    fontFamily: "Manrope_400Regular",
    lineHeight: rp(20),
    color: ScanResultColors.textBody,
    paddingBottom: rp(4),
  },
});
