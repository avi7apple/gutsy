import { Fonts, ScanResultColors } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export type DiscoverProfileTabId = "safety" | "menu" | "products";

export type DiscoverProfileTab = {
  id: DiscoverProfileTabId;
  label: string;
  badge?: number;
};

interface DiscoverProfileTabBarProps {
  tabs: DiscoverProfileTab[];
  activeTab: DiscoverProfileTabId;
  onTabChange: (tab: DiscoverProfileTabId) => void;
}

export function DiscoverProfileTabBar({
  tabs,
  activeTab,
  onTabChange,
}: DiscoverProfileTabBarProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {tabs.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <Pressable
              key={tab.id}
              style={styles.tab}
              onPress={() => {
                if (process.env.EXPO_OS === "ios") {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }
                onTabChange(tab.id);
              }}
            >
              <View style={styles.tabInner}>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
                {tab.badge != null && tab.badge > 0 ? (
                  <View style={[styles.badge, active && styles.badgeActive]}>
                    <Text style={styles.badgeText}>{tab.badge}</Text>
                  </View>
                ) : null}
              </View>
              {active ? <View style={styles.indicator} /> : <View style={styles.indicatorSpacer} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "#FAF8F3",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E8E4DD",
  },
  row: {
    flexDirection: "row",
    paddingHorizontal: rs(20),
  },
  tab: {
    flex: 1,
    alignItems: "center",
  },
  tabInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
    paddingVertical: rs(12),
  },
  tabLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: ScanResultColors.textMuted,
  },
  tabLabelActive: {
    color: "#1A1A1A",
  },
  badge: {
    minWidth: rs(18),
    height: rs(18),
    borderRadius: rs(9),
    backgroundColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: rs(5),
  },
  badgeActive: {
    backgroundColor: "#325C3A",
  },
  badgeText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    color: "#FFFFFF",
    fontWeight: "700",
  },
  indicator: {
    width: "60%",
    height: rs(2),
    borderRadius: rs(1),
    backgroundColor: "#325C3A",
    marginBottom: -StyleSheet.hairlineWidth,
  },
  indicatorSpacer: {
    height: rs(2),
    marginBottom: -StyleSheet.hairlineWidth,
  },
});
