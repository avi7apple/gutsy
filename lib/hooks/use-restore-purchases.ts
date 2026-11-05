import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { useRouter } from "expo-router";
type Router = ReturnType<typeof useRouter>;

import { track } from "@/lib/analytics";
import { restorePurchasesForCurrentUser } from "@/lib/subscription-access";

export function useRestorePurchases(router: Router) {
  const [restoring, setRestoring] = useState(false);

  const handleRestore = useCallback(async () => {
    if (restoring) return;
    setRestoring(true);
    track("restore_started");
    try {
      const result = await restorePurchasesForCurrentUser();
      track("restore_finished", { result });
      if (result === "restored") {
        router.replace("/(tabs)");
        return;
      }

      if (result === "no-user") {
        Alert.alert(
          "Sign in to restore",
          "Create or sign into your Gutsy account to restore an existing subscription.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Sign In",
              onPress: () => router.replace("/create-account"),
            },
          ],
        );
        return;
      }

      Alert.alert(
        "No purchases found",
        "We couldn't find an active subscription on this Apple/Google account.",
      );
    } catch (error) {
      track("restore_finished", { result: "error" });
      Alert.alert(
        "Restore failed",
        error instanceof Error ? error.message : "Please try again in a moment.",
      );
    } finally {
      setRestoring(false);
    }
  }, [restoring, router]);

  return { restoring, handleRestore };
}
