import { Fonts } from "@/constants/theme";
import type { DiscoverChainGuideItem } from "@/lib/discover-content";
import { rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { DiscoverSectionCard } from "./DiscoverSectionCard";

function GuideChip({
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
    <View style={[styles.chip, isGood ? styles.chipGood : styles.chipLimit]}>
      <Text style={[styles.chipLabel, isGood ? styles.chipLabelGood : styles.chipLabelLimit]}>
        {label}
      </Text>
      <Text style={styles.chipDetail}>{detail}</Text>
    </View>
  );
}

interface DiscoverOrderGuideSectionProps {
  orderThis: DiscoverChainGuideItem[];
  limitOrSkip: DiscoverChainGuideItem[];
}

export function DiscoverOrderGuideSection({
  orderThis,
  limitOrSkip,
}: DiscoverOrderGuideSectionProps) {
  return (
    <>
      <DiscoverSectionCard title="Order this">
        {orderThis.map((item) => (
          <GuideChip key={item.label} label={item.label} detail={item.detail} variant="good" />
        ))}
      </DiscoverSectionCard>

      <DiscoverSectionCard title="Limit or skip">
        {limitOrSkip.map((item) => (
          <GuideChip key={item.label} label={item.label} detail={item.detail} variant="limit" />
        ))}
      </DiscoverSectionCard>
    </>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: rs(12),
    borderWidth: 1,
    padding: rs(12),
    marginBottom: rs(8),
  },
  chipGood: {
    backgroundColor: "#F0F7EA",
    borderColor: "#C5DEB8",
  },
  chipLimit: {
    backgroundColor: "#FFF8ED",
    borderColor: "#F0D9B5",
  },
  chipLabel: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    marginBottom: rs(4),
  },
  chipLabelGood: {
    color: "#325C3A",
  },
  chipLabelLimit: {
    color: "#B45309",
  },
  chipDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: "#4B5563",
    lineHeight: rf(18),
  },
});
