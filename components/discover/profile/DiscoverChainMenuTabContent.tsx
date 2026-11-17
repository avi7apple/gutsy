import { MenuItemThumbnail } from "@/components/discover/profile/MenuItemThumbnail";
import { DiscoverGutsyScoreBadge } from "@/components/discover/DiscoverGutsyScoreBadge";
import { DiscoverProfileContentSkeleton } from "@/components/discover/profile/DiscoverProfileSkeleton";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { CHAIN_ALLERGEN_LABELS } from "@/lib/discover-menus";
import type { DiscoverMenuItemPreview } from "@/lib/discover-menus";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface DiscoverChainMenuTabContentProps {
  chainId: string;
  menuItems: DiscoverMenuItemPreview[];
  disclaimer?: string;
  isLoading: boolean;
  isPilotChain: boolean;
  onMenuItemPress: (menuItemId: string) => void;
}

function formatMacro(value: number | undefined, unit: string): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = unit === "mg" ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded}${unit}`;
}

function MenuMacroRow({ item }: { item: DiscoverMenuItemPreview }) {
  const parts = [
    formatMacro(item.calories, " cal"),
    item.protein_g != null ? `${formatMacro(item.protein_g, "g")} protein` : null,
    item.sodium_mg != null ? `${formatMacro(item.sodium_mg, "mg")} sodium` : null,
  ].filter(Boolean);

  if (parts.length === 0) return null;

  return (
    <Text style={styles.macros} numberOfLines={1}>
      {parts.join(" · ")}
    </Text>
  );
}

function AllergenChipRow({ item }: { item: DiscoverMenuItemPreview }) {
  const allergens = item.allergens ?? [];
  if (allergens.length === 0) return null;

  const label = allergens.map((a) => CHAIN_ALLERGEN_LABELS[a]).join(", ");

  return (
    <Text style={styles.allergenHint} numberOfLines={1}>
      Contains: {label}
    </Text>
  );
}

export function DiscoverChainMenuTabContent({
  chainId,
  menuItems,
  disclaimer,
  isLoading,
  isPilotChain,
  onMenuItemPress,
}: DiscoverChainMenuTabContentProps) {
  const handlePress = (item: DiscoverMenuItemPreview) => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onMenuItemPress(item.menuItemId);
  };

  if (!isPilotChain) {
    return (
      <View style={styles.wrap}>
        <View style={styles.empty}>
          <Ionicons name="restaurant-outline" size={rp(24)} color={ScanResultColors.textMuted} />
          <Text style={styles.emptyTitle}>Menu nutrition coming soon</Text>
          <Text style={styles.emptyBody}>
            We are expanding official menu coverage to more chains. Check back soon.
          </Text>
        </View>
      </View>
    );
  }

  if (isLoading && menuItems.length === 0) {
    return (
      <View style={styles.wrap}>
        {disclaimer ? <Text style={styles.disclaimer}>{disclaimer}</Text> : null}
        <View style={[styles.list, { paddingHorizontal: rs(14) }]}>
          <DiscoverProfileContentSkeleton variant="products" rows={6} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {disclaimer ? <Text style={styles.disclaimer}>{disclaimer}</Text> : null}

      {menuItems.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="cloud-offline-outline" size={rp(24)} color={ScanResultColors.textMuted} />
          <Text style={styles.emptyTitle}>Menu data unavailable</Text>
          <Text style={styles.emptyBody}>Pull to refresh to reload menu items.</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {menuItems.map((item, index) => (
            <View key={item.menuItemId}>
              <TouchableOpacity
                style={styles.row}
                onPress={() => handlePress(item)}
                activeOpacity={0.88}
              >
                <MenuItemThumbnail chainId={chainId} menuItemId={item.menuItemId} />
                <View style={styles.content}>
                  <Text style={styles.name} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {item.description ? (
                    <Text style={styles.description} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : item.servingDescription ? (
                    <Text style={styles.serving} numberOfLines={1}>
                      {item.servingDescription}
                    </Text>
                  ) : null}
                  <MenuMacroRow item={item} />
                  <AllergenChipRow item={item} />
                </View>
                {typeof item.gutScore === "number" ? (
                  <DiscoverGutsyScoreBadge score={item.gutScore} size="sm" />
                ) : (
                  <Ionicons name="chevron-forward" size={rp(16)} color="#C4C4C4" />
                )}
              </TouchableOpacity>
              {index < menuItems.length - 1 ? <View style={styles.divider} /> : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: rs(4),
  },
  disclaimer: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textMuted,
    lineHeight: rf(18),
    marginBottom: rs(12),
  },
  list: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E8E4DD",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: rs(14),
    paddingVertical: rs(12),
    gap: rs(12),
    minHeight: rs(72),
    backgroundColor: "#FFFFFF",
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: Fonts.productName,
    fontSize: rf(15),
    color: "#1A1A1A",
    lineHeight: rf(20),
  },
  description: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    marginTop: rs(2),
    lineHeight: rf(16),
  },
  serving: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    marginTop: rs(2),
  },
  macros: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: "#325C3A",
    marginTop: rs(4),
  },
  allergenHint: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    color: "#9A6B00",
    marginTop: rs(2),
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#ECEAE4",
    marginLeft: rs(78),
  },
  empty: {
    paddingVertical: rs(40),
    alignItems: "center",
    gap: rs(8),
  },
  emptyTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: "#1A1A1A",
  },
  emptyBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textMuted,
    lineHeight: rf(18),
    textAlign: "center",
    paddingHorizontal: rs(24),
  },
});
