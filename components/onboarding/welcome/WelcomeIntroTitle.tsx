import { Colors, Fonts } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

type WelcomeIntroTitleProps = {
  title: string;
  compact?: boolean;
};

export function WelcomeIntroTitle({ title, compact = false }: WelcomeIntroTitleProps) {
  return (
    <View style={styles.wrap}>
      <Text
        style={[styles.title, compact && styles.titleCompact]}
        accessibilityRole="header"
      >
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    marginBottom: rs(14),
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(30),
    lineHeight: rf(38),
    letterSpacing: -0.6,
    color: Colors.text,
    textAlign: "center",
  },
  titleCompact: {
    fontSize: rf(27),
    lineHeight: rf(34),
    letterSpacing: -0.5,
  },
});
