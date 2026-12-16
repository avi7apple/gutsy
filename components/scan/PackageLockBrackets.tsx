/**
 * Green corner brackets that snap onto the package the phone spotted (on-device
 * Photo mode). Same corner shape as the scan frame, so it reads as the frame
 * jumping onto the product.
 */
import { Colors } from "@/constants/theme";
import { rp, rs } from "@/lib/hooks/use-responsive";
import React, { useEffect, useRef } from "react";
import { Animated, Dimensions, Easing, StyleSheet } from "react-native";
import type { PackageBox } from "./ScanCamera";

/** Breathing room around the package, and a floor so tiny boxes still look like brackets. */
const PAD = rs(10);
const MIN_SIDE = rs(96);

export function PackageLockBrackets({ box }: { box: PackageBox }) {
  const scale = useRef(new Animated.Value(1.12)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    scale.setValue(1.12);
    opacity.setValue(0);
    Animated.parallel([
      Animated.timing(scale, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: true }),
    ]).start();
  }, [box, opacity, scale]);

  const screen = Dimensions.get("window");
  const width = Math.max(MIN_SIDE, box.width + PAD * 2);
  const height = Math.max(MIN_SIDE, box.height + PAD * 2);
  const left = Math.min(Math.max(0, box.x + box.width / 2 - width / 2), Math.max(0, screen.width - width));
  const top = Math.min(Math.max(0, box.y + box.height / 2 - height / 2), Math.max(0, screen.height - height));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.box, { left, top, width, height, opacity, transform: [{ scale }] }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.corner, styles.topLeft]} />
      <Animated.View style={[styles.corner, styles.topRight]} />
      <Animated.View style={[styles.corner, styles.bottomLeft]} />
      <Animated.View style={[styles.corner, styles.bottomRight]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { position: "absolute", zIndex: 4 },
  corner: {
    position: "absolute",
    width: rs(28),
    height: rs(28),
    borderColor: Colors.success,
    borderWidth: 4,
  },
  topLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: rp(12) },
  topRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: rp(12) },
  bottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: rp(12) },
  bottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: rp(12) },
});
