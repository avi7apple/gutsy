import { Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import { isShortScreen, rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Defs, RadialGradient, Rect, Stop, Svg } from "react-native-svg";

const CTA_GRADIENT = [Colors.primaryLight, Colors.primary] as const;
const GLOW_COLOR = Colors.primary;

interface HomeScanHeroCardProps {
  onScanPress: () => void;
  animatedStyle?: object;
}

export function HomeScanHeroCard({ onScanPress, animatedStyle }: HomeScanHeroCardProps) {
  // Sizes scale with width, so only the shorter SE-style screens need the tight layout.
  const isSmallScreen = isShortScreen;
  const isCompactScreen = isShortScreen;

  const scanLineY = useSharedValue(0);
  const iconPulse = useSharedValue(1);

  const scanLineTravel = rs(28);

  useEffect(() => {
    scanLineY.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1700, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    iconPulse.value = withRepeat(
      withSequence(
        withTiming(1.04, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [iconPulse, scanLineY]);

  const scanLineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLineY.value * scanLineTravel }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconPulse.value }],
  }));

  const handlePress = () => {
    if (process.env.EXPO_OS === "ios") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onScanPress();
  };

  return (
    <Animated.View style={[styles.card, animatedStyle]}>
      <View style={styles.cornerAccentWrap} pointerEvents="none">
        <Svg width={100} height={100} style={styles.cornerAccentSvg}>
          <Defs>
            <RadialGradient id="homeHeroGlow" cx="100%" cy="0%" rx="1" ry="1" fx="100%" fy="0%">
              <Stop offset="0" stopColor={GLOW_COLOR} stopOpacity={0.14} />
              <Stop offset="1" stopColor={GLOW_COLOR} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={100} height={100} fill="url(#homeHeroGlow)" />
        </Svg>
      </View>

      <View style={[styles.content, isCompactScreen ? styles.contentCompact : undefined]}>
        <Animated.View style={[styles.iconWrap, iconStyle]}>
          <View style={styles.iconInner}>
            <Animated.View style={[styles.scanLine, scanLineStyle]} />
            <Ionicons name="barcode-outline" size={rf(32)} color={Colors.primary} />
          </View>
        </Animated.View>

        <Text style={[styles.title, isSmallScreen ? styles.titleSmall : undefined]}>
          Find cleaner food
        </Text>
        <Text style={[styles.subtitle, isSmallScreen ? styles.subtitleSmall : undefined]}>
          Scan barcodes to decode ingredients and discover better swaps
        </Text>

        <TouchableOpacity
          style={styles.ctaWrap}
          onPress={handlePress}
          activeOpacity={0.9}
        >
          <LinearGradient
            colors={[CTA_GRADIENT[0], CTA_GRADIENT[1]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.ctaGradient}
          >
            <Ionicons name="camera" size={rp(20)} color="#FFFFFF" />
            <Text style={styles.ctaLabel}>Scan a product</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(20),
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    marginBottom: rs(Spacing.lg),
    overflow: "hidden",
    ...Shadows.md,
  },
  cornerAccentWrap: {
    position: "absolute",
    top: 0,
    right: 0,
    width: rp(100),
    height: rp(100),
  },
  cornerAccentSvg: {
    position: "absolute",
    top: 0,
    right: 0,
  },
  content: {
    padding: rs(Spacing.xxl),
    alignItems: "center",
  },
  contentCompact: {
    padding: rs(Spacing.xl),
  },
  iconWrap: {
    marginBottom: rs(Spacing.lg),
  },
  iconInner: {
    width: rs(72),
    height: rs(72),
    borderRadius: rs(18),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  scanLine: {
    position: "absolute",
    top: rs(10),
    left: rs(12),
    right: rs(12),
    height: rp(2),
    backgroundColor: Colors.accent,
    borderRadius: rp(1),
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(22),
    color: "#1A1A1A",
    textAlign: "center",
    lineHeight: rf(30),
    marginBottom: rs(Spacing.sm),
  },
  titleSmall: {
    fontSize: rf(20),
    lineHeight: rf(28),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: rf(22),
    paddingHorizontal: rs(Spacing.sm),
  },
  subtitleSmall: {
    fontSize: rf(13),
    lineHeight: rf(20),
  },
  ctaWrap: {
    alignSelf: "stretch",
    marginTop: rs(Spacing.xl),
    borderRadius: rs(16),
    overflow: "hidden",
    ...Shadows.md,
  },
  ctaGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    paddingVertical: rs(16),
    paddingHorizontal: rs(Spacing.lg),
    borderRadius: rs(16),
    minHeight: rs(52),
  },
  ctaLabel: {
    fontFamily: Fonts.button,
    fontSize: rf(15),
    color: "#FFFFFF",
  },
});
