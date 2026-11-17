import { Fonts } from "@/constants/theme";
import type { DiscoverChainGuideItem } from "@/lib/discover-content";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

function GuideItem({
  label,
  detail,
  variant,
}: {
  label: string;
  detail: string;
  variant: "good" | "limit";
}) {
  const isGood = variant === "good";
  return (
    <View style={[styles.item, isGood ? styles.itemGood : styles.itemLimit]}>
      <View style={styles.itemHeader}>
        <Ionicons
          name={isGood ? "checkmark-circle" : "alert-circle-outline"}
          size={rp(18)}
          color={isGood ? "#325C3A" : "#B45309"}
        />
        <Text style={[styles.itemLabel, isGood ? styles.itemLabelGood : styles.itemLabelLimit]}>
          {label}
        </Text>
      </View>
      <Text style={styles.itemDetail}>{detail}</Text>
    </View>
  );
}

interface DiscoverMenuTabContentProps {
  orderThis: DiscoverChainGuideItem[];
  limitOrSkip: DiscoverChainGuideItem[];
}

export function DiscoverMenuTabContent({ orderThis, limitOrSkip }: DiscoverMenuTabContentProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.intro}>
        General ordering guidance — ingredients and recipes can vary by location.
      </Text>

      <Text style={styles.sectionLabel}>Order this</Text>
      <View style={styles.list}>
        {orderThis.map((item) => (
          <GuideItem key={item.label} label={item.label} detail={item.detail} variant="good" />
        ))}
      </View>

      <Text style={[styles.sectionLabel, styles.sectionSpaced]}>Limit or skip</Text>
      <View style={styles.list}>
        {limitOrSkip.map((item) => (
          <GuideItem key={item.label} label={item.label} detail={item.detail} variant="limit" />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: rs(4),
  },
  intro: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#6B7280",
    lineHeight: rf(19),
    marginBottom: rs(16),
  },
  sectionLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(12),
    color: "#1A1A1A",
    letterSpacing: rp(0.3),
    marginBottom: rs(10),
  },
  sectionSpaced: {
    marginTop: rs(8),
  },
  list: {
    gap: rs(10),
    marginBottom: rs(4),
  },
  item: {
    borderRadius: rs(14),
    borderWidth: 1,
    padding: rs(14),
  },
  itemGood: {
    backgroundColor: "#FFFFFF",
    borderColor: "#C5DEB8",
  },
  itemLimit: {
    backgroundColor: "#FFFFFF",
    borderColor: "#F0D9B5",
  },
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    marginBottom: rs(6),
  },
  itemLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    flex: 1,
  },
  itemLabelGood: {
    color: "#325C3A",
  },
  itemLabelLimit: {
    color: "#B45309",
  },
  itemDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#4B5563",
    lineHeight: rf(19),
    paddingLeft: rs(26),
  },
});
