import { OnboardingDevNav } from "@/components/onboarding/OnboardingDevNav";
import { ONBOARDING_DEV_NAV_ENABLED } from "@/lib/onboarding-dev-nav";
import { saveOnboardingLastRoute } from "@/lib/onboarding-progress";
import { Stack, usePathname } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";

export default function OnboardingLayout() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname?.startsWith("/onboarding/")) {
      void saveOnboardingLastRoute(pathname);
    }
  }, [pathname]);

  return (
    <View style={{ flex: 1 }}>
      <Stack
        screenOptions={({ route }) => ({
          headerShown: false,
          contentStyle: { backgroundColor: "#FAF8F3" },
          animation: "slide_from_right",
          gestureEnabled: route.name !== "building-profile",
        })}
      />
      {ONBOARDING_DEV_NAV_ENABLED ? <OnboardingDevNav /> : null}
    </View>
  );
}
