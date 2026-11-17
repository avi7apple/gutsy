import { DesignIcon, type DesignIconName } from "@/components/scan-result/DesignIcons";
import { cardStyles } from "@/components/scan-result/scan-result-styles";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { RecallDetails } from "@/lib/product-recalls";
import {
  classLevel,
  formatRecallDate,
  parseDistribution,
  parseLots,
  parseQuantity,
  reasonKind,
  splitProducts,
} from "@/lib/recall-detail-model";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { StatesMap } from "./StatesMap";

const SECONDARY = "#5F6E62";

function Card({ children }: { children: React.ReactNode }) {
  return <View style={[cardStyles.card, styles.card]}>{children}</View>;
}

// ---------------------------------------------------------------------------

/** Shown when the recall is for a different product than the one the user is looking at. */
export function DifferentProductNote({ productName, recallLabel }: { productName: string; recallLabel: string }) {
  return (
    <View style={styles.note}>
      <View style={styles.noteIcon}>
        <DesignIcon name="profile" color="#1D4E89" size={rp(19)} />
      </View>
      <View style={styles.noteText}>
        <Text style={styles.noteTitle}>Your {productName} isn&apos;t part of this recall</Text>
        <Text style={styles.noteBody}>
          This recall is for {recallLabel}, a different product from the same company. It&apos;s shown so you know the brand&apos;s track record.
        </Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------

type Step = { icon: DesignIconName; title: string; sub: string; bg: string; fg: string };

function buildSteps(details: RecallDetails): Step[] {
  const kind = reasonKind(details.reason);
  const steps: Step[] = [];
  if (parseLots(details.codeInfo).reliable) {
    steps.push({ icon: "box", title: "Check the lot code", sub: "Only products with the listed lot codes are affected.", bg: "#E6EEF8", fg: "#1D4E89" });
  }
  steps.push(
    kind === "dye"
      ? { icon: "alert", title: "Skip it if you're sensitive to food dyes", sub: "If you've had a reaction before, this is one to avoid.", bg: "#FCEBEB", fg: "#791F1F" }
      : kind === "allergen"
        ? { icon: "alert", title: "Don't eat it if you have this allergy", sub: "Allergic reactions can be serious.", bg: "#FCEBEB", fg: "#791F1F" }
        : { icon: "alert", title: "Don't eat it", sub: "If it matches the recall, don't take the risk.", bg: "#FCEBEB", fg: "#791F1F" },
    { icon: "refund", title: "Return it or throw it out", sub: "Take it back to the store where you bought it, or throw it away.", bg: "#FCF0DC", fg: "#7A4A06" },
    { icon: "profile", title: "Feel unwell after eating it?", sub: "Contact a doctor, and tell them which product it was.", bg: "#EEF1EE", fg: "#3D4D40" },
  );
  return steps;
}

export function WhatToDoCard({ details }: { details: RecallDetails }) {
  const steps = buildSteps(details);
  return (
    <Card>
      <Text style={styles.title}>What to do</Text>
      {steps.map((s, i) => (
        <View key={s.title} style={[styles.step, i < steps.length - 1 && styles.stepBorder]}>
          <View style={[styles.stepNum, { backgroundColor: s.bg }]}>
            <Text style={[styles.stepNumText, { color: s.fg }]}>{i + 1}</Text>
          </View>
          <View style={styles.stepText}>
            <Text style={styles.stepTitle}>{s.title}</Text>
            <Text style={styles.stepSub}>{s.sub}</Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

// ---------------------------------------------------------------------------

const CLASS_ROWS: { level: 1 | 2 | 3; label: string; color: string }[] = [
  { level: 1, label: "Class I · Serious", color: "#E24B4A" },
  { level: 2, label: "Class II · Moderate", color: "#EF9F27" },
  { level: 3, label: "Class III · Minor", color: "#97C459" },
];

export function SeverityCard({ details }: { details: RecallDetails }) {
  const level = classLevel(details.classification);
  return (
    <Card>
      <Text style={styles.title}>How serious is it?</Text>
      <View style={styles.severityRow}>
        {CLASS_ROWS.map((r) => {
          const on = r.level === level;
          return (
            <View key={r.level} style={styles.severityCol}>
              <View style={[styles.severityBar, { backgroundColor: on ? r.color : "#E0E5E1" }]} />
              <Text style={[styles.severityLabel, { color: on ? "#1A1A1A" : "#8A9A8D", fontFamily: on ? Fonts.pageTitle : Fonts.button }]}>
                {r.label}
              </Text>
            </View>
          );
        })}
      </View>
      {details.classificationSummary ? <Text style={styles.body}>{details.classificationSummary}</Text> : null}
    </Card>
  );
}

// ---------------------------------------------------------------------------

export function WhereSoldCard({ details }: { details: RecallDetails }) {
  const dist = parseDistribution(details.distributionPattern);
  if (!dist.nationwide && dist.states.length === 0) {
    // The FDA text named no states we can map: show it as written.
    return details.distributionPattern.trim() ? (
      <Card>
        <Text style={styles.title}>Where it was sold</Text>
        <Text style={styles.body}>{details.distributionPattern}</Text>
      </Card>
    ) : null;
  }
  return (
    <Card>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Where it was sold</Text>
        <View style={[styles.pill, { backgroundColor: "#FCEBEB" }]}>
          <Text style={[styles.pillText, { color: "#791F1F" }]}>
            {dist.nationwide ? "Nationwide" : `${dist.states.length} state${dist.states.length === 1 ? "" : "s"}`}
          </Text>
        </View>
      </View>
      <StatesMap affected={dist.states} everywhere={dist.nationwide} />
      {dist.international ? <Text style={styles.sub}>Also sold outside the continental US.</Text> : null}
    </Card>
  );
}

// ---------------------------------------------------------------------------

export function StatsRow({ details }: { details: RecallDetails }) {
  const quantity = parseQuantity(details.productQuantity);
  const lots = parseLots(details.codeInfo);
  const products = splitProducts(details.productDescription);
  const tiles: { value: string; label: string }[] = [];
  if (quantity) tiles.push({ value: quantity.value, label: `${quantity.unit} recalled` });
  if (lots.reliable && lots.lots.length >= 2) tiles.push({ value: String(lots.lots.length), label: "lot codes" });
  if (products.length >= 2) tiles.push({ value: String(products.length), label: "products" });
  if (tiles.length === 0) return null;
  return (
    <View style={styles.stats}>
      {tiles.map((t) => (
        <View key={t.label} style={styles.stat}>
          <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{t.value}</Text>
          <Text style={styles.statLabel} numberOfLines={1}>{t.label}</Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------

type TimelineItem = { date: string; title: string; sub: string; state: "done" | "now" | "next" };

export function RecallTimeline({ details, isActive }: { details: RecallDetails; isActive: boolean }) {
  const items: TimelineItem[] = [];
  const started = formatRecallDate(details.date);
  const reported = formatRecallDate(details.reportDate);
  const closed = formatRecallDate(details.terminationDate);
  const voluntary = /voluntary/i.test(details.voluntaryMandated);
  const mandated = /mandated|ordered/i.test(details.voluntaryMandated);

  if (started) {
    items.push({
      date: started,
      title: `${details.firm || "The company"} started the recall`,
      sub: voluntary ? "Voluntary: the company's own decision" : mandated ? "Required by the FDA" : "Recall initiated",
      state: "done",
    });
  }
  if (reported) {
    items.push({
      date: reported,
      title: details.classification ? `FDA classified it ${details.classification}` : "Reported to the FDA",
      sub: "Published in the FDA enforcement report",
      state: "done",
    });
  }
  if (isActive) {
    items.push({ date: "Now", title: "Ongoing", sub: "The recall is still open.", state: "now" });
    items.push({ date: "Next", title: "Recall closes", sub: "When the FDA confirms it's complete", state: "next" });
  } else {
    items.push({
      date: closed || "Closed",
      title: "Recall closed",
      sub: details.status ? `FDA status: ${details.status}` : "The FDA closed this recall",
      state: "done",
    });
  }
  if (items.length < 2) return null;

  return (
    <Card>
      <Text style={styles.title}>Timeline</Text>
      <View>
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <View key={`${item.title}-${i}`} style={styles.tl}>
              <View style={styles.tlRail}>
                <View
                  style={[
                    styles.tlDot,
                    item.state === "done" && { backgroundColor: "#3B6D11" },
                    item.state === "now" && { backgroundColor: "#FFFFFF", borderWidth: 3, borderColor: "#C62F2E" },
                    item.state === "next" && { backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#9AA79D", borderStyle: "dashed" },
                  ]}
                />
                {last ? null : <View style={styles.tlLine} />}
              </View>
              <View style={[styles.tlText, !last && { paddingBottom: rs(16) }]}>
                <Text style={styles.tlDate}>{item.date}</Text>
                <Text style={styles.stepTitle}>{item.title}</Text>
                <Text style={styles.stepSub}>{item.sub}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: rs(20), padding: rs(16), gap: rs(12) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(17), letterSpacing: rp(-0.2), color: ScanResultColors.textPrimary },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  body: { fontFamily: "Manrope_400Regular", fontSize: rf(14), lineHeight: rf(20), color: "#2B2B2B" },
  sub: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(18), color: SECONDARY },
  pill: { height: rs(24), paddingHorizontal: rs(9), borderRadius: rs(12), justifyContent: "center" },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: rf(12) },
  note: { flexDirection: "row", gap: rs(12), padding: rs(14), borderRadius: rs(18), backgroundColor: "#E6EEF8" },
  noteIcon: { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  noteText: { flex: 1, minWidth: 0 },
  noteTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(15), color: "#1D3A5F" },
  noteBody: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(19), color: "#1D3A5F", marginTop: rp(3) },
  step: { flexDirection: "row", gap: rs(12), alignItems: "flex-start", paddingVertical: rs(10) },
  stepBorder: { borderBottomWidth: 1, borderBottomColor: ScanResultColors.divider },
  stepNum: { width: rs(28), height: rs(28), borderRadius: rs(14), alignItems: "center", justifyContent: "center" },
  stepNumText: { fontFamily: Fonts.pageTitle, fontSize: rf(13) },
  stepText: { flex: 1, minWidth: 0 },
  stepTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(15), lineHeight: rf(19), color: ScanResultColors.textPrimary },
  stepSub: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(18), color: SECONDARY, marginTop: rp(2) },
  severityRow: { flexDirection: "row", gap: rs(6) },
  severityCol: { flex: 1, gap: rs(6) },
  severityBar: { height: rs(8), borderRadius: rs(4) },
  severityLabel: { fontSize: rf(11) },
  stats: { flexDirection: "row", gap: rs(8) },
  stat: { flex: 1, minWidth: 0, paddingVertical: rs(12), paddingHorizontal: rs(8), borderRadius: rs(14), backgroundColor: ScanResultColors.neutralBg, alignItems: "center" },
  statValue: { fontFamily: Fonts.pageTitle, fontSize: rf(18), letterSpacing: rp(-0.3), color: ScanResultColors.textPrimary },
  statLabel: { fontFamily: Fonts.button, fontSize: rf(11), color: SECONDARY, marginTop: rp(1) },
  tl: { flexDirection: "row", gap: rs(12) },
  tlRail: { width: rs(22), alignItems: "center" },
  tlDot: { width: rs(14), height: rs(14), borderRadius: rs(7), marginTop: rs(2) },
  tlLine: { flex: 1, width: rp(2), backgroundColor: "#DDE5DF", marginVertical: rs(4) },
  tlText: { flex: 1, minWidth: 0 },
  tlDate: { fontFamily: Fonts.button, fontSize: rf(12), color: SECONDARY },
});
