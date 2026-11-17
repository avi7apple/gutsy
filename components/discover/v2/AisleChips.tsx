import { ShelfColors } from "@/components/discover/v2/ShelfParts";
import { Fonts } from "@/constants/theme";
import { DISCOVER_AISLES, type AisleId } from "@/lib/discover-shelves";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

export function AisleChips({ selected, onSelect }: { selected: AisleId; onSelect: (id: AisleId) => void }) {
  return (
    <ScrollView horizontal style={styles.bleed} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {DISCOVER_AISLES.map((aisle) => {
        const on = aisle.id === selected;
        return (
          <Pressable
            key={aisle.id}
            style={[styles.chip, on && styles.chipOn]}
            onPress={() => onSelect(aisle.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={aisle.label}
          >
            <View style={[styles.icon, { backgroundColor: aisle.tint }]}>
              <Ionicons name={aisle.icon as keyof typeof Ionicons.glyphMap} size={rs(17)} color={ShelfColors.primary} />
            </View>
            <Text style={[styles.label, on && styles.labelOn]}>{aisle.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // DiscoverScreenLayout pads its content by rs(24); bleed the row to the screen edge.
  bleed: { marginHorizontal: -rs(24) },
  row: { gap: rs(8), paddingHorizontal: rs(24) },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    height: rs(44),
    paddingLeft: rs(6),
    paddingRight: rs(14),
    borderRadius: rp(999),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
  },
  chipOn: { backgroundColor: ShelfColors.primary, borderColor: ShelfColors.primary },
  icon: {
    width: rs(32),
    height: rs(32),
    borderRadius: rs(16),
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ShelfColors.text },
  labelOn: { color: "#FFFFFF" },
});
