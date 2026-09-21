import { Stack } from "expo-router";
import { ensureDiscoverPreviewStorageHydrated } from "@/lib/discover-product-preview-storage";
import { useEffect } from "react";

export default function DiscoverStackLayout() {
  useEffect(() => {
    void ensureDiscoverPreviewStorageHydrated();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#FAF8F3" },
      }}
    />
  );
}
