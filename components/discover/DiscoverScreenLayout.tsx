import { Fonts } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import React, { useEffect } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const DISCOVER_BG = "#FAF8F3";

interface DiscoverScreenLayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
}

export function DiscoverScreenLayout({
  children,
  title = "Discover",
  subtitle = "Find cleaner products in stores and restaurants",
  headerRight,
}: DiscoverScreenLayoutProps) {
  const insets = useSafeAreaInsets();
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(16);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
    translateY.value = withTiming(0, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [opacity, translateY]);

  const headerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Animated.View style={[styles.header, headerStyle]}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        {headerRight}
      </Animated.View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + rs(100) },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: DISCOVER_BG,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: rs(24),
    paddingTop: rs(12),
    paddingBottom: rs(8),
  },
  headerText: {
    flex: 1,
    paddingRight: rs(12),
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    color: "#1A1A1A",
    letterSpacing: -0.5,
    marginBottom: rs(4),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#6B7280",
    lineHeight: rf(20),
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: rs(24),
    paddingTop: rs(8),
  },
});
