import { ScanResultColors } from "@/constants/theme";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { rp } from "@/lib/hooks/use-responsive";

interface ScanResultSheetChromeProps {
  panHandlers?: any;
  onPress: () => void;
}

export function ScanResultSheetChrome({ panHandlers, onPress }: ScanResultSheetChromeProps) {
  return (
    <View style={styles.handleZone} {...(panHandlers as any)}>
      <Pressable onPress={onPress} hitSlop={16} style={styles.pressZone}>
        <View style={styles.handle} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  handleZone: {
    alignItems: "center",
    paddingTop: rp(12),
    paddingBottom: rp(8),
    minHeight: rp(32),
  },
  pressZone: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: rp(4),
  },
  handle: {
    width: rp(56),
    height: rp(5),
    borderRadius: rp(999),
    backgroundColor: ScanResultColors.border,
  },
});

