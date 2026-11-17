import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface HomeSectionLabelProps {
  title: string;
  style?: object;
}

export function HomeSectionLabel({ title, style }: HomeSectionLabelProps) {
  return (
    <View style={[styles.wrap, style]}>
      <Text style={styles.label}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: rs(12),
  },
  label: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(11),
    letterSpacing: rp(0.6),
    textTransform: "uppercase",
    color: ScanResultColors.textMuted,
  },
});
