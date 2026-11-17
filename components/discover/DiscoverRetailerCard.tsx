import { CachedImage } from "@/components/ui/CachedImage";
import { Fonts, Shadows } from "@/constants/theme";
import { LogoBadge } from "@/components/ui/LogoBadge";
import type { DiscoverRetailer } from "@/lib/discover-content";
import { getStoreLogoBackgroundColor, getStoreLogoSource } from "@/lib/logo-assets";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const LOGO_SIZE = 44;

interface DiscoverRetailerCardProps {
  retailer: DiscoverRetailer;
  onPress: (id: string) => void;
  /** `list` shows chevron — used on All stores */
  layout?: "grid" | "list";
}

export function DiscoverRetailerCard({
  retailer,
  onPress,
  layout = "grid",
}: DiscoverRetailerCardProps) {
  const accent = retailer.accentColor ?? "#325C3A";
  const logoSource = getStoreLogoSource(retailer.id);
  const logoBackground = getStoreLogoBackgroundColor(retailer.id);
  const showChevron = layout === "list";

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress(retailer.id);
  };

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={handlePress}
      activeOpacity={0.85}
    >
      <View style={[styles.logoWell, { backgroundColor: logoBackground }]}>
        {logoSource ? (
          <CachedImage
            source={logoSource}
            style={styles.logoImage}
            contentFit="cover"
            priority="high"
            recyclingKey={`store-${retailer.id}`}
            accessibilityLabel={`${retailer.title} logo`}
          />
        ) : (
          <LogoBadge
            label={retailer.title}
            source={null}
            accentColor={accent}
            size={LOGO_SIZE}
          />
        )}
      </View>
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>
          {retailer.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={layout === "grid" ? 2 : 2}>
          {retailer.subtitle}
        </Text>
      </View>
      {showChevron ? (
        <Ionicons name="chevron-forward" size={rp(18)} color="#9CA3AF" />
      ) : null}
    </TouchableOpacity>
  );
}

const logoWellSize = rs(LOGO_SIZE);

const styles = StyleSheet.create({
  card: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(12),
    gap: rs(10),
    minHeight: rs(76),
    ...Shadows.sm,
  },
  logoWell: {
    width: logoWellSize,
    height: logoWellSize,
    borderRadius: rs(10),
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  logoImage: {
    width: "100%",
    height: "100%",
  },
  content: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#1A1A1A",
    marginBottom: rs(2),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    color: "#6B7280",
    lineHeight: rf(15),
  },
});
