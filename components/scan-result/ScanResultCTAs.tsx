import { Fonts, ScanResultColors } from "@/constants/theme";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { DesignIcon } from "./DesignIcons";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";

interface ScanResultCTAsProps {
  onScanAgain?: () => void;
  onContinue?: () => void;
}

/** The main action of the page: a filled green pill (also used as the sticky bottom bar). */
export function ScanResultCTAs({ onScanAgain, onContinue }: ScanResultCTAsProps) {
  if (onContinue) {
    return (
      <View style={styles.wrap}>
        <Pressable style={styles.btn} onPress={onContinue} accessibilityRole="button">
          <Text style={styles.text}>Continue</Text>
        </Pressable>
      </View>
    );
  }

  if (!onScanAgain) return null;

  return (
    <View style={styles.wrap}>
      <Pressable style={styles.btn} onPress={onScanAgain} accessibilityRole="button">
        <DesignIcon name="scan" color="#FFFFFF" size={rp(20)} strokeWidth={2.2} />
        <Text style={styles.text}>Scan next product</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: rs(10), width: "100%", maxWidth: rp(640) },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    height: rs(54),
    borderRadius: rs(27),
    backgroundColor: ScanResultColors.primary,
    shadowColor: ScanResultColors.primary,
    shadowOpacity: 0.3,
    shadowRadius: rp(12),
    shadowOffset: { width: rs(0), height: rs(8) },
  },
  text: { fontFamily: Fonts.scoreNumber, fontSize: rf(16), color: "#FFFFFF" },
});
