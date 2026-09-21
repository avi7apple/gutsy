import { ScanResultColors } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

interface ScanResultCTAsProps {
  onScanAgain?: () => void;
  onContinue?: () => void;
}

export function ScanResultCTAs({ onScanAgain, onContinue }: ScanResultCTAsProps) {
  if (onContinue) {
    return (
      <View style={styles.wrap}>
        <Pressable style={[styles.btn, styles.primaryBtn]} onPress={onContinue}>
          <Text style={styles.primaryText}>Continue</Text>
        </Pressable>
      </View>
    );
  }

  if (!onScanAgain) return null;

  return (
    <View style={styles.wrap}>
      <Pressable style={[styles.btn, styles.scanBtn]} onPress={onScanAgain}>
        <Ionicons name="scan-outline" size={20} color={ScanResultColors.primary} />
        <Text style={styles.scanText}>Scan another product</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 60,
    borderRadius: 14,
    minHeight: 44,
  },
  primaryBtn: { backgroundColor: ScanResultColors.primary },
  primaryText: { fontSize: 15, fontWeight: "600", color: "#FFFFFF" },
  scanBtn: {
    backgroundColor: ScanResultColors.card,
    borderWidth: 1.5,
    borderColor: ScanResultColors.primary,
  },
  scanText: { fontSize: 15, fontWeight: "600", color: ScanResultColors.primary },
});
