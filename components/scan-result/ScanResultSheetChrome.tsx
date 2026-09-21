import { ScanResultColors } from "@/constants/theme";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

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
    paddingTop: 12,
    paddingBottom: 8,
    minHeight: 32,
  },
  pressZone: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  handle: {
    width: 56,
    height: 5,
    borderRadius: 999,
    backgroundColor: ScanResultColors.border,
  },
});

