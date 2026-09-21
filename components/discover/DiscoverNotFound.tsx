import { Colors, Fonts } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const DISCOVER_BG = "#FAF8F3";

/**
 * Shown instead of a blank screen when a Discover detail route's [id] param
 * doesn't resolve to a known entity (stale link, bad deep link, renamed slug).
 */
export function DiscoverNotFound({ label = "item" }: { label?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top + rs(16) }]}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/discover"))}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      >
        <Ionicons name="chevron-back" size={rf(24)} color={Colors.text} />
      </TouchableOpacity>
      <View style={styles.content}>
        <Ionicons name="search-outline" size={rf(40)} color={Colors.textSecondary} />
        <Text style={styles.title}>We couldn&apos;t find that {label}</Text>
        <Text style={styles.subtitle}>
          It may have moved or no longer exists. Try going back and searching again.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DISCOVER_BG,
  },
  backButton: {
    paddingHorizontal: rs(16),
    paddingVertical: rs(8),
    alignSelf: "flex-start",
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: rs(32),
    gap: rs(10),
  },
  title: {
    fontFamily: Fonts.productName,
    fontSize: rf(17),
    color: Colors.text,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: rf(20),
  },
});
