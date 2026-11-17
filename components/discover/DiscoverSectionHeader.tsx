import { Fonts } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import * as Haptics from "expo-haptics";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface DiscoverSectionHeaderProps {
  title: string;
  seeMoreLabel?: string;
  onSeeMore?: () => void;
}

export function DiscoverSectionHeader({
  title,
  seeMoreLabel = "See more",
  onSeeMore,
}: DiscoverSectionHeaderProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      {onSeeMore ? (
        <TouchableOpacity
          onPress={() => {
            if (process.env.EXPO_OS === "ios") {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }
            onSeeMore();
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.seeMore}>{seeMoreLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: rs(12),
  },
  title: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(11),
    letterSpacing: rp(0.6),
    textTransform: "uppercase",
    color: "#6B7280",
    flex: 1,
  },
  seeMore: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    color: "#325C3A",
  },
});
