import { ScanResultColors } from "@/constants/theme";
import { getIngredientLevelStyles } from "@/lib/scan-result/risk-colors";
import type { ProductIngredient } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

interface IngredientCardProps {
  ingredient: ProductIngredient;
  onPress?: () => void;
}

export function IngredientCard({ ingredient, onPress }: IngredientCardProps) {
  const styles_level = getIngredientLevelStyles(ingredient.level);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && onPress && styles.cardPressed]}
      onPress={onPress}
      disabled={!onPress}
    >
      <View style={[styles.dot, { backgroundColor: styles_level.dot }]} />
      <View style={styles.nameCol}>
        <Text style={styles.name}>{ingredient.name}</Text>
        <Text style={styles.role}>
          {ingredient.quantityContext?.trim() || ingredient.role}
        </Text>
      </View>
      <View style={[styles.badge, { backgroundColor: styles_level.badgeBg }]}>
        <Text style={[styles.badgeText, { color: styles_level.badgeText }]}>
          {ingredient.badge || styles_level.badgeLabel}
        </Text>
      </View>
      {onPress ? (
        <Ionicons name="chevron-forward" size={14} color={ScanResultColors.chevron} style={styles.chevron} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    backgroundColor: ScanResultColors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  cardPressed: {
    opacity: 0.85,
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  nameCol: { flex: 1 },
  name: { fontSize: 14, fontFamily: "Manrope_600SemiBold", color: ScanResultColors.textPrimary },
  role: { fontFamily: "Manrope_400Regular", fontSize: 12, color: ScanResultColors.textMuted, marginTop: 2 },
  badge: {
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 20,
    marginRight: 4,
  },
  badgeText: { fontSize: 11, fontFamily: "Manrope_600SemiBold", },
  chevron: { marginLeft: 4 },
});
