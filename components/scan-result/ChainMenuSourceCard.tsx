import { ScanResultColors } from "@/constants/theme";
import { CHAIN_ALLERGEN_LABELS, type ChainAllergen } from "@/lib/discover-menus";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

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
        <Ionicons name="open-outline" size={16} color="#325C3A" />
        <Text style={styles.linkText}>View on {chainName} website</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: ScanResultColors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: 14,
    gap: 12,
  },
  allergenSection: {
    gap: 8,
  },
  allergenTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: ScanResultColors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  badge: {
    backgroundColor: "#FFF8E6",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "#F0D78C",
  },
  badgeText: {
    fontSize: 12,
    color: "#7A5A00",
    fontWeight: "500",
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  linkText: {
    fontSize: 14,
    color: "#325C3A",
    fontWeight: "600",
  },
});
