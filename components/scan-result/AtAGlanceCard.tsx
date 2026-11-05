import { ScanResultColors } from "@/constants/theme";
import {
  additivesDot,
  allergenDot,
  dotColorValue,
  novaDot,
  packagingDot,
  realFoodDot,
  seedOilsDot,
  sugarAliasDot,
} from "@/lib/scan-result/risk-colors";
import type { AtAGlance } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Animated,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from "react-native";
import { cardStyles } from "./scan-result-styles";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const ADDITIVES_ROW_KEY = "__additives__";
const REAL_FOOD_ROW_KEY = "__realFood__";
const MAX_VISIBLE_ADDITIVES = 8;
const MAX_VISIBLE_INGREDIENTS = 12;

interface RowDef {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  dot: "red" | "amber" | "green";
  expandable?: boolean;
}

function buildRows(at: AtAGlance): RowDef[] {
  const naturalCount = at.naturalIngredients?.length ?? 0;
  const processedCount = at.processedIngredients?.length ?? 0;
  const hasRealFoodBreakdown = naturalCount + processedCount > 0;

  return [
    {
      key: ADDITIVES_ROW_KEY,
      icon: "flask-outline",
      label: "Chemical additives",
      value: String(at.additivesCount),
      dot: additivesDot(at.additivesCount),
      expandable: at.additivesCount > 0,
    },
    {
      key: "seedOils",
      icon: "water-outline",
      label: "Seed oils",
      value: at.seedOils ? `Yes (${at.seedOils})` : "No",
      dot: seedOilsDot(!!at.seedOils),
    },
    {
      key: "processing",
      icon: "eye-outline",
      label: "Processing level",
      value: at.processingLevel,
      dot: novaDot(at.processingLevel),
    },
    {
      key: "sugar",
      icon: "ice-cream-outline",
      label: "Sugar aliases",
      value: `${at.sugarAliasCount} found`,
      dot: sugarAliasDot(at.sugarAliasCount),
    },
    {
      key: "allergens",
      icon: "leaf-outline",
      label: "Allergens",
      value: at.allergens.length ? at.allergens.join(", ") : "None",
      dot: allergenDot(at.allergens),
    },
    {
      key: "packaging",
      icon: "cube-outline",
      label: "Packaging",
      value: at.packaging,
      dot: packagingDot(at.packaging),
    },
    {
      key: REAL_FOOD_ROW_KEY,
      icon: "nutrition-outline",
      label: "Real food ratio",
      value: `${at.realFoodRatio}%`,
      dot: realFoodDot(at.realFoodRatio),
      expandable: hasRealFoodBreakdown,
    },
  ];
}

export type AdditiveRouteParams = {
  name: string;
  category: string;
  matchedFrom?: string;
};

interface AtAGlanceCardProps {
  atAGlance: AtAGlance;
  onAdditivePress?: (params: AdditiveRouteParams) => void;
}

