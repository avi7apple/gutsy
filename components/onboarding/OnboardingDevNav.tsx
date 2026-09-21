import {
  getOnboardingDevNextRoute,
  getOnboardingDevPrevRoute,
  getOnboardingDevRouteIndex,
  ONBOARDING_DEV_NAV_ENABLED,
  ONBOARDING_DEV_ROUTE_ORDER,
} from "@/lib/onboarding-dev-nav";
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter, type Href } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#325C3A";

export function OnboardingDevNav() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  if (!ONBOARDING_DEV_NAV_ENABLED) return null;

  const index = getOnboardingDevRouteIndex(pathname);
  const prevRoute = getOnboardingDevPrevRoute(pathname);
  const nextRoute = getOnboardingDevNextRoute(pathname);
  const onFlow = index >= 0;

  const go = (route: string) => {
    router.replace(route as Href);
  };

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View style={[styles.badge, { top: insets.top + 8 }]} pointerEvents="none">
        <Text style={styles.badgeText}>DEV NAV</Text>
        {onFlow ? (
          <Text style={styles.badgeStep}>
            {index + 1}/{ONBOARDING_DEV_ROUTE_ORDER.length}
          </Text>
        ) : (
          <Text style={styles.badgeStep}>off flow</Text>
        )}
      </View>

      <Pressable
        style={[
          styles.arrow,
          styles.arrowLeft,
          { bottom: insets.bottom + 24 },
          !prevRoute && styles.arrowDisabled,
        ]}
        onPress={() => prevRoute && go(prevRoute)}
        disabled={!prevRoute}
        accessibilityLabel="Previous onboarding screen"
      >
        <Ionicons name="chevron-back" size={28} color={prevRoute ? "#FFF" : "#AAA"} />
      </Pressable>

      <Pressable
        style={[
          styles.arrow,
          styles.arrowRight,
          { bottom: insets.bottom + 24 },
          !nextRoute && styles.arrowDisabled,
        ]}
        onPress={() => nextRoute && go(nextRoute)}
        disabled={!nextRoute}
        accessibilityLabel="Next onboarding screen"
      >
        <Ionicons name="chevron-forward" size={28} color={nextRoute ? "#FFF" : "#AAA"} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 9999,
    elevation: 9999,
  },
  badge: {
    position: "absolute",
    alignSelf: "center",
    backgroundColor: "rgba(50, 92, 58, 0.88)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignItems: "center",
  },
  badgeText: {
    color: "#FFF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  badgeStep: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 10,
    fontWeight: "600",
    marginTop: 1,
  },
  arrow: {
    position: "absolute",
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
  },
  arrowLeft: {
    left: 16,
  },
  arrowRight: {
    right: 16,
  },
  arrowDisabled: {
    backgroundColor: "rgba(0,0,0,0.12)",
  },
});
