import { Fonts, ScanResultColors } from "@/constants/theme";
import { severityBadgeStyles } from "@/lib/scan-result/risk-colors";
import type { HealthFlag } from "@/types/product-scan";
import { DesignIcon, iconForFlag } from "./DesignIcons";
import React, { useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from "react-native";
import { cardStyles } from "./scan-result-styles";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";

const SHOWN = 3;
const SEVERITY_ORDER: Record<string, number> = { High: 0, Medium: 1, "Low–Med": 2, Low: 3, Benefit: 4 };

/** The wording on a flag's pill: how much it matters, in a word. */
function pillLabel(severity: HealthFlag["severity"]): string {
  if (severity === "High") return "High";
  if (severity === "Benefit") return "Great";
  if (severity === "Low") return "Minor";
  return "Some";
}

export function splitFlags(flags: HealthFlag[]): { concerns: HealthFlag[]; positives: HealthFlag[] } {
  const relevant = flags.filter((f) => f.isRelevant);
  const byOrder = (a: HealthFlag, b: HealthFlag) =>
    (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
  return {
    concerns: relevant.filter((f) => f.severity === "High" || f.severity === "Medium" || f.severity === "Low–Med").sort(byOrder),
    positives: relevant.filter((f) => f.severity === "Benefit" || f.severity === "Low").sort(byOrder),
  };
}

/** "What's not great" / "What's good": the few things that matter most, each with why. */
export function FlagListCard({
  title,
  flags,
  tone,
}: {
  title: string;
  flags: HealthFlag[];
  tone: "concern" | "positive";
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  if (flags.length === 0) return null;

  const visible = showAll ? flags : flags.slice(0, SHOWN);
  const hidden = flags.length - visible.length;
  const countColor = tone === "concern" ? ScanResultColors.riskRedText : ScanResultColors.riskGreenText;
  const animate = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

  return (
    <View style={[cardStyles.card, styles.card]}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.count, { color: countColor }]}>{flags.length}</Text>
      </View>
      {visible.map((flag, i) => {
        const badge = severityBadgeStyles(flag.severity);
        const open = expanded === flag.name;
        return (
          <View key={flag.name} style={[styles.row, i < visible.length - 1 && styles.rowBorder]}>
            <Pressable
              style={styles.rowMain}
              onPress={() => {
                animate();
                setExpanded(open ? null : flag.name);
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
            >
              <View style={[styles.iconTile, { backgroundColor: badge.bg }]}>
                <DesignIcon name={iconForFlag(flag.name, tone)} size={rp(19)} color={badge.text} />
              </View>
              <View style={styles.text}>
                <Text style={styles.name}>{flag.name}</Text>
                {open ? null : (
                  <Text style={styles.detail} numberOfLines={2}>
                    {flag.detail}
                  </Text>
                )}
              </View>
              <View style={[styles.pill, { backgroundColor: badge.bg }]}>
                <Text style={[styles.pillText, { color: badge.text }]}>{pillLabel(flag.severity)}</Text>
              </View>
              <DesignIcon name={open ? "up" : "chevron"} size={rp(16)} color="#9AA79D" />
            </Pressable>
            {open ? <Text style={styles.detailOpen}>{flag.detail}</Text> : null}
          </View>
        );
      })}
      {hidden > 0 ? (
        <Pressable
          style={styles.more}
          onPress={() => {
            animate();
            setShowAll(true);
          }}
          accessibilityRole="button"
        >
          <Text style={styles.moreText}>Show {hidden} more</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: rs(20), paddingVertical: rs(6), paddingHorizontal: rs(16) },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: rs(12), paddingBottom: rs(4) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(17), letterSpacing: rp(-0.2), color: ScanResultColors.textPrimary },
  count: { fontFamily: Fonts.cardTitle, fontSize: rf(12) },
  row: { paddingVertical: rs(12) },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: ScanResultColors.divider },
  rowMain: { flexDirection: "row", alignItems: "center", gap: rs(12) },
  iconTile: { width: rs(36), height: rs(36), borderRadius: rs(12), alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: rs(0) },
  name: { fontFamily: Fonts.cardTitle, fontSize: rf(15), lineHeight: rf(19), color: ScanResultColors.textPrimary },
  detail: { fontFamily: "Manrope_400Regular", fontSize: rf(12), lineHeight: rf(16), color: "#5F6E62", marginTop: rs(2) },
  detailOpen: {
    fontFamily: "Manrope_400Regular",
    fontSize: rf(13),
    lineHeight: rf(19),
    color: ScanResultColors.textBody,
    marginTop: rs(8),
    marginLeft: rs(48),
  },
  pill: { height: rs(24), paddingHorizontal: rs(9), borderRadius: rs(12), alignItems: "center", justifyContent: "center" },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12) },
  more: { alignItems: "center", paddingVertical: rs(12) },
  moreText: { fontFamily: Fonts.button, fontSize: rf(14), color: ScanResultColors.primary },
});
