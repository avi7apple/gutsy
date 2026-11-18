import { RecallStoryArt, SEVERITY_COLORS } from "@/components/home/RecallStoriesRow";
import { track } from "@/lib/analytics";
import { CachedImage } from "@/components/ui/CachedImage";
import { Fonts } from "@/constants/theme";
import { getBrandReportLogoSource } from "@/lib/logo-assets";
import { FDA_RECALLS_PAGE } from "@/lib/product-recalls";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
import { parseDistribution, parseLots, plainHeadline, reasonKind, type ReasonKind } from "@/lib/recall-detail-model";
import {
  getOpenRecallStories,
  markRecallSeen,
  SEVERITY_LABEL,
  shortProductName,
  storyId,
  type RecallSeverity,
  type RecallStory,
} from "@/lib/recall-stories";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rp } from "@/lib/hooks/use-responsive";

/** Beyond this many stories the segmented bar gets too thin to read. */
const MAX_PROGRESS_BARS = 15;
const MAX_LOT_CHIPS = 4;
const MAX_STATES_SHOWN = 4;
/** Unparsed FDA code text up to this length is short enough to show on the story. */
const MAX_CODE_TEXT = 140;

const BACKGROUND: Record<RecallSeverity, [string, string]> = {
  serious: ["#4A1A1A", "#200C0C"],
  moderate: ["#46320F", "#1F1606"],
  minor: ["#3A3519", "#1A170A"],
};

const HAZARD: Record<ReasonKind, { icon: keyof typeof Ionicons.glyphMap; label: string }> = {
  pathogen: { icon: "bug-outline", label: "Bacteria risk" },
  allergen: { icon: "warning-outline", label: "Unlisted allergen" },
  foreign: { icon: "construct-outline", label: "Foreign material" },
  dye: { icon: "color-palette-outline", label: "Unlisted dye" },
  other: { icon: "document-text-outline", label: "Safety issue" },
};

const ALL_LOTS = /\b(all|any)\s+(lots?|codes?|products?|units?)\b/i;

function formatDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** One plain line on what to do now. Never says "safe": the FDA's lists can be incomplete. */
function actionLine(kind: ReasonKind, severity: RecallSeverity, active: boolean): string {
  if (!active) return "The FDA has closed this recall. If you still have one at home, don't eat it.";
  if (kind === "pathogen") return "If yours matches, don't eat it. Throw it out or return it, then clean the shelf it sat on.";
  if (kind === "allergen") return "If anyone you feed has this allergy, don't eat it. Return it for a refund.";
  if (severity === "serious") return "If yours matches, don't eat it. Throw it out or return it for a refund.";
  return "If yours matches, stop using it and return it to the store for a refund.";
}

