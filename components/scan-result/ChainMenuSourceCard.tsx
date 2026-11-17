import { ScanResultColors } from "@/constants/theme";
import { CHAIN_ALLERGEN_LABELS, type ChainAllergen } from "@/lib/discover-menus";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";

interface ChainMenuSourceCardProps {
  chainName: string;
  sourceUrl: string;
  allergens?: ChainAllergen[];
}

export function ChainMenuSourceCard({
  chainName,
  sourceUrl,
  allergens = [],
}: ChainMenuSourceCardProps) {
  const allergenLabels = allergens.map((a) => CHAIN_ALLERGEN_LABELS[a]);

  return (
    <View style={styles.card}>
      {allergenLabels.length > 0 ? (
        <View style={styles.allergenSection}>
          <Text style={styles.allergenTitle}>Contains</Text>
          <View style={styles.badgeRow}>
            {allergenLabels.map((label) => (
              <View key={label} style={styles.badge}>
                <Text style={styles.badgeText}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <Pressable
        style={styles.linkRow}
        onPress={() => void Linking.openURL(sourceUrl)}
        accessibilityRole="link"
      >
        <Ionicons name="open-outline" size={rp(16)} color="#325C3A" />
        <Text style={styles.linkText}>View on {chainName} website</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: ScanResultColors.card,
    borderRadius: rs(12),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: rs(14),
    gap: rs(12),
  },
  allergenSection: {
    gap: rs(8),
  },
  allergenTitle: {
    fontSize: rf(12),
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.textMuted,
    textTransform: "uppercase",
    letterSpacing: rp(0.4),
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: rs(6),
  },
  badge: {
    backgroundColor: "#FFF8E6",
    borderRadius: rs(6),
    paddingHorizontal: rs(8),
    paddingVertical: rs(4),
    borderWidth: 1,
    borderColor: "#F0D78C",
  },
  badgeText: {
    fontSize: rf(12),
    color: "#7A5A00",
    fontFamily: "Manrope_500Medium",
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
  },
  linkText: {
    fontSize: rf(14),
    color: "#325C3A",
    fontFamily: "Manrope_600SemiBold",
  },
});
