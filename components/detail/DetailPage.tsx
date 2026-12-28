/**
 * Shared building blocks for the ingredient and additive detail pages:
 * a risk-tinted hero with a category medallion and verdict meter, fact tiles,
 * a grouped reasons list, notes, read-more text, the product row and footer.
 * Every size is rp() at the iPhone 17 Pro; iPads get the same column via PhoneFrame.
 */

import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp } from "@/lib/hooks/use-responsive";
import { getScoreTier } from "@/lib/scan-result/risk-colors";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React, { useMemo, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

export type IconName = React.ComponentProps<typeof Ionicons>["name"];

export const DetailColors = {
  page: "#FAF8F3",
  ink: "#2E2E2E",
  body: "#4A564C",
  muted: "#6B6F68",
  hairline: "#F0EEE8",
  footerRule: "#ECE9E0",
  primary: ScanResultColors.primary,
  noteBg: "#EEF3E8",
  noteText: "#34433A",
} as const;

/** One verdict: hero tint, meter colour and the words shown. */
export type DetailTone = {
  label: string;
  /** Hero background. */
  tint: string;
  /** Meter fill and medallion icon. */
  accent: string;
  /** Verdict text on the tint (passes 4.5:1). */
  ink: string;
  /** Small text on the tint (eyebrow, meter ends). */
  soft: string;
  /** Icon-chip background in the reasons list. */
  chipBg: string;
  /** Which meter segment is lit (0-based); null hides the meter. */
  step: number | null;
  steps: number;
  scaleLow: string;
  scaleHigh: string;
};

const RED = { tint: "#F7E4E1", accent: ScanResultColors.riskRed, ink: "#A02A29", soft: "#6E3B39", chipBg: ScanResultColors.riskRedBg };
const AMBER = { tint: "#F7EBD4", accent: ScanResultColors.riskAmber, ink: "#7A4A06", soft: "#6A4A17", chipBg: ScanResultColors.riskAmberBg };
const GREEN = { tint: "#E5EEDA", accent: ScanResultColors.riskGreen, ink: ScanResultColors.riskGreenText, soft: "#3B5A2A", chipBg: ScanResultColors.riskGreenBg };
const NEUTRAL = { tint: "#EEF0EA", accent: ScanResultColors.chevron, ink: "#3D4D40", soft: "#55604F", chipBg: ScanResultColors.neutralBg };

/** Ingredient levels, with the same words as the scan result rows. */
export function ingredientTone(level: string): DetailTone {
  const scale = { steps: 4, scaleLow: "Beneficial", scaleHigh: "High risk" };
  switch (level) {
    case "hi":
      return { ...RED, ...scale, label: "High risk", step: 3 };
    case "med":
      return { ...AMBER, ...scale, label: "Warning", step: 2 };
    case "lo":
      return { ...AMBER, ...scale, label: "Low risk", step: 1 };
    case "ben":
      return { ...GREEN, ...scale, label: "Beneficial", step: 0 };
    default:
      return { ...NEUTRAL, ...scale, label: "Neutral", step: null };
  }
}

/** Additive levels: three steps, the profile's own wording. */
export function additiveTone(level: "high" | "moderate" | "low"): DetailTone {
  const scale = { steps: 3, scaleLow: "Low", scaleHigh: "High" };
  switch (level) {
    case "high":
      return { ...RED, ...scale, label: "High concern", step: 2 };
    case "moderate":
      return { ...AMBER, ...scale, label: "Moderate concern", step: 1 };
    default:
      return { ...GREEN, ...scale, label: "Low concern", step: 0 };
  }
}

const CATEGORY_ICONS: Record<string, IconName> = {
  whole_food: "leaf-outline",
  flavor: "sparkles-outline",
  protein: "egg-outline",
  sweetener: "cube-outline",
  fortificant: "medical-outline",
  preservative: "shield-checkmark-outline",
  oil: "water-outline",
  gum: "layers-outline",
  color: "color-palette-outline",
  emulsifier: "git-merge-outline",
  inert: "beaker-outline",
  other: "nutrition-outline",
};

/** Medallion icon from a library category, or from role / additive category words. */
export function categoryIcon(category: string | null | undefined, words = ""): IconName {
  if (category && CATEGORY_ICONS[category]) return CATEGORY_ICONS[category];
  const w = words.toLowerCase();
  if (/preserv|antioxid/.test(w)) return CATEGORY_ICONS.preservative;
  if (/colou?r|dye/.test(w)) return CATEGORY_ICONS.color;
  if (/sweet|sugar|syrup/.test(w)) return CATEGORY_ICONS.sweetener;
  if (/emulsif/.test(w)) return CATEGORY_ICONS.emulsifier;
  if (/thicken|gum|stabili|gelling/.test(w)) return CATEGORY_ICONS.gum;
  if (/flavou?r|enhancer/.test(w)) return CATEGORY_ICONS.flavor;
  if (/oil|fat/.test(w)) return CATEGORY_ICONS.oil;
  if (/protein/.test(w)) return CATEGORY_ICONS.protein;
  if (/vitamin|mineral|fortif/.test(w)) return CATEGORY_ICONS.fortificant;
  if (category === undefined || /additive|acid|agent/.test(w)) return "flask-outline";
  return CATEGORY_ICONS.other;
}

/** Row icon for one concern or positive, by keyword; plain mark otherwise. */
export function reasonIcon(text: string, positive: boolean): IconName {
  const t = text.toLowerCase();
  if (positive) {
    if (/fiber|fibre|prebiotic/.test(t)) return "leaf-outline";
    if (/protein/.test(t)) return "barbell-outline";
    if (/energy/.test(t)) return "flash-outline";
    if (/vitamin|mineral|iron|calcium/.test(t)) return "medical-outline";
    return "checkmark";
  }
  if (/blood sugar|insulin|glucose|spike/.test(t)) return "trending-up-outline";
  if (/bloat|gas|digest|gut|stomach|laxative/.test(t)) return "pulse-outline";
  if (/calori|full|satiety|overeat/.test(t)) return "remove-circle-outline";
  return "alert-circle-outline";
}

export function DetailHero({
  topInset,
  kind,
  name,
  icon,
  tone,
  onBack,
}: {
  topInset: number;
  kind: string;
  name: string;
  icon: IconName;
  tone: DetailTone;
  onBack: () => void;
}) {
  return (
    <View style={[styles.hero, { backgroundColor: tone.tint, paddingTop: topInset + rp(6) }]}>
      {/* Pulling the page down stretches past the hero; keep its colour up there. */}
      <View pointerEvents="none" style={[styles.heroOverscroll, { backgroundColor: tone.tint }]} />
      <View style={styles.navRow}>
        <Pressable onPress={onBack} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back" hitSlop={rp(6)}>
          <Ionicons name="chevron-back" size={rp(20)} color={DetailColors.ink} />
        </Pressable>
        <Text style={[styles.navLabel, { color: tone.soft }]}>{kind}</Text>
        <View style={styles.navSpacer} />
      </View>

      <View style={styles.heroBody}>
        <View style={[styles.medallion, { shadowColor: tone.ink }]}>
          <Ionicons name={icon} size={rp(30)} color={tone.ink} />
        </View>
        <Text style={styles.name} accessibilityRole="header">{name}</Text>
        <View style={styles.verdict}>
          <Text style={[styles.verdictLabel, { color: tone.ink }]}>{tone.label}</Text>
          {tone.step != null ? (
            <>
              <View style={styles.meter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {Array.from({ length: tone.steps }, (_, i) => (
                  <View
                    key={i}
                    style={[styles.meterSeg, { backgroundColor: i === tone.step ? tone.accent : "rgba(46,46,46,0.10)" }]}
                  />
                ))}
              </View>
              <View style={styles.meterEnds}>
                <Text style={[styles.meterEnd, { color: tone.soft }]}>{tone.scaleLow}</Text>
                <Text style={[styles.meterEnd, { color: tone.soft }]}>{tone.scaleHigh}</Text>
              </View>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** The rounded sheet that overlaps the hero; holds everything below it. */
export function DetailSheet({ children, bottomPadding }: { children: React.ReactNode; bottomPadding: number }) {
  return <View style={[styles.sheet, { paddingBottom: bottomPadding }]}>{children}</View>;
}

export function LeadText({ children }: { children: string }) {
  return <Text style={styles.lead}>{children}</Text>;
}

export type FactTile = { icon: IconName; label: string; value: string };

export function FactTiles({ tiles }: { tiles: FactTile[] }) {
  if (tiles.length === 0) return null;
  return (
    <View style={styles.tiles}>
      {tiles.map((t) => (
        <View key={t.label} style={styles.tile}>
          <Ionicons name={t.icon} size={rp(18)} color={DetailColors.primary} />
          <View style={styles.tileText}>
            <Text style={styles.tileLabel} numberOfLines={1}>{t.label}</Text>
            <Text style={styles.tileValue} numberOfLines={2}>{t.value}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle} accessibilityRole="header">{children}</Text>;
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
}

export type Reason = { text: string; positive: boolean };

/** Concerns then positives in one grouped list. */
export function ReasonList({ reasons, tone }: { reasons: Reason[]; tone: DetailTone }) {
  if (reasons.length === 0) return null;
  return (
    <View style={styles.card}>
      {reasons.map((r, i) => (
        <View key={`${i}-${r.text}`} style={[styles.reasonRow, i < reasons.length - 1 && styles.reasonDivider]}>
          <View style={[styles.reasonChip, { backgroundColor: r.positive ? ScanResultColors.riskGreenBg : tone.chipBg }]}>
            <Ionicons
              name={reasonIcon(r.text, r.positive)}
              size={rp(17)}
              color={r.positive ? ScanResultColors.riskGreenDark : tone.ink}
            />
          </View>
          <Text style={[styles.reasonText, r.positive && reasons.some((x) => !x.positive) && styles.reasonTextSoft]}>
            {r.text.replace(/\.\s*$/, "")}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function NoteCard({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <View style={styles.note}>
      <View style={styles.noteIcon}>
        <Ionicons name={icon} size={rp(16)} color="#FFFFFF" />
      </View>
      <View style={styles.noteText}>
        <Text style={styles.noteTitle}>{title}</Text>
        <Text style={styles.noteBody}>{body}</Text>
      </View>
    </View>
  );
}

/** Body text clamped to a few lines, with Read more when it is long. */
export function ReadMoreText({ text, lines = 4, inCard = false }: { text: string; lines?: number; inCard?: boolean }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 230 || text.includes("\n\n");
  const paragraphs = open ? text.split(/\n\n+/).filter(Boolean) : [text.replace(/\n\n+/g, " ")];
  const body = (
    <>
      {paragraphs.map((p, i) => (
        <Text key={i} style={styles.body} numberOfLines={!open && long ? lines : undefined}>
          {p}
        </Text>
      ))}
      {long ? (
        <Pressable onPress={() => setOpen((v) => !v)} hitSlop={rp(8)} style={styles.readMore} accessibilityRole="button">
          <Text style={styles.readMoreText}>{open ? "Show less" : "Read more"}</Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={rp(13)} color={DetailColors.primary} />
        </Pressable>
      ) : null}
    </>
  );
  return inCard ? <View style={[styles.card, styles.cardPadded]}>{body}</View> : <View style={styles.textBlock}>{body}</View>;
}

export function FoundInRow({
  product,
  score,
  imageUrl,
  onPress,
}: {
  product: string;
  score: number | null;
  /** The product's photo; the box icon shows when there is none or it fails to load. */
  imageUrl?: string;
  onPress: () => void;
}) {
  const tier = score != null ? getScoreTier(score) : null;
  const [photoFailed, setPhotoFailed] = useState(false);
  const showPhoto = !!imageUrl && /^(https?|file):/i.test(imageUrl) && !photoFailed;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, styles.foundIn, pressed && styles.pressed]} accessibilityRole="button">
      <View style={[styles.foundInThumb, showPhoto && styles.foundInThumbPhoto]}>
        {showPhoto ? (
          <Image
            source={{ uri: imageUrl }}
            contentFit="cover"
            transition={{ duration: 180, effect: "cross-dissolve" }}
            cachePolicy="memory-disk"
            style={styles.foundInPhoto}
            onError={() => setPhotoFailed(true)}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <Ionicons name="cube-outline" size={rp(20)} color={DetailColors.primary} />
        )}
      </View>
      <View style={styles.foundInText}>
        <Text style={styles.foundInLabel}>Found in</Text>
        <Text style={styles.foundInName} numberOfLines={1}>{product}</Text>
      </View>
      {tier && score != null ? (
        <View style={[styles.scoreRing, { borderColor: tier.accent }]}>
          <Text style={[styles.scoreNum, { color: tier.color }]}>{score}</Text>
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={rp(16)} color={ScanResultColors.chevron} />
      )}
    </Pressable>
  );
}

export function SourcesFooter({
  sources,
  onOpenSource,
  onAbout,
}: {
  sources: { label: string; url: string }[];
  onOpenSource: (url: string) => void;
  onAbout: () => void;
}) {
  return (
    <View style={styles.footer}>
      {sources.length > 0 ? (
        <View style={styles.sourceRow}>
          {sources.map((s) => (
            <Text key={s.url} style={styles.sourceLink} onPress={() => onOpenSource(s.url)} accessibilityRole="link">
              {s.label}
            </Text>
          ))}
        </View>
      ) : null}
      <Text style={styles.disclaimer}>
        General information, not medical advice.{" "}
        <Text style={styles.disclaimerLink} onPress={onAbout} accessibilityRole="button">How Gutsy gets this</Text>
      </Text>
    </View>
  );
}

export function FloatingCta({ label, bottomInset, onPress }: { label: string; bottomInset: number; onPress: () => void }) {
  return (
    <View style={[styles.ctaWrap, { bottom: Math.max(bottomInset, rp(16)) + rp(4) }]} pointerEvents="box-none">
      <Pressable onPress={onPress} style={({ pressed }) => [styles.cta, pressed && styles.pressed]} accessibilityRole="button">
        <Text style={styles.ctaText}>{label}</Text>
        <Ionicons name="arrow-forward" size={rp(17)} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

/**
 * A cream band behind the status bar that fades in once the hero scrolls away,
 * so scrolled text never sits under the clock. Pass onScroll to the ScrollView.
 */
export function useStatusBarScrim(topInset: number) {
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }),
    [scrollY],
  );
  const opacity = scrollY.interpolate({ inputRange: [rp(160), rp(220)], outputRange: [0, 1], extrapolate: "clamp" });
  const scrim = (
    <Animated.View
      pointerEvents="none"
      style={[styles.scrim, { height: topInset, opacity }]}
    />
  );
  return { onScroll, scrim };
}

/** Space the floating button needs under the scroll content. */
export function floatingCtaSpace(bottomInset: number): number {
  return Math.max(bottomInset, rp(16)) + rp(4) + rp(54) + rp(24);
}

/** "hfcs" → "HFCS", "garbanzo beans" → "Garbanzo beans". */
export function displayAlias(alias: string): string {
  const a = alias.trim();
  if (/^[a-z0-9-]{2,5}$/i.test(a) && !/\s/.test(a)) return a.toUpperCase();
  return a.charAt(0).toUpperCase() + a.slice(1);
}

const cardShadow = {
  shadowColor: "#2E2E2E",
  shadowOffset: { width: 0, height: rp(4) },
  shadowOpacity: 0.05,
  shadowRadius: rp(12),
  elevation: 2,
};

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: rp(20),
    paddingBottom: rp(52),
    gap: rp(18),
  },
  heroOverscroll: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: "100%",
    height: rp(1000),
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: rp(40),
    height: rp(40),
    borderRadius: rp(20),
    backgroundColor: "rgba(255,255,255,0.78)",
    alignItems: "center",
    justifyContent: "center",
  },
  navLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rp(12),
    letterSpacing: rp(1),
    textTransform: "uppercase",
  },
  navSpacer: { width: rp(40) },
  heroBody: {
    alignItems: "center",
    gap: rp(14),
  },
  medallion: {
    width: rp(68),
    height: rp(68),
    borderRadius: rp(34),
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowOffset: { width: 0, height: rp(6) },
    shadowOpacity: 0.12,
    shadowRadius: rp(16),
    elevation: 3,
  },
  name: {
    fontFamily: Fonts.pageTitle,
    fontSize: rp(26),
    lineHeight: rp(31),
    letterSpacing: rp(-0.6),
    color: DetailColors.ink,
    textAlign: "center",
    maxWidth: rp(320),
  },
  verdict: {
    alignItems: "center",
    gap: rp(8),
    width: rp(200),
  },
  verdictLabel: {
    fontFamily: Fonts.pageTitle,
    fontSize: rp(14),
  },
  meter: {
    flexDirection: "row",
    gap: rp(4),
    alignSelf: "stretch",
  },
  meterSeg: {
    flex: 1,
    height: rp(5),
    borderRadius: rp(2.5),
  },
  meterEnds: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignSelf: "stretch",
  },
  meterEnd: {
    fontFamily: Fonts.smallLabel,
    fontSize: rp(10.5),
  },
  sheet: {
    marginTop: rp(-28),
    backgroundColor: DetailColors.page,
    borderTopLeftRadius: rp(26),
    borderTopRightRadius: rp(26),
    paddingHorizontal: rp(20),
    paddingTop: rp(24),
    gap: rp(24),
  },
  lead: {
    fontFamily: Fonts.productName,
    fontSize: rp(17),
    lineHeight: rp(25),
    letterSpacing: rp(-0.15),
    color: DetailColors.ink,
  },
  tiles: {
    flexDirection: "row",
    gap: rp(8),
  },
  tile: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: rp(16),
    paddingVertical: rp(12),
    paddingHorizontal: rp(11),
    gap: rp(8),
    ...cardShadow,
  },
  tileText: { gap: rp(1) },
  tileLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rp(10),
    letterSpacing: rp(0.4),
    textTransform: "uppercase",
    color: DetailColors.muted,
  },
  tileValue: {
    fontFamily: Fonts.cardTitle,
    fontSize: rp(13),
    lineHeight: rp(17),
    color: DetailColors.ink,
  },
  section: { gap: rp(12) },
  sectionTitle: {
    fontFamily: Fonts.pageTitle,
    fontSize: rp(18),
    lineHeight: rp(23),
    letterSpacing: rp(-0.3),
    color: DetailColors.ink,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: rp(20),
    paddingHorizontal: rp(16),
    ...cardShadow,
  },
  cardPadded: {
    paddingVertical: rp(16),
    gap: rp(10),
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    paddingVertical: rp(14),
  },
  reasonDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderBottomColor: DetailColors.hairline,
  },
  reasonChip: {
    width: rp(32),
    height: rp(32),
    borderRadius: rp(10),
    alignItems: "center",
    justifyContent: "center",
  },
  reasonText: {
    flex: 1,
    fontFamily: Fonts.productName,
    fontSize: rp(14.5),
    lineHeight: rp(20),
    color: DetailColors.ink,
  },
  reasonTextSoft: {
    fontFamily: Fonts.body,
    color: DetailColors.body,
  },
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rp(12),
    backgroundColor: DetailColors.noteBg,
    borderRadius: rp(18),
    paddingVertical: rp(14),
    paddingHorizontal: rp(16),
  },
  noteIcon: {
    width: rp(30),
    height: rp(30),
    borderRadius: rp(15),
    backgroundColor: DetailColors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  noteText: { flex: 1, gap: rp(2) },
  noteTitle: {
    fontFamily: Fonts.pageTitle,
    fontSize: rp(12.5),
    color: DetailColors.primary,
  },
  noteBody: {
    fontFamily: Fonts.body,
    fontSize: rp(13.5),
    lineHeight: rp(20),
    color: DetailColors.noteText,
  },
  textBlock: { gap: rp(10) },
  body: {
    fontFamily: Fonts.body,
    fontSize: rp(15),
    lineHeight: rp(23),
    color: DetailColors.body,
  },
  readMore: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: rp(4),
  },
  readMoreText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rp(13.5),
    color: DetailColors.primary,
  },
  foundIn: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    paddingVertical: rp(12),
    paddingLeft: rp(12),
  },
  foundInThumb: {
    width: rp(44),
    height: rp(44),
    borderRadius: rp(13),
    backgroundColor: ScanResultColors.imageBg,
    alignItems: "center",
    justifyContent: "center",
  },
  foundInThumbPhoto: {
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: DetailColors.footerRule,
  },
  foundInPhoto: { width: "100%", height: "100%" },
  foundInText: { flex: 1, minWidth: 0, gap: rp(1) },
  foundInLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rp(11.5),
    color: DetailColors.muted,
  },
  foundInName: {
    fontFamily: Fonts.cardTitle,
    fontSize: rp(14.5),
    color: DetailColors.ink,
  },
  scoreRing: {
    width: rp(38),
    height: rp(38),
    borderRadius: rp(19),
    borderWidth: rp(3),
    alignItems: "center",
    justifyContent: "center",
  },
  scoreNum: {
    fontFamily: Fonts.scoreNumber,
    fontSize: rp(13),
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: DetailColors.footerRule,
    paddingTop: rp(16),
    gap: rp(10),
  },
  sourceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: rp(16),
    rowGap: rp(6),
  },
  sourceLink: {
    fontFamily: Fonts.cardTitle,
    fontSize: rp(12.5),
    color: DetailColors.primary,
  },
  disclaimer: {
    fontFamily: Fonts.body,
    fontSize: rp(11.5),
    lineHeight: rp(17),
    color: DetailColors.muted,
  },
  disclaimerLink: {
    fontFamily: Fonts.cardTitle,
    color: DetailColors.primary,
  },
  ctaWrap: {
    position: "absolute",
    left: rp(20),
    right: rp(20),
  },
  cta: {
    height: rp(54),
    borderRadius: rp(27),
    backgroundColor: DetailColors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(8),
    shadowColor: DetailColors.primary,
    shadowOffset: { width: 0, height: rp(8) },
    shadowOpacity: 0.3,
    shadowRadius: rp(18),
    elevation: 6,
  },
  ctaText: {
    fontFamily: Fonts.button,
    fontSize: rp(15.5),
    color: "#FFFFFF",
  },
  pressed: { opacity: 0.85 },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: DetailColors.page,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: DetailColors.footerRule,
  },
});
