import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverCategory } from "@/lib/discover-content";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const IMAGE_SIZE = 44;
const ACCENT = "#325C3A";

interface DiscoverCategoryTileProps {
  category: DiscoverCategory;
  onPress: (id: string) => void;
}

export function DiscoverCategoryTile({ category, onPress }: DiscoverCategoryTileProps) {
  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress(category.id);
  };

  return (
    <TouchableOpacity
      style={styles.tile}
      onPress={handlePress}
      activeOpacity={0.85}
    >
      <View style={styles.imageWell}>
        <Ionicons name={category.icon} size={rs(22)} color={ACCENT} />
      </View>
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>
          {category.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={2}>
          {category.subtitle}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const imageWellSize = rs(IMAGE_SIZE);

const styles = StyleSheet.create({
  tile: {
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: rp(1) },
    shadowOpacity: 0.06,
    shadowRadius: rp(3),
    elevation: 2,
  },
  imageWell: {
    width: imageWellSize,
    height: imageWellSize,
    borderRadius: rs(10),
    backgroundColor: `${ACCENT}12`,
    overflow: "hidden",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: "#1A1A1A",
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: "#6B7280",
    marginTop: rs(2),
    lineHeight: rf(16),
  },
});
