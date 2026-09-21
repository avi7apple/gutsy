import { DiscoverDirectoryScreen } from "@/components/discover/DiscoverDirectoryScreen";
import { DiscoverRetailerCard } from "@/components/discover/DiscoverRetailerCard";
import { getDiscoverRetailers } from "@/lib/discover-content";
import { prefetchRetailerProductImages } from "@/lib/prefetch-discover-assets";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useMemo } from "react";

export default function DiscoverStoresScreen() {
  const router = useRouter();
  const retailers = useMemo(() => getDiscoverRetailers(), []);

  return (
    <>
      <StatusBar style="dark" />
      <DiscoverDirectoryScreen
        title="All stores"
        subtitle="Recalls and safety reports by retailer"
        onBack={() => router.back()}
      >
        {retailers.map((retailer) => (
          <DiscoverRetailerCard
            key={retailer.id}
            retailer={retailer}
            layout="list"
            onPress={(id) => {
              prefetchRetailerProductImages(id);
              router.push(`/discover/retailer/${id}` as const);
            }}
          />
        ))}
      </DiscoverDirectoryScreen>
    </>
  );
}
