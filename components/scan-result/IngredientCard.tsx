import { ScanResultColors } from "@/constants/theme";
import { getIngredientLevelStyles } from "@/lib/scan-result/risk-colors";
import type { ProductIngredient } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { rp } from "@/lib/hooks/use-responsive";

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
        <Ionicons name="chevron-forward" size={rp(14)} color={ScanResultColors.chevron} style={styles.chevron} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: rp(44),
    backgroundColor: ScanResultColors.card,
    borderRadius: rp(14),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    paddingHorizontal: rp(14),
    paddingVertical: rp(14),
  },
  cardPressed: {
    opacity: 0.85,
  },
  dot: { width: rp(10), height: rp(10), borderRadius: rp(5), marginRight: rp(10) },
  nameCol: { flex: 1 },
  name: { fontSize: rp(14), fontFamily: "Manrope_600SemiBold", color: ScanResultColors.textPrimary },
  role: { fontFamily: "Manrope_400Regular", fontSize: rp(12), color: ScanResultColors.textMuted, marginTop: rp(2) },
  badge: {
    paddingVertical: rp(3),
    paddingHorizontal: rp(9),
    borderRadius: rp(20),
    marginRight: rp(4),
  },
  badgeText: { fontSize: rp(11), fontFamily: "Manrope_600SemiBold", },
  chevron: { marginLeft: rp(4) },
});
