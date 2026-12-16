import { DiscoverNotFound } from "@/components/discover/DiscoverNotFound";
import { DiscoverProductListScreen } from "@/components/discover/DiscoverProductListScreen";
import { getCategoryById } from "@/lib/discover-content";
import { buildDiscoverScanParams } from "@/lib/curated-product-resolve";
import { prefetchBarcodeScan } from "@/lib/discover-scan-prefetch";
import { useDiscoverCategoryProductsQuery } from "@/lib/hooks/use-discover-category-products-query";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { warmUpConnections } from "@/lib/product-lookup";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect } from "react";

export default function DiscoverCategoryScreen() {
  const hasPremiumAccess = usePremiumAccessGuard();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const category = getCategoryById(id ?? "");

  const { products, isLoading, isRefreshing, refresh } = useDiscoverCategoryProductsQuery(category);

  useEffect(() => {
    warmUpConnections();
  }, []);

  const handleProductPress = useCallback(
    (barcode: string) => {
      const product = products.find((p) => p.barcode === barcode);
      const scanParams = buildDiscoverScanParams({
        barcode,
        name: product?.name,
        brand: product?.brand,
        imageUrl: product?.imageUrl,
        gutScore: product?.gutScore,
        scoreConfidence: product?.scoreConfidence,
      }, { viewOnly: true });
      // The page resolves with the name in the route (a curated identity), so the
      // prefetch must use that same identity for the page to join it.
      prefetchBarcodeScan(
        scanParams.barcode,
        scanParams.productName
          ? { name: scanParams.productName, brand: scanParams.brandName, imageUrl: product?.imageUrl }
          : product
            ? { name: product.name, brand: product.brand, imageUrl: product.imageUrl }
            : undefined,
        { curated: Boolean(scanParams.productName), via: "category tap" },
      );
      router.push({
        pathname: "/scan-result",
        params: scanParams,
      });
    },
    [products, router],
  );

  if (!hasPremiumAccess) return null;

  if (!category) {
    return <DiscoverNotFound label="category" />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <DiscoverProductListScreen
        title={category.title}
        subtitle={category.subtitle}
        products={products}
        isLoading={isLoading}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        onBack={() => router.back()}
        onProductPress={handleProductPress}
        showGutScores
      />
    </>
  );
}
