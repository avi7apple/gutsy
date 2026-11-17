import { Colors } from "@/constants/theme";
import { getStatusBarTone, IS_TABLET_FRAMED, subscribeStatusBarTone } from "@/lib/tablet-frame";
import React, { useSyncExternalStore } from "react";
import { StyleSheet, useWindowDimensions, View, type ColorValue } from "react-native";

/** Beside the column while a dark screen (white status bar text) is showing. */
const DARK_SIDES = "#000000";

interface PhoneFrameProps {
  children: React.ReactNode;
  /**
   * Fill beside the column on iPad. Defaults to following the status bar: the
   * app background behind dark text, black behind white text.
   */
  sideColor?: ColorValue;
}

/**
 * On iPad, centers its children in the iPhone-shaped column the app is laid out
 * for (see lib/tablet-frame.ts). On iPhone it renders the children as they are.
 * Wraps the app root, and the content of anything iOS presents over the whole
 * window (React Native modals).
 */
export function PhoneFrame({ children, sideColor }: PhoneFrameProps) {
  // Already the column's width on iPad (Dimensions is patched).
  const { width } = useWindowDimensions();
  const tone = useSyncExternalStore(subscribeStatusBarTone, getStatusBarTone);
  if (!IS_TABLET_FRAMED) return <>{children}</>;
  const sides = sideColor ?? (tone === "light-text" ? DARK_SIDES : Colors.background);
  return (
    <View style={[styles.sides, { backgroundColor: sides }]} pointerEvents="box-none">
      <View style={[styles.column, { width }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  sides: { flex: 1, alignItems: "center" },
  column: { flex: 1, overflow: "hidden" },
});
