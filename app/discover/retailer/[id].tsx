import { DiscoverNotFound } from "@/components/discover/DiscoverNotFound";
import { DiscoverRetailerProfileScreen } from "@/components/discover/DiscoverRetailerProfileScreen";
import { getRetailerById } from "@/lib/discover-content";
import { buildDiscoverScanParams } from "@/lib/curated-product-resolve";
import { getNotableCasesForEntity, type DiscoverNotableCase } from "@/lib/discover-notable-cases";
import { useDiscoverEntityRecallsQuery } from "@/lib/hooks/use-discover-entity-recalls-query";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { useDiscoverRetailerProductsQuery } from "@/lib/hooks/use-discover-retailer-products-query";
import type { DiscoverEntityRecallHistory } from "@/lib/discover-entity-safety";
import type { BrandReport } from "@/lib/product-recalls";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useMemo, useState } from "react";

const EMPTY_SAFETY: DiscoverEntityRecallHistory = {
  activeRecalls: [],
  recallHistory: [],
  pastRecalls: [],
  isTracked: true,
  checkFailed: false,
};

export default function DiscoverRetailerScreen() {
  const hasPremiumAccess = usePremiumAccessGuard();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const retailer = getRetailerById(id ?? "");

  const {
    data: products = [],
    isLoading: isProductsQueryLoading,
    refreshProducts,
  } = useDiscoverRetailerProductsQuery(retailer);

  const [isRefreshing, setIsRefreshing] = useState(false);

  const {
    data: safetyData = EMPTY_SAFETY,
    isLoading: isRecallsLoading,
    refetch: refetchRecalls,
  } = useDiscoverEntityRecallsQuery(retailer?.id);

  const notableCases = useMemo(
    () => (retailer ? getNotableCasesForEntity(retailer.id) : []),
    [retailer],
  );

  const isLoading = isProductsQueryLoading && products.length === 0;

  const handleRefresh = useCallback(async () => {
    if (!retailer) return;
    setIsRefreshing(true);
    await Promise.all([refreshProducts(true), refetchRecalls()]);
    setIsRefreshing(false);
  }, [refreshProducts, refetchRecalls, retailer]);

  const handleRecallPress = useCallback(
    (report: BrandReport) => {
      router.push({
        pathname: "/recall-detail",
        params: buildRecallDetailRouteParams(report, { entityId: retailer?.id }),
      });
    },
    [router, retailer?.id],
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

  if (!retailer) {
    return <DiscoverNotFound label="store" />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <DiscoverRetailerProfileScreen
        retailer={retailer}
        products={products}
        safetyData={safetyData}
        notableCases={notableCases}
        isLoading={isLoading}
        isRecallsLoading={isRecallsLoading}
        isRefreshing={isRefreshing}
        onRefresh={() => void handleRefresh()}
        onBack={() => router.back()}
        onProductPress={(barcode) => {
          const product = products.find((item) => item.barcode === barcode);
          router.push({
            pathname: "/scan-result",
            params: buildDiscoverScanParams({
              barcode,
              name: product?.name,
              brand: product?.brand,
              imageUrl: product?.imageUrl,
            }, { viewOnly: true }),
          });
        }}
        onRecallPress={handleRecallPress}
        onCasePress={handleCasePress}
      />
    </>
  );
}
