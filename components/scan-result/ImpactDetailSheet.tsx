import { ScanResultColors } from "@/constants/theme";
import { getAreaRiskColor } from "@/lib/scan-result/risk-colors";
import type { ScanAnalysis } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Pressable,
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
          <Text style={styles.body}>{body}</Text>
        </Animated.View>
      </View>
    </Modal>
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
  body: {
    fontSize: rp(15),
    fontFamily: "Manrope_400Regular",
    lineHeight: rp(23),
    color: ScanResultColors.textBody,
  },
});
