import { Colors, Fonts } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

type WelcomeReviewsProps = {
  socialProof: string;
  compact?: boolean;
};

export function WelcomeReviews({ socialProof, compact = false }: WelcomeReviewsProps) {
  return (
    <View style={styles.wrap}>
      <View style={[styles.badgeRow, compact && styles.badgeRowCompact]}>
        <Ionicons name="shield-checkmark-outline" size={compact ? rf(16) : rf(18)} color={Colors.primary} />
        <Text style={[styles.badgeText, compact && styles.badgeTextCompact]}>
          Science-backed ingredient analysis
        </Text>
      </View>
      <Text style={[styles.socialProof, compact && styles.socialProofCompact]}>
        {socialProof}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    width: "100%",
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
    backgroundColor: `${Colors.primary}10`,
    borderRadius: rs(20),
    paddingHorizontal: rs(14),
    paddingVertical: rs(7),
    marginBottom: rs(14),
    borderWidth: 1,
    borderColor: `${Colors.primary}20`,
  },
  badgeRowCompact: {
    paddingHorizontal: rs(12),
    paddingVertical: rs(6),
    marginBottom: rs(10),
  },
  badgeText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.primary,
    fontWeight: "600",
  },
  badgeTextCompact: {
    fontSize: rf(12),
  },
  socialProof: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(23),
    color: Colors.textSecondary,
    textAlign: "center",
    maxWidth: rs(300),
    paddingHorizontal: rs(12),
  },
  socialProofCompact: {
    fontSize: rf(14),
    lineHeight: rf(21),
    maxWidth: rs(280),
  },
});
