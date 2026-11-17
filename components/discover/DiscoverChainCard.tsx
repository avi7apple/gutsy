import { CachedImage } from "@/components/ui/CachedImage";
import { Fonts, Shadows } from "@/constants/theme";
import { LogoBadge } from "@/components/ui/LogoBadge";
import type { DiscoverChainGuide } from "@/lib/discover-content";
import {
  getRestaurantLogoBackgroundColor,
  getRestaurantLogoSource,
} from "@/lib/logo-assets";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const LOGO_SIZE = 44;
const ACCENT = "#325C3A";

interface DiscoverChainCardProps {
  chain: DiscoverChainGuide;
  onPress: (id: string) => void;
  /** `list` shows chevron — used on All restaurants */
  layout?: "grid" | "list";
}

export function DiscoverChainCard({
  chain,
  onPress,
  layout = "grid",
}: DiscoverChainCardProps) {
  const logoSource = getRestaurantLogoSource(chain.id);
  const logoBackground = getRestaurantLogoBackgroundColor(chain.id);
  const accent = chain.accentColor ?? ACCENT;

  const showChevron = layout === "list";

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress(chain.id);
  };

  return (
    <TouchableOpacity
      style={[styles.card, layout === "list" && styles.cardList]}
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
            recyclingKey={`chain-${chain.id}`}
            accessibilityLabel={`${chain.name} logo`}
          />
        ) : (
          <LogoBadge
            label={chain.name}
            source={null}
            accentColor={accent}
            size={LOGO_SIZE}
          />
        )}
      </View>
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>
          {chain.name}
        </Text>
        <Text style={styles.subtitle} numberOfLines={2}>
          {chain.subtitle}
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
  cardList: {
    marginBottom: rs(10),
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
