import { Fonts } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface DiscoverGutsyScoreBadgeProps {
  score: number;
  size?: "md" | "sm";
}

export function DiscoverGutsyScoreBadge({
  score,
  size = "md",
}: DiscoverGutsyScoreBadgeProps) {
  const rounded = Math.round(Math.min(100, Math.max(0, score)));
  const { bg, text } = getScoreRiskBadgeStyles(rounded);
  const isSmall = size === "sm";

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: bg,
          paddingHorizontal: isSmall ? rs(10) : rs(12),
          paddingVertical: isSmall ? rs(4) : rs(5),
          borderRadius: isSmall ? rs(8) : rs(10),
        },
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: text, fontSize: isSmall ? rf(13) : rf(16) },
        ]}
      >
        {rounded}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontFamily: Fonts.scoreNumber,
  },
});