export function AtAGlanceCard({ atAGlance, onAdditivePress }: AtAGlanceCardProps) {
  const rows = buildRows(atAGlance);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const visibleAdditives = atAGlance.additives ?? [];
  const displayAdditives = visibleAdditives.slice(0, MAX_VISIBLE_ADDITIVES);
  const hiddenCount = Math.max(0, visibleAdditives.length - MAX_VISIBLE_ADDITIVES);

  const naturalIngredients = atAGlance.naturalIngredients ?? [];
  const processedIngredients = atAGlance.processedIngredients ?? [];
  const displayNatural = naturalIngredients.slice(0, MAX_VISIBLE_INGREDIENTS);
  const displayProcessed = processedIngredients.slice(0, MAX_VISIBLE_INGREDIENTS);
  const hiddenNatural = Math.max(0, naturalIngredients.length - MAX_VISIBLE_INGREDIENTS);
  const hiddenProcessed = Math.max(0, processedIngredients.length - MAX_VISIBLE_INGREDIENTS);

  const toggleRow = (key: string, expandable?: boolean) => {
    if (!expandable) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  return (
    <View style={cardStyles.card}>
      <Text style={cardStyles.sectionLabel}>At a glance</Text>
      {rows.map((row, index) => {
        const isExpanded = expandedKey === row.key;
        const isAdditives = row.key === ADDITIVES_ROW_KEY;
        const isRealFood = row.key === REAL_FOOD_ROW_KEY;

        return (
          <View key={row.key}>
            <Pressable
              style={[styles.row, index === rows.length - 1 && !isExpanded && styles.rowLast]}
              onPress={() => toggleRow(row.key, row.expandable)}
              disabled={!row.expandable}
            >
              <View style={styles.iconCol}>
                <Ionicons name={row.icon} size={16} color={ScanResultColors.textMuted} />
              </View>
              <Text style={styles.label}>{row.label}</Text>
              <Text style={styles.value} numberOfLines={2}>
                {row.value}
              </Text>
              <View style={[styles.dot, { backgroundColor: dotColorValue(row.dot) }]} />
              {row.expandable ? (
                <Ionicons
                  name={isExpanded ? "chevron-up" : "chevron-down"}
                  size={14}
                  color={ScanResultColors.chevron}
                  style={styles.chevron}
                />
              ) : (
                <View style={styles.chevronSpacer} />
              )}
            </Pressable>

            {isAdditives && isExpanded ? (
              <View style={styles.additiveList}>
                {displayAdditives.map((additive) => (
                  <Pressable
                    key={additive.name}
                    style={({ pressed }) => [
                      styles.additiveCard,
                      pressed && onAdditivePress && styles.additiveCardPressed,
                    ]}
                    onPress={() =>
                      onAdditivePress?.({
                        name: additive.name,
                        category: additive.category,
                      })
                    }
                    disabled={!onAdditivePress}
                  >
                    <View style={styles.additiveCardContent}>
                      <Text style={styles.additiveName}>{additive.name}</Text>
                      <View style={styles.categoryPill}>
                        <Text style={styles.categoryText}>{additive.category}</Text>
                      </View>
                    </View>
                    {onAdditivePress ? (
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color={ScanResultColors.chevron}
                        style={styles.additiveChevron}
                      />
                    ) : null}
                  </Pressable>
                ))}
                {hiddenCount > 0 ? (
                  <Text style={styles.moreText}>+{hiddenCount} more</Text>
                ) : null}
              </View>
            ) : null}

            {isRealFood && isExpanded ? (
              <View style={styles.realFoodList}>
                <View style={styles.realFoodSection}>
                  <View style={styles.realFoodSectionHeader}>
                    <View style={[styles.realFoodDot, { backgroundColor: ScanResultColors.riskGreen }]} />
                    <Text style={styles.realFoodSectionTitle}>Whole & simple foods</Text>
                  </View>
                  {displayNatural.length > 0 ? (
                    <>
                      <View style={styles.ingredientChipRow}>
                        {displayNatural.map((name, index) => (
                          <View key={`natural-${index}-${name}`} style={styles.naturalChip}>
                            <Text style={styles.naturalChipText}>{name}</Text>
                          </View>
                        ))}
                      </View>
                      {hiddenNatural > 0 ? (
                        <Text style={styles.moreText}>+{hiddenNatural} more</Text>
                      ) : null}
                    </>
                  ) : (
                    <Text style={styles.emptySectionText}>None on this label</Text>
                  )}
                </View>

                <View style={styles.realFoodSection}>
                  <View style={styles.realFoodSectionHeader}>
                    <View style={[styles.realFoodDot, { backgroundColor: ScanResultColors.riskAmber }]} />
                    <Text style={styles.realFoodSectionTitle}>Refined & industrial</Text>
                  </View>
                  {displayProcessed.length > 0 ? (
                    <>
                      <View style={styles.ingredientChipRow}>
                        {displayProcessed.map((name, index) => (
                          <View key={`processed-${index}-${name}`} style={styles.processedChip}>
                            <Text style={styles.processedChipText}>{name}</Text>
                          </View>
                        ))}
                      </View>
                      {hiddenProcessed > 0 ? (
                        <Text style={styles.moreText}>+{hiddenProcessed} more</Text>
                      ) : null}
                    </>
                  ) : (
                    <Text style={styles.emptySectionText}>None on this label</Text>
                  )}
                </View>
              </View>
            ) : null}
          </View>
        );
      })}

      {atAGlance.topFlags?.length > 0 ? (
        <Text style={styles.topFlags} numberOfLines={2}>
          Main concerns: {atAGlance.topFlags.join(", ")}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: ScanResultColors.divider,
  },
  rowLast: { borderBottomWidth: 0 },
  iconCol: { width: 22, marginRight: 8 },
  label: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textPrimary,
  },
  value: {
    fontSize: 14,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textSecondary,
    marginRight: 8,
    maxWidth: "38%",
    textAlign: "right",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 4,
  },
  chevron: { width: 16 },
  chevronSpacer: { width: 16 },
  additiveList: {
    paddingLeft: 28,
    paddingRight: 12,
    paddingTop: 8,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: ScanResultColors.divider,
    gap: 12,
  },
  additiveCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ScanResultColors.neutralBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  additiveCardPressed: {
    opacity: 0.85,
  },
  additiveCardContent: {
    flex: 1,
    gap: 6,
  },
  additiveName: {
    fontSize: 14,
    fontFamily: "Manrope_500Medium",
    color: ScanResultColors.textPrimary,
  },
  additiveChevron: {
    marginLeft: 4,
  },
  categoryPill: {
    backgroundColor: ScanResultColors.neutralBg,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: 20,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  categoryText: {
    fontSize: 11,
    fontFamily: "Manrope_500Medium",
    color: ScanResultColors.textSecondary,
  },
  moreText: {
    fontSize: 12,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textMuted,
    fontStyle: "italic",
  },
  realFoodList: {
    paddingLeft: 28,
    paddingRight: 12,
    paddingTop: 8,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: ScanResultColors.divider,
    gap: 14,
  },
  realFoodSection: {
    gap: 8,
  },
  realFoodSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  realFoodDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  realFoodSectionTitle: {
    fontSize: 12,
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  ingredientChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  naturalChip: {
    backgroundColor: ScanResultColors.riskGreenBg,
    borderWidth: 1,
    borderColor: "#C8E6C9",
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 10,
    maxWidth: "100%",
  },
  naturalChipText: {
    fontSize: 12,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.riskGreenText,
  },
  processedChip: {
    backgroundColor: ScanResultColors.riskAmberBg,
    borderWidth: 1,
    borderColor: "#F5DEB3",
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 10,
    maxWidth: "100%",
  },
  processedChipText: {
    fontSize: 12,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.riskAmberText,
  },
  emptySectionText: {
    fontSize: 12,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textMuted,
    fontStyle: "italic",
  },
  topFlags: {
    fontSize: 13,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textMuted,
    lineHeight: 19,
    marginTop: 10,
  },
});
