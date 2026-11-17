import { FadeIn } from "@/components/SkeletonCard";
import { DiscoverChainMenuTabContent } from "@/components/discover/profile/DiscoverChainMenuTabContent";
import { DiscoverProfileHero } from "@/components/discover/profile/DiscoverProfileHero";
import {
  DiscoverProfileTabBar,
  type DiscoverProfileTab,
  type DiscoverProfileTabId,
} from "@/components/discover/profile/DiscoverProfileTabBar";
import { DiscoverSafetyTabContent } from "@/components/discover/profile/DiscoverSafetyTabContent";
import { Fonts, ScanResultColors } from "@/constants/theme";
import type { DiscoverChainGuide } from "@/lib/discover-content";
import type { DiscoverNotableCase } from "@/lib/discover-notable-cases";
import type { DiscoverMenuItemPreview } from "@/lib/discover-menus";
import { chainHasCuratedMenu, getChainMenuDisclaimer } from "@/lib/discover-menus";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import {
  getRestaurantLogoBackgroundColor,
  getRestaurantLogoSource,
} from "@/lib/logo-assets";
import type { DiscoverEntityRecallHistory } from "@/lib/discover-entity-safety";
import type { BrandReport } from "@/lib/product-recalls";
import { handleDiscoverSafetyScrollLoadMore } from "@/lib/hooks/use-discover-safety-pagination";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useRef, useState } from "react";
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

interface DiscoverChainProfileScreenProps {
  guide: DiscoverChainGuide;
  menuItems: DiscoverMenuItemPreview[];
  safetyData: DiscoverEntityRecallHistory;
  notableCases: DiscoverNotableCase[];
  isMenuLoading: boolean;
  isRecallsLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
  onMenuItemPress: (menuItemId: string) => void;
  onRecallPress: (report: BrandReport) => void;
  onCasePress: (notableCase: DiscoverNotableCase) => void;
}

export function DiscoverChainProfileScreen({
  guide,
  menuItems,
  safetyData,
  notableCases,
  isMenuLoading,
  isRecallsLoading,
  isRefreshing,
  onRefresh,
  onBack,
  onMenuItemPress,
  onRecallPress,
  onCasePress,
}: DiscoverChainProfileScreenProps) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<DiscoverProfileTabId>("safety");
  const safetyLoadMoreRef = useRef<(() => void) | null>(null);

  const handleTabScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    handleDiscoverSafetyScrollLoadMore(
      event,
      safetyLoadMoreRef.current,
      activeTab === "safety",
    );
  };

  const logoSource = getRestaurantLogoSource(guide.id);
  const logoBackground = getRestaurantLogoBackgroundColor(guide.id);

  const { activeRecalls, pastRecalls, recallHistory, isTracked, checkFailed } = safetyData;

  const safetyBadge =
    activeRecalls.length + pastRecalls.length + notableCases.length;

  const isPilotMenuChain = chainHasCuratedMenu(guide.id);
  const menuDisclaimer = getChainMenuDisclaimer(guide.id);

  const tabs = useMemo<DiscoverProfileTab[]>(
    () => [
      {
        id: "safety",
        label: "Safety",
        badge: safetyBadge > 0 ? safetyBadge : undefined,
      },
      {
        id: "menu",
        label: "Menu",
        badge: menuItems.length > 0 ? menuItems.length : undefined,
      },
    ],
    [safetyBadge, menuItems.length],
  );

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
          {guide.name}
        </Text>
        <View style={styles.navSpacer} />
      </View>

      <FadeIn visible style={styles.content}>
          <DiscoverProfileHero
            name={guide.name}
            subtitle={guide.subtitle}
            about={guide.about}
            accentColor={guide.accentColor}
            logoSource={logoSource}
            logoBackground={logoBackground}
            productCount={menuItems.length}
            productLabel="Menu items"
            activeRecallCount={activeRecalls.length}
            recallCount={recallHistory.length}
            caseCount={notableCases.length}
            recallsLoading={isRecallsLoading}
          />

          <DiscoverProfileTabBar tabs={tabs} activeTab={activeTab} onTabChange={setActiveTab} />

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
            {activeTab === "safety" ? (
              <DiscoverSafetyTabContent
                activeRecalls={activeRecalls}
                pastRecalls={pastRecalls}
                recallHistory={recallHistory}
                notableCases={notableCases}
                isRecallsLoading={isRecallsLoading}
                isTracked={isTracked}
                checkFailed={checkFailed}
                entityId={guide.id}
                entityLabel={guide.name}
                loadMoreRef={safetyLoadMoreRef}
                onRecallPress={onRecallPress}
                onCasePress={onCasePress}
              />
            ) : null}

            {activeTab === "menu" ? (
              <DiscoverChainMenuTabContent
                chainId={guide.id}
                menuItems={menuItems}
                disclaimer={menuDisclaimer}
                isLoading={isMenuLoading}
                isPilotChain={isPilotMenuChain}
                onMenuItemPress={onMenuItemPress}
              />
            ) : null}
          </ScrollView>
        </FadeIn>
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
