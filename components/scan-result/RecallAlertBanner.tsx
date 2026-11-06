import { Fonts } from "@/constants/theme";
import type { ProductInsight } from "@/types/product-scan";
import { DesignIcon } from "./DesignIcons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { RecallRouteParams } from "./ProductInfoCard";
import { rf, rs } from "@/lib/hooks/use-responsive";

const RED = "#C62F2E";
const AMBER = "#8A4A00";
const AMBER_BG = "#FFF4E0";
const AMBER_ICON_BG = "rgba(138,74,0,0.12)";

/** Only for an active recall: sits above everything else, because it matters more than any score. */
export function RecallAlertBanner({
  insight,
  onRecallPress,
  locked,
  onLockedPress,
}: {
  insight: ProductInsight;
  onRecallPress: (params: RecallRouteParams) => void;
  locked?: boolean;
  onLockedPress?: () => void;
}) {
  const recall = insight.recallStatus === "found" ? insight.recallDetails : undefined;
  if (!recall) return null;

  const isNameMatch = insight.recallMatchKind === "name";
  const klass = recall.classification?.trim();
  const severity = /class i$/i.test(klass ?? "") ? "Serious" : /class iii/i.test(klass ?? "") ? "Minor" : "Moderate";
  const reason = recall.reason?.trim();

  if (locked) {
    return (
      <Pressable
        style={styles.banner}
        accessibilityRole="button"
        accessibilityLabel="Recall record found. Unlocks after a few questions."
        onPress={onLockedPress}
      >
        <View style={styles.iconWrap}>
          <DesignIcon name="alert" size={22} color="#FFFFFF" strokeWidth={2.2} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title}>Recall on record · {severity}</Text>
          <Text style={styles.sub} numberOfLines={2}>
            Gutsy monitors recalls on every product you scan. Unlocks after sign-up.
          </Text>
        </View>
        <View style={styles.lockWrap}>
          <DesignIcon name="lock" size={16} color="#FFFFFF" strokeWidth={2.2} />
        </View>
      </Pressable>
    );
  }

  if (isNameMatch) {
    return (
      <Pressable
        style={styles.bannerAmber}
        accessibilityRole="button"
        accessibilityLabel="A recall may apply to this product. Tap for details."
        onPress={() =>
          onRecallPress({
            recallNumber: recall.recallNumber,
            productName: insight.productName,
            brandName: insight.brandName,
            productImageUrl: insight.productImageUrl ?? "",
            details: JSON.stringify(recall),
          })
        }
      >
        <View style={styles.iconWrapAmber}>
          <DesignIcon name="alert" size={20} color={AMBER} strokeWidth={2.2} />
        </View>
        <View style={styles.text}>
          <Text style={styles.titleAmber}>Recall may apply · Check your lot code</Text>
          <Text style={styles.subAmber} numberOfLines={2}>
            A similar product from this brand was recalled. Verify your package&apos;s lot code.
          </Text>
        </View>
        <DesignIcon name="chevron" size={16} color={AMBER} strokeWidth={2.4} />
      </Pressable>
    );
  }

  return (
    <Pressable
      style={styles.banner}
      accessibilityRole="button"
      accessibilityLabel={`Active recall, ${severity}. Tap for details.`}
      onPress={() =>
        onRecallPress({
          recallNumber: recall.recallNumber,
          productName: insight.productName,
          brandName: insight.brandName,
          productImageUrl: insight.productImageUrl ?? "",
          details: JSON.stringify(recall),
        })
      }
    >
      <View style={styles.iconWrap}>
        <DesignIcon name="alert" size={22} color="#FFFFFF" strokeWidth={2.2} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>Active recall · {severity}</Text>
        <Text style={styles.sub} numberOfLines={3}>
          {reason ? `${reason}. ` : ""}Check the lot code before eating.
        </Text>
      </View>
      <DesignIcon name="chevron" size={16} color="#FFFFFF" strokeWidth={2.4} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    padding: rs(14),
    borderRadius: rs(18),
    backgroundColor: RED,
    shadowColor: RED,
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: rs(0), height: rs(8) },
  },
  bannerAmber: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    padding: rs(14),
    borderRadius: rs(18),
    backgroundColor: AMBER_BG,
    borderWidth: 1,
    borderColor: "rgba(138,74,0,0.18)",
  },
  iconWrap: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrapAmber: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    backgroundColor: AMBER_ICON_BG,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, minWidth: rs(0) },
  lockWrap: { width: rs(28), height: rs(28), borderRadius: rs(14), backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(15), color: "#FFFFFF" },
  titleAmber: { fontFamily: Fonts.pageTitle, fontSize: rf(15), color: AMBER },
  sub: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(18), color: "#FFE3E2", marginTop: rs(2) },
  subAmber: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(18), color: "#7A4A06", marginTop: rs(2) },
});
