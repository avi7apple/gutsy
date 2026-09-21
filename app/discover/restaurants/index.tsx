import { DiscoverChainCard } from "@/components/discover/DiscoverChainCard";
import { DiscoverDirectoryScreen } from "@/components/discover/DiscoverDirectoryScreen";
import { getDiscoverChains } from "@/lib/discover-content";
import { prefetchChainMenuImages } from "@/lib/prefetch-discover-assets";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useMemo } from "react";

export default function DiscoverRestaurantsScreen() {
  const router = useRouter();
  const chains = useMemo(() => getDiscoverChains(), []);

  return (
    <>
      <StatusBar style="dark" />
      <DiscoverDirectoryScreen
        title="All restaurants"
        subtitle="Order smarter when eating out"
        onBack={() => router.back()}
      >
        {chains.map((chain) => (
          <DiscoverChainCard
            key={chain.id}
            chain={chain}
            layout="list"
            onPress={(chainId) => {
              prefetchChainMenuImages(chainId);
              router.push(`/discover/chain/${chainId}` as const);
            }}
          />
        ))}
      </DiscoverDirectoryScreen>
    </>
  );
}
