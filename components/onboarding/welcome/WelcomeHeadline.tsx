import { Colors, Fonts } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

type WelcomeHeadlineProps = {
  line1: string;
  line2Accent: string;
  compact?: boolean;
};

export function WelcomeHeadline({ line1, line2Accent, compact = false }: WelcomeHeadlineProps) {
  return (
    <View style={styles.wrap}>
      <Text
        style={[styles.line1, compact && styles.line1Compact]}
        accessibilityRole="header"
      >
        {line1}
      </Text>
      <Text style={[styles.line2, compact && styles.line2Compact]}>{line2Accent}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  line1: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(32),
    lineHeight: rf(40),
    letterSpacing: -0.7,
    color: Colors.text,
    textAlign: "left",
  },
  line1Compact: {
    fontSize: rf(28),
    lineHeight: rf(36),
    letterSpacing: -0.5,
  },
  line2: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(32),
    lineHeight: rf(40),
    letterSpacing: -0.7,
    color: Colors.primary,
    textAlign: "left",
    marginTop: rs(2),
  },
  line2Compact: {
    fontSize: rf(28),
    lineHeight: rf(36),
    letterSpacing: -0.5,
  },
});
