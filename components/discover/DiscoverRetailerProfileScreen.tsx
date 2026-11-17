import { FadeIn } from "@/components/SkeletonCard";
import { DiscoverProfileHero } from "@/components/discover/profile/DiscoverProfileHero";
import { DiscoverProfilePageSkeleton } from "@/components/discover/profile/DiscoverProfileSkeleton";
import { DiscoverSafetyTabContent } from "@/components/discover/profile/DiscoverSafetyTabContent";
import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverRetailer } from "@/lib/discover-content";
import type { DiscoverNotableCase } from "@/lib/discover-notable-cases";
import type { DiscoverProductPreview } from "@/lib/discover-product-preview";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import {
  getStoreLogoBackgroundColor,
  getStoreLogoSource,
} from "@/lib/logo-assets";
import type { DiscoverEntityRecallHistory } from "@/lib/discover-entity-safety";
import type { BrandReport } from "@/lib/product-recalls";
import { handleDiscoverSafetyScrollLoadMore } from "@/lib/hooks/use-discover-safety-pagination";
import { Ionicons } from "@expo/vector-icons";
import React, { useRef } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SCREEN_BG = "#FAF8F3";

interface DiscoverRetailerProfileScreenProps {
  retailer: DiscoverRetailer;
  products: DiscoverProductPreview[];
  safetyData: DiscoverEntityRecallHistory;
  notableCases: DiscoverNotableCase[];
  isLoading: boolean;
  isRecallsLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
  onProductPress: (barcode: string) => void;
  onRecallPress: (report: BrandReport) => void;
  onCasePress: (notableCase: DiscoverNotableCase) => void;
}

export function DiscoverRetailerProfileScreen({
  retailer,
  products,
  safetyData,
  notableCases,
  isLoading,
  isRecallsLoading,
  isRefreshing,
  onRefresh,
  onBack,
  onProductPress,
  onRecallPress,
  onCasePress,
}: DiscoverRetailerProfileScreenProps) {
  const insets = useSafeAreaInsets();
  const safetyLoadMoreRef = useRef<(() => void) | null>(null);

  const handleTabScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    handleDiscoverSafetyScrollLoadMore(event, safetyLoadMoreRef.current, true);
  };

  const logoSource = getStoreLogoSource(retailer.id);
  const logoBackground = getStoreLogoBackgroundColor(retailer.id);

  const showPageSkeleton = isLoading && !isRefreshing && products.length === 0;

  const { activeRecalls, pastRecalls, recallHistory, isTracked, checkFailed } = safetyData;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.navBar}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={rp(22)} color="#1A1A1A" />
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          {retailer.title}
        </Text>
        <View style={styles.navSpacer} />
      </View>

      {showPageSkeleton ? (
        <DiscoverProfilePageSkeleton tabCount={1} />
      ) : (
        <FadeIn visible style={styles.content}>
          <DiscoverProfileHero
            name={retailer.title}
            subtitle={retailer.subtitle}
            about={retailer.about}
            accentColor={retailer.accentColor}
            logoSource={logoSource}
            logoBackground={logoBackground}
            productCount={products.length}
            activeRecallCount={activeRecalls.length}
            recallCount={recallHistory.length}
            caseCount={notableCases.length}
            recallsLoading={isRecallsLoading}
            brandChips={retailer.storeBrandNames}
          />

          <ScrollView
            style={styles.tabScroll}
            contentContainerStyle={[
              styles.tabContent,
              { paddingBottom: insets.bottom + rs(32) },
            ]}
            onScroll={handleTabScroll}
            scrollEventThrottle={200}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={onRefresh}
                tintColor="#325C3A"
              />
            }
            showsVerticalScrollIndicator={false}
          >
            <DiscoverSafetyTabContent
              activeRecalls={activeRecalls}
              pastRecalls={pastRecalls}
              recallHistory={recallHistory}
              notableCases={notableCases}
              isRecallsLoading={isRecallsLoading}
              isTracked={isTracked}
              checkFailed={checkFailed}
              entityId={retailer.id}
              entityLabel={retailer.title}
              loadMoreRef={safetyLoadMoreRef}
              onRecallPress={onRecallPress}
              onCasePress={onCasePress}
            />
          </ScrollView>
        </FadeIn>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  content: {
    flex: 1,
  },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: rs(16),
    paddingBottom: rs(2),
  },
  backButton: {
    width: rs(36),
    height: rs(36),
    alignItems: "center",
    justifyContent: "center",
    marginLeft: rs(-4),
  },
  navTitle: {
    flex: 1,
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: rp(0.5),
  },
  navSpacer: {
    width: rs(32),
  },
  tabScroll: {
    flex: 1,
  },
  tabContent: {
    paddingHorizontal: rs(20),
    paddingTop: rs(12),
  },
});
