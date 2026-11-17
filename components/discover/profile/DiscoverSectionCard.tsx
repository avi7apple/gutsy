import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface DiscoverSectionCardProps {
  title: string;
  children: React.ReactNode;
  footer?: string;
}

export function DiscoverSectionCard({ title, children, footer }: DiscoverSectionCardProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.card}>{children}</View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: rs(20),
  },
  label: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(11),
    letterSpacing: rp(0.6),
    textTransform: "uppercase",
    color: ScanResultColors.textMuted,
    marginBottom: rs(10),
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    padding: rs(14),
  },
  footer: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    color: ScanResultColors.textMuted,
    lineHeight: rf(15),
    marginTop: rs(8),
  },
});
