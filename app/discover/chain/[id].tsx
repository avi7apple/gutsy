import { DiscoverChainProfileScreen } from "@/components/discover/DiscoverChainProfileScreen";
import { DiscoverNotFound } from "@/components/discover/DiscoverNotFound";
import { getChainById } from "@/lib/discover-content";
import { getNotableCasesForEntity, type DiscoverNotableCase } from "@/lib/discover-notable-cases";
import { prefetchChainMenuImages, prefetchMenuItemImage } from "@/lib/prefetch-discover-assets";
import { useDiscoverChainMenuQuery } from "@/lib/hooks/use-discover-chain-menu-query";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { useDiscoverEntityRecallsQuery } from "@/lib/hooks/use-discover-entity-recalls-query";
import type { DiscoverEntityRecallHistory } from "@/lib/discover-entity-safety";
import type { BrandReport } from "@/lib/product-recalls";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useState } from "react";

const EMPTY_SAFETY: DiscoverEntityRecallHistory = {
  activeRecalls: [],
  recallHistory: [],
  pastRecalls: [],
  isTracked: true,
  checkFailed: false,
};

export default function DiscoverChainScreen() {
  const hasPremiumAccess = usePremiumAccessGuard();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const guide = getChainById(id ?? "");

  const [isRefreshing, setIsRefreshing] = useState(false);

  const {
    data: menuItems = [],
    isLoading: isMenuLoading,
    refetch: refetchMenu,
  } = useDiscoverChainMenuQuery(guide);

  const {
    data: safetyData = EMPTY_SAFETY,
    isLoading: isRecallsLoading,
    refetch: refetchRecalls,
  } = useDiscoverEntityRecallsQuery(guide?.id);

  const notableCases = useMemo(
    () => (guide ? getNotableCasesForEntity(guide.id) : []),
    [guide],
  );

  useEffect(() => {
    if (guide?.id) {
      prefetchChainMenuImages(guide.id);
    }
  }, [guide?.id]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([refetchRecalls(), refetchMenu()]);
    setIsRefreshing(false);
  }, [refetchRecalls, refetchMenu]);

  const handleRecallPress = useCallback(
    (report: BrandReport) => {
      router.push({
        pathname: "/recall-detail",
        params: buildRecallDetailRouteParams(report, { entityId: guide?.id }),
      });
    },
    [router, guide?.id],
  );

  const handleCasePress = useCallback(
    (notableCase: DiscoverNotableCase) => {
      router.push({
        pathname: "/case-detail",
        params: { caseId: notableCase.id },
      });
    },
    [router],
  );

  if (!hasPremiumAccess) return null;

  if (!guide) {
    return <DiscoverNotFound label="restaurant" />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <DiscoverChainProfileScreen
        guide={guide}
        menuItems={menuItems}
        safetyData={safetyData}
        notableCases={notableCases}
        isMenuLoading={isMenuLoading}
        isRecallsLoading={isRecallsLoading}
        isRefreshing={isRefreshing}
        onRefresh={() => void handleRefresh()}
        onBack={() => router.back()}
        onMenuItemPress={(menuItemId) => {
          prefetchMenuItemImage(guide.id, menuItemId);
          router.push({
            pathname: "/scan-result",
            params: { chainId: guide.id, menuItemId, viewOnly: "1" },
          });
        }}
        onRecallPress={handleRecallPress}
        onCasePress={handleCasePress}
      />
    </>
  );
}