/** Full-screen recall stories opened from the Home row; tap right/left to page. */
export default function RecallStoriesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ start?: string }>();
  const stories = useMemo(() => getOpenRecallStories(), []);
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(Number(params.start) || 0, 0), Math.max(stories.length - 1, 0)),
  );
  // One page past the last story is the "all caught up" summary.
  const onSummary = index >= stories.length;
  const story = onSummary ? undefined : stories[index];
  const { width } = useWindowDimensions();

  useEffect(() => {
    if (story) void markRecallSeen(storyId(story.report));
  }, [story]);

  // One summary per viewing session (not one event per story): how far people
  // get through the stories tells us whether the feature holds attention.
  const furthestRef = useRef(index);
  furthestRef.current = Math.max(furthestRef.current, index);
  useEffect(() => {
    const total = stories.length;
    return () => {
      track("recall_stories_closed", {
        total,
        viewed: Math.min(furthestRef.current + 1, total),
        reached_end: furthestRef.current >= total,
      });
    };
  }, [stories.length]);

  // Instagram-style paging: tap the left 30% for back, the rest for next; or swipe.
  // Past the summary page closes the viewer.
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const fade = useSharedValue(1);
  const close = useCallback(() => router.back(), [router]);
  // Read from a ref so two quick taps land on consecutive stories instead of the same one.
  const indexRef = useRef(index);
  const go = useCallback(
    (dir: 1 | -1, viaSwipe = false) => {
      const target = indexRef.current + dir;
      if (target > stories.length) {
        close();
        return;
      }
      if (target < 0) {
        // Nothing before the first story: a small rubber-band nudge, like Instagram.
        offsetX.value = withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) });
        if (!viaSwipe) {
          offsetX.value = 12;
          offsetX.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) });
        }
        return;
      }
      void Haptics.selectionAsync();
      indexRef.current = target;
      setIndex(target);
      if (viaSwipe) {
        // Enter from the side we're moving toward, continuing the finger's motion.
        offsetX.value = dir * 32;
        fade.value = 0.4;
        offsetX.value = withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) });
        fade.value = withTiming(1, { duration: 240 });
      } else {
        // A tap is a near-instant cut with a soft fade, so rapid tapping stays snappy.
        offsetX.value = 0;
        fade.value = 0.5;
        fade.value = withTiming(1, { duration: 140 });
      }
    },
    [stories.length, close, offsetX, fade],
  );

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-10, 10])
        .failOffsetY([-12, 12])
        .onUpdate((e) => {
          offsetX.value = e.translationX * 0.6;
        })
        .onEnd((e) => {
          const fling = Math.abs(e.velocityX) > 500;
          if (e.translationX < -60 || (fling && e.velocityX < 0)) runOnJS(go)(1, true);
          else if (e.translationX > 60 || (fling && e.velocityX > 0)) runOnJS(go)(-1, true);
          else offsetX.value = withTiming(0, { duration: 180 });
        }),
    [go, offsetX],
  );

  // A tap that moved isn't a tap, so a swipe can never also count as one.
  const tap = useMemo(
    () =>
      Gesture.Tap()
        .maxDistance(10)
        .maxDuration(250)
        .onEnd((e, success) => {
          // e.x is within the tap area, which spans the whole screen width
          // (absoluteX is off by the column's offset on iPad).
          if (success) runOnJS(go)(e.x < width * 0.3 ? -1 : 1);
        }),
    [go, width],
  );
  const paging = useMemo(() => Gesture.Race(swipe, tap), [swipe, tap]);

  // Pull the top bar down to close, as in every story viewer. Only the header
  // listens, so it never fights the story's own vertical scroll.
  const pullDown = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(12)
        .onUpdate((e) => {
          offsetY.value = Math.max(0, e.translationY);
        })
        .onEnd((e) => {
          if (e.translationY > 90 || e.velocityY > 700) runOnJS(close)();
          else offsetY.value = withTiming(0, { duration: 180 });
        }),
    [close, offsetY],
  );

  const pageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offsetX.value }],
    opacity: fade.value,
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: offsetY.value }],
    opacity: 1 - Math.min(offsetY.value / 600, 0.4),
  }));

  const openDetail = useCallback(
    (s: RecallStory, openCheck: boolean) => {
      track("recall_detail_opened", { from: "stories", check_package: openCheck, recall_number: s.report.details.recallNumber || null });
      router.push({
        pathname: "/recall-detail",
        params: { ...buildRecallDetailRouteParams(s.report, { photoUrl: s.photoUrl }), ...(openCheck ? { openCheck: "1" } : {}) },
      });
    },
    [router],
  );

  const share = useCallback(async (s: RecallStory) => {
    track("share_tapped", { what: "recall" });
    const label = `${s.brand} ${shortProductName(s.report)}`.trim();
    try {
      await Share.share({
        message: `Recall alert: ${label}. ${plainHeadline(s.report.details.reason)} Check yours: ${s.report.details.sourceUrl || FDA_RECALLS_PAGE}`,
      });
    } catch {
      // the user closed the share sheet
    }
  }, []);

  if (stories.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: "#1E2E22", paddingTop: insets.top + 20 }]}>
        <Text style={styles.emptyText}>No recalls to show right now.</Text>
        <Pressable style={[styles.secondaryBtn, styles.emptyBtn]} onPress={close}>
          <Text style={styles.secondaryBtnText}>Close</Text>
        </Pressable>
      </View>
    );
  }

  const gradient: [string, string] = story ? BACKGROUND[story.severity] : ["#1F3A27", "#0E1C12"];

  return (
    <Animated.View style={[{ flex: 1 }, sheetStyle]}>
      <LinearGradient colors={gradient} style={[styles.container, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <StatusBar style="light" />
        <GestureDetector gesture={pullDown}>
          <View>
            <ProgressBars stories={stories} index={index} />
            {story ? (
              <StoryHeader story={story} onClose={close} />
            ) : (
              <View style={styles.header}>
                <View style={{ flex: 1 }} />
                <CloseButton onPress={close} />
              </View>
            )}
          </View>
        </GestureDetector>

        <GestureDetector gesture={paging}>
          <Animated.View style={[styles.pageArea, pageStyle]}>
            <ScrollView key={index} style={{ flex: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
              {story ? <StoryBody story={story} /> : <CaughtUp stories={stories} />}
            </ScrollView>
          </Animated.View>
        </GestureDetector>

        {story ? (
          <View style={styles.actions}>
            <Pressable style={styles.primaryBtn} onPress={() => openDetail(story, true)} accessibilityRole="button">
              <Ionicons name="search" size={rp(18)} color="#1E1E1E" />
              <Text style={styles.primaryBtnText}>Check my package</Text>
            </Pressable>
            <Pressable style={styles.iconBtn} onPress={() => share(story)} accessibilityRole="button" accessibilityLabel="Share this recall">
              <Ionicons name="paper-plane-outline" size={rp(20)} color="#FFFFFF" />
            </Pressable>
            <Pressable style={styles.iconBtn} onPress={() => go(1)} accessibilityRole="button" accessibilityLabel="Next recall">
              <Ionicons name="arrow-forward" size={rp(20)} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : (
          <View style={styles.actions}>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => {
                track("recall_scan_at_home_tapped");
                router.replace("/(tabs)/scan");
              }}
              accessibilityRole="button"
            >
              <Ionicons name="barcode-outline" size={rp(19)} color="#1E1E1E" />
              <Text style={styles.primaryBtnText}>Scan what&apos;s at home</Text>
            </Pressable>
            <Pressable style={[styles.secondaryBtn, styles.doneBtn]} onPress={close} accessibilityRole="button">
              <Text style={styles.secondaryBtnText}>Done</Text>
            </Pressable>
          </View>
        )}
      </LinearGradient>
    </Animated.View>
  );
}

function ProgressBars({ stories, index }: { stories: RecallStory[]; index: number }) {
  if (stories.length <= MAX_PROGRESS_BARS) {
    return (
      <View style={styles.bars}>
        {stories.map((s, i) => (
          <ProgressSegment key={storyId(s.report)} done={i < index} current={i === index} />
        ))}
      </View>
    );
  }
  // Too many recalls for readable segments: one bar plus a counter.
  const shown = Math.min(index + 1, stories.length);
  return (
    <View style={styles.counterRow}>
      <View style={[styles.bar, { flex: 1 }]}>
        <View style={[styles.barFill, { width: `${(shown / stories.length) * 100}%` }]} />
      </View>
      <Text style={styles.counter}>
        {shown} / {stories.length}
      </Text>
    </View>
  );
}

/** One segment: filled once passed, and the current one fills in smoothly when it becomes active. */
function ProgressSegment({ done, current }: { done: boolean; current: boolean }) {
  const fill = useSharedValue(done || current ? 1 : 0);
  useEffect(() => {
    fill.value = withTiming(done || current ? 1 : 0, { duration: 200, easing: Easing.out(Easing.cubic) });
  }, [done, current, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.barFill, fillStyle]} />
    </View>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close recalls">
      <Ionicons name="close" size={rp(26)} color="#FFFFFF" />
    </Pressable>
  );
}

function StoryHeader({ story, onClose }: { story: RecallStory; onClose: () => void }) {
  const { report } = story;
  const reported = report.details.reportDate || report.initiatedDate;
  const firm = report.firmName.toLowerCase() !== story.brand.toLowerCase() ? report.firmName : "";
  const logo = report.logoKey ? getBrandReportLogoSource(report.logoKey) : null;
  return (
    <View style={styles.header}>
      <View style={[styles.avatar, { borderColor: SEVERITY_COLORS[story.severity].ring }]}>
        {story.photoUrl ? (
          <CachedImage source={{ uri: story.photoUrl }} style={styles.avatarImg} contentFit="cover" recyclingKey={story.photoUrl} />
        ) : logo ? (
          <Image source={logo} style={styles.avatarImg} resizeMode="contain" />
        ) : (
          <Text style={[styles.avatarText, { color: SEVERITY_COLORS[story.severity].ink }]}>{story.brand.charAt(0).toUpperCase()}</Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.brandRow}>
          <Text style={styles.brand} numberOfLines={1}>
            {story.brand}
          </Text>
          {story.isNew ? (
            <View style={styles.newPill}>
              <Text style={styles.newPillText}>NEW</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.headerSub} numberOfLines={1}>
          {firm ? `${firm} · ` : ""}FDA, {formatDate(reported)}
        </Text>
      </View>
      <CloseButton onPress={onClose} />
    </View>
  );
}

function StoryBody({ story }: { story: RecallStory }) {
  const { report, severity } = story;
  const details = report.details;
  const colors = SEVERITY_COLORS[severity];
  // The FDA grades recalls Class I–III; brand-new ones can still be ungraded.
  const graded = /^class\s+i/i.test(report.classification.trim());
  const kind = reasonKind(details.reason);
  const hazard = HAZARD[kind];
  const active = report.recallStatus === "ongoing";
  const product = shortProductName(report);

  return (
    <View style={styles.tapArea} accessibilityHint="Tap right for the next recall, left for the previous one">
      {story.matchesUser ? (
        // A brand match, not a product match: say so plainly.
        <View style={styles.youBanner}>
          <View style={styles.youIcon}>
            <Ionicons name="person" size={rp(14)} color="#1D4E89" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.youTitle}>You&apos;ve scanned {story.brand}</Text>
            <Text style={styles.youSub}>Check if yours is the product below.</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.hero}>
        <RecallStoryArt story={story} size={rp(220)} fit="contain" variant="hero" />
      </View>

      <View style={styles.chips}>
        <View style={[styles.chip, { backgroundColor: colors.ring }]}>
          <Text style={styles.chipStrong}>{graded ? `${SEVERITY_LABEL[severity]} · ${report.classification}` : "Not yet graded"}</Text>
        </View>
        <View style={[styles.chip, styles.chipGhost]}>
          <Ionicons name={hazard.icon} size={rp(13)} color="#FFFFFF" />
          <Text style={styles.chipText}>{hazard.label}</Text>
        </View>
        {!active ? (
          <View style={[styles.chip, styles.chipGhost]}>
            <Text style={styles.chipText}>Closed</Text>
          </View>
        ) : null}
      </View>

      <View style={{ gap: rp(6) }}>
        {product ? (
          <Text style={styles.product} numberOfLines={2}>
            {product}
          </Text>
        ) : null}
        <Text style={styles.headline}>{plainHeadline(details.reason)}</Text>
      </View>

      <AffectedCard story={story} />

      <View style={styles.doRow}>
        <Ionicons name="hand-left-outline" size={rp(18)} color="#FFFFFF" style={{ marginTop: rp(1) }} />
        <Text style={styles.doText}>{actionLine(kind, severity, active)}</Text>
      </View>
    </View>
  );
}

/** "Is yours affected?": the lot codes and places to compare a package against. */
function AffectedCard({ story }: { story: RecallStory }) {
  const details = story.report.details;
  const lots = parseLots(details.codeInfo);
  const allLots = ALL_LOTS.test(details.codeInfo ?? "");
  const codeText = (details.codeInfo ?? "").replace(/\s+/g, " ").trim();
  const dist = parseDistribution(details.distributionPattern);

  let where: string;
  if (dist.nationwide) where = "Sold nationwide";
  else if (dist.states.length > 0) {
    const shown = dist.states.slice(0, MAX_STATES_SHOWN).join(", ");
    const more = dist.states.length - MAX_STATES_SHOWN;
    where = `Sold in ${shown}${more > 0 ? ` +${more} more` : ""}`;
  } else where = details.distributionPattern.trim();

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Is yours affected?</Text>

      <View style={styles.cardRow}>
        <Ionicons name="barcode-outline" size={rp(18)} color="rgba(255,255,255,0.75)" />
        <View style={{ flex: 1, gap: rp(8) }}>
          {allLots ? (
            <Text style={styles.cardText}>Every lot is included. If you have it, it&apos;s affected.</Text>
          ) : lots.reliable ? (
            <>
              <Text style={styles.cardText}>Look for {lots.lots.length === 1 ? "this code" : "these codes"} on the package:</Text>
              <View style={styles.lotWrap}>
                {lots.lots.slice(0, MAX_LOT_CHIPS).map((lot) => (
                  <View key={lot.code} style={styles.lotChip}>
                    <Text style={styles.lotText} numberOfLines={1}>
                      {lot.code}
                    </Text>
                  </View>
                ))}
                {lots.lots.length > MAX_LOT_CHIPS ? (
                  <View style={[styles.lotChip, styles.lotMore]}>
                    <Text style={styles.lotText}>+{lots.lots.length - MAX_LOT_CHIPS} more</Text>
                  </View>
                ) : null}
              </View>
            </>
          ) : codeText && codeText.length <= MAX_CODE_TEXT ? (
            // Dates or codes the parser can't split ("Best if used by Dec 11 26 and …"): show them as written.
            <>
              <Text style={styles.cardText}>Look for this on the package:</Text>
              <View style={[styles.lotChip, styles.codeBox]}>
                <Text style={styles.lotText}>{codeText}</Text>
              </View>
            </>
          ) : (
            <Text style={styles.cardText}>The FDA didn&apos;t list clear lot codes. Tap Check my package for the full notice.</Text>
          )}
        </View>
      </View>

      {where ? (
        <View style={[styles.cardRow, styles.cardDivider]}>
          <Ionicons name="location-outline" size={rp(18)} color="rgba(255,255,255,0.75)" />
          <Text style={[styles.cardText, { flex: 1 }]} numberOfLines={3}>
            {where}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** The page after the last story: what Gutsy checked for you, and a way back into scanning. */
function CaughtUp({ stories }: { stories: RecallStory[] }) {
  const serious = stories.filter((s) => s.severity === "serious").length;
  const yours = stories.filter((s) => s.matchesUser);
  return (
    <View style={styles.doneWrap}>
      <View style={styles.doneBadge}>
        <Ionicons name="checkmark" size={rp(44)} color="#1F3A27" />
      </View>
      <Text style={styles.doneTitle}>You&apos;re all caught up</Text>
      <Text style={styles.doneSub}>
        Gutsy pulled {stories.length} food recall{stories.length === 1 ? "" : "s"} the FDA reported in the last 30 days.
      </Text>

      <View style={styles.doneStats}>
        <DoneStat value={stories.length} label="recalls" />
        <DoneStat value={serious} label="serious" />
        <DoneStat value={yours.length} label="your brands" />
      </View>

      <Text style={styles.doneNote}>
        {yours.length > 0
          ? `${yours.map((s) => s.brand).slice(0, 3).join(", ")}${yours.length > 3 ? " and more" : ""} ${yours.length === 1 ? "is a brand" : "are brands"} you've scanned. Check those packages first.`
          : "None of these are from brands you've scanned. Scan what's in your kitchen and Gutsy checks each one against FDA recalls."}
      </Text>
    </View>
  );
}

function DoneStat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.doneStat}>
      <Text style={styles.doneStatValue}>{value}</Text>
      <Text style={styles.doneStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: rp(18) },
  bars: { flexDirection: "row", gap: rp(4) },
  bar: { flex: 1, height: rp(3), borderRadius: rp(2), backgroundColor: "rgba(255,255,255,0.28)" },
  barFill: { height: rp(3), borderRadius: rp(2), backgroundColor: "#FFFFFF" },
  counterRow: { flexDirection: "row", alignItems: "center", gap: rp(10) },
  counter: { fontFamily: Fonts.button, fontSize: rp(12), color: "rgba(255,255,255,0.8)" },
  header: { flexDirection: "row", alignItems: "center", gap: rp(10), marginTop: rp(14), minHeight: rp(40) },
  avatar: { width: rp(40), height: rp(40), borderRadius: rp(20), borderWidth: 2, overflow: "hidden", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  avatarImg: { width: "100%", height: "100%" },
  avatarText: { fontFamily: Fonts.pageTitle, fontSize: rp(16) },
  brandRow: { flexDirection: "row", alignItems: "center", gap: rp(6) },
  brand: { flexShrink: 1, fontFamily: Fonts.pageTitle, fontSize: rp(15), color: "#FFFFFF" },
  newPill: { borderRadius: rp(6), paddingHorizontal: rp(6), paddingVertical: rp(2), backgroundColor: "#FFFFFF" },
  newPillText: { fontFamily: Fonts.button, fontSize: rp(10), letterSpacing: rp(0.6), color: "#1E1E1E" },
  headerSub: { fontFamily: Fonts.body, fontSize: rp(12), color: "rgba(255,255,255,0.7)", marginTop: rp(1) },
  // Runs past the container's side padding so taps and swipes reach the screen
  // edges; the body puts the padding back for the content.
  pageArea: { flex: 1, marginHorizontal: -rp(18) },
  body: { paddingTop: rp(16), paddingBottom: rp(12), paddingHorizontal: rp(18) },
  tapArea: { gap: rp(16) },
  youBanner: { flexDirection: "row", alignItems: "center", gap: rp(10), borderRadius: rp(16), paddingHorizontal: rp(12), paddingVertical: rp(10), backgroundColor: "#FFFFFF" },
  youIcon: { width: rp(28), height: rp(28), borderRadius: rp(14), alignItems: "center", justifyContent: "center", backgroundColor: "#E4EEFA" },
  youTitle: { fontFamily: Fonts.button, fontSize: rp(14), color: "#1D4E89" },
  youSub: { fontFamily: Fonts.body, fontSize: rp(12), color: "#3F5A7A", marginTop: rp(1) },
  hero: { height: rp(230), borderRadius: rp(24), overflow: "hidden" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: rp(8) },
  chip: { flexDirection: "row", alignItems: "center", gap: rp(5), borderRadius: rp(999), paddingHorizontal: rp(11), paddingVertical: rp(6) },
  chipGhost: { backgroundColor: "rgba(255,255,255,0.14)" },
  chipStrong: { fontFamily: Fonts.button, fontSize: rp(12), color: "#FFFFFF" },
  chipText: { fontFamily: Fonts.button, fontSize: rp(12), color: "#FFFFFF" },
  product: { fontFamily: Fonts.button, fontSize: rp(14), color: "rgba(255,255,255,0.75)" },
  headline: { fontFamily: Fonts.pageTitle, fontSize: rp(25), lineHeight: rp(31), color: "#FFFFFF", letterSpacing: rp(-0.4) },
  card: { borderRadius: rp(20), padding: rp(14), gap: rp(12), backgroundColor: "rgba(255,255,255,0.09)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  cardTitle: { fontFamily: Fonts.pageTitle, fontSize: rp(15), color: "#FFFFFF" },
  cardRow: { flexDirection: "row", gap: rp(10) },
  cardDivider: { paddingTop: rp(12), borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.12)" },
  cardText: { fontFamily: Fonts.body, fontSize: rp(14), lineHeight: rp(20), color: "rgba(255,255,255,0.9)" },
  lotWrap: { flexDirection: "row", flexWrap: "wrap", gap: rp(6) },
  lotChip: { maxWidth: "100%", borderRadius: rp(8), paddingHorizontal: rp(9), paddingVertical: rp(5), backgroundColor: "rgba(255,255,255,0.92)" },
  lotMore: { backgroundColor: "rgba(255,255,255,0.18)" },
  codeBox: { alignSelf: "flex-start", paddingVertical: rp(8) },
  lotText: { fontFamily: Fonts.button, fontSize: rp(13), letterSpacing: rp(0.4), color: "#1E1E1E" },
  doRow: { flexDirection: "row", gap: rp(10), paddingHorizontal: rp(2) },
  doText: { flex: 1, fontFamily: Fonts.button, fontSize: rp(14), lineHeight: rp(20), color: "#FFFFFF" },
  actions: { flexDirection: "row", gap: rp(10), paddingTop: rp(10) },
  primaryBtn: { flex: 1, height: rp(52), borderRadius: rp(16), backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: rp(8) },
  primaryBtnText: { fontFamily: Fonts.button, fontSize: rp(15), color: "#1E1E1E" },
  iconBtn: { width: rp(52), height: rp(52), borderRadius: rp(16), borderWidth: 1.5, borderColor: "rgba(255,255,255,0.45)", alignItems: "center", justifyContent: "center" },
  secondaryBtn: {
    flex: 1,
    height: rp(52),
    borderRadius: rp(16),
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.5)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(6),
  },
  secondaryBtnText: { fontFamily: Fonts.button, fontSize: rp(15), color: "#FFFFFF" },
  emptyBtn: { flex: 0, alignSelf: "flex-start", paddingHorizontal: rp(28) },
  // Caught-up page: the scan action gets the room, Done stays compact.
  doneBtn: { flex: 0, width: rp(104) },
  emptyText: { fontFamily: Fonts.body, fontSize: rp(16), color: "#FFFFFF", marginBottom: rp(20) },
  doneWrap: { alignItems: "center", paddingTop: rp(48), gap: rp(14) },
  doneBadge: { width: rp(88), height: rp(88), borderRadius: rp(44), backgroundColor: "#CFE8D3", alignItems: "center", justifyContent: "center", marginBottom: rp(6) },
  doneTitle: { fontFamily: Fonts.pageTitle, fontSize: rp(27), letterSpacing: rp(-0.4), color: "#FFFFFF", textAlign: "center" },
  doneSub: { fontFamily: Fonts.body, fontSize: rp(15), lineHeight: rp(21), color: "rgba(255,255,255,0.8)", textAlign: "center", paddingHorizontal: rp(8) },
  doneStats: { flexDirection: "row", gap: rp(10), alignSelf: "stretch", marginTop: rp(10) },
  doneStat: { flex: 1, alignItems: "center", borderRadius: rp(18), paddingVertical: rp(14), backgroundColor: "rgba(255,255,255,0.09)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  doneStatValue: { fontFamily: Fonts.pageTitle, fontSize: rp(26), color: "#FFFFFF" },
  doneStatLabel: { fontFamily: Fonts.button, fontSize: rp(12), color: "rgba(255,255,255,0.7)", marginTop: rp(2) },
  doneNote: { fontFamily: Fonts.body, fontSize: rp(14), lineHeight: rp(20), color: "rgba(255,255,255,0.85)", textAlign: "center", paddingHorizontal: rp(8), marginTop: rp(6) },
});
