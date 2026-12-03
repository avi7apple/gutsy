import { ScanResultColors } from "@/constants/theme";
import { getAreaRiskColor } from "@/lib/scan-result/risk-colors";
import type { ScanAnalysis } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Modal } from "@/components/FramedModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ImpactAreaId, ImpactChip } from "./ImpactRow";
import { rp } from "@/lib/hooks/use-responsive";

const FALLBACK_DESCRIPTION: Record<ImpactAreaId, string> = {
  skin: "Several ingredients can drive low-grade inflammation, glycation, or blood-sugar swings — common triggers for reactive skin and uneven complexion.",
  bloat: "Fermentable fibers, sugar alcohols, or high-FODMAP ingredients may produce gas and abdominal distension; sodium and ultra-processed additives can also add to water retention.",
  dig: "Ultra-processed ingredients, low fiber, and high sodium can add metabolic and digestive load — slowing transit, raising blood pressure risk, and making meals harder to tolerate over time.",
  energy: "Refined carbs and added sugars may spike blood glucose and insulin, followed by crashes that affect focus, mood, and sustained energy.",
};

type ImpactDetailsKey = "skin" | "bloating" | "digestion" | "energy";

function areaToDetailsKey(id: ImpactAreaId): ImpactDetailsKey {
  if (id === "bloat") return "bloating";
  if (id === "dig") return "digestion";
  return id;
}

interface ImpactDetailSheetProps {
  visible: boolean;
  chip: ImpactChip | null;
  impactDetails?: ScanAnalysis["impactDetails"];
  onClose: () => void;
}

export function ImpactDetailSheet({
  visible,
  chip,
  impactDetails,
  onClose,
}: ImpactDetailSheetProps) {
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(320)).current;

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(320);
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        damping: 22,
        stiffness: 220,
      }).start();
    }
  }, [visible, slideAnim]);

  if (!chip) return null;

  const detailsKey = areaToDetailsKey(chip.id);
  const details = impactDetails?.[detailsKey];
  const title = details?.learnMore?.title ?? `${chip.label} & health`;
  const body =
    details?.learnMore?.content ??
    details?.description ??
    FALLBACK_DESCRIPTION[chip.id];
  const scoreColor = getAreaRiskColor(chip.score);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(insets.bottom, 16),
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name={chip.icon} size={rp(20)} color={ScanResultColors.textSecondary} />
              <Text style={styles.title}>{title}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
              <Ionicons name="close" size={rp(20)} color={ScanResultColors.textMuted} />
            </Pressable>
          </View>
          <View style={styles.scoreRow}>
            <Text style={[styles.scoreValue, { color: scoreColor }]}>{chip.score}</Text>
            <Text style={styles.scoreOutOf}>/10</Text>
            <Text style={styles.scoreLabel}>{chip.label}</Text>
          </View>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
            {details?.learnMore?.points?.length ? (
              <SheetParts learnMore={details.learnMore} />
            ) : (
              <Text style={styles.body}>{body}</Text>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

type LearnMore = NonNullable<NonNullable<NonNullable<ScanAnalysis["impactDetails"]>["energy"]>["learnMore"]>;

/** The structured sheet: reasons, the other side, the user's own answers, and a tip. */
function SheetParts({ learnMore }: { learnMore: LearnMore }) {
  return (
    <View style={styles.parts}>
      {learnMore.points?.map((p) => (
        <View key={p} style={styles.pointRow}>
          <View style={styles.pointDot} />
          <Text style={styles.pointText}>{p}</Text>
        </View>
      ))}
      {learnMore.balance ? <Text style={styles.balance}>{learnMore.balance}</Text> : null}
      {learnMore.forYou?.length ? (
        <View style={styles.forYou}>
          <Text style={styles.forYouLabel}>For you</Text>
          {learnMore.forYou.map((line) => (
            <Text key={line} style={styles.forYouText}>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      {learnMore.tip ? (
        <View style={styles.tipRow}>
          <Ionicons name="bulb-outline" size={rp(18)} color={ScanResultColors.textSecondary} />
          <Text style={styles.tipText}>{learnMore.tip}</Text>
        </View>
      ) : null}
      {learnMore.note ? <Text style={styles.note}>{learnMore.note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sheet: {
    backgroundColor: ScanResultColors.background,
    borderTopLeftRadius: rp(20),
    borderTopRightRadius: rp(20),
    paddingHorizontal: rp(20),
    paddingTop: rp(8),
    maxHeight: "70%",
  },
  handle: {
    width: rp(40),
    height: rp(4),
    borderRadius: rp(2),
    backgroundColor: ScanResultColors.border,
    alignSelf: "center",
    marginBottom: rp(12),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: rp(12),
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(8),
    flex: 1,
  },
  title: {
    fontSize: rp(17),
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.textPrimary,
    flex: 1,
  },
  closeBtn: {
    padding: rp(4),
  },
  scoreRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: rp(4),
    marginBottom: rp(12),
  },
  scoreValue: {
    fontSize: rp(36),
    fontFamily: "Manrope_700Bold",
  },
  scoreOutOf: {
    fontSize: rp(15),
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textMuted,
    marginRight: rp(8),
  },
  scoreLabel: {
    fontSize: rp(15),
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textSecondary,
  },
  parts: { gap: rp(12), paddingBottom: rp(8) },
  pointRow: { flexDirection: "row", gap: rp(10), alignItems: "flex-start" },
  pointDot: {
    width: rp(6),
    height: rp(6),
    borderRadius: rp(3),
    backgroundColor: ScanResultColors.textMuted,
    marginTop: rp(9),
  },
  pointText: {
    flex: 1,
    fontSize: rp(15),
    fontFamily: "Manrope_400Regular",
    lineHeight: rp(23),
    color: ScanResultColors.textBody,
  },
  balance: {
    fontSize: rp(14),
    fontFamily: "Manrope_400Regular",
    lineHeight: rp(21),
    color: ScanResultColors.textSecondary,
  },
  forYou: {
    backgroundColor: "#F3EFE6",
    borderRadius: rp(14),
    padding: rp(14),
    gap: rp(4),
  },
  forYouLabel: {
    fontSize: rp(12),
    fontFamily: "Manrope_600SemiBold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#8A6D3B",
  },
  forYouText: {
    fontSize: rp(14),
    fontFamily: "Manrope_400Regular",
    lineHeight: rp(21),
    color: "#4A3B1F",
  },
  tipRow: { flexDirection: "row", gap: rp(10), alignItems: "flex-start" },
  tipText: {
    flex: 1,
    fontSize: rp(14),
    fontFamily: "Manrope_600SemiBold",
    lineHeight: rp(21),
    color: ScanResultColors.textPrimary,
  },
  note: {
    fontSize: rp(13),
    fontFamily: "Manrope_400Regular",
    lineHeight: rp(19),
    color: ScanResultColors.textMuted,
  },
  body: {
    fontSize: rp(15),
    fontFamily: "Manrope_400Regular",
    lineHeight: rp(23),
    color: ScanResultColors.textBody,
  },
});
