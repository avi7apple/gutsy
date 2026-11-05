import { FadeIn, ShimmerCircle } from "@/components/SkeletonCard";
import { CachedImage } from "@/components/ui/CachedImage";
import { rf } from "@/lib/hooks/use-responsive";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { getBrandReportLogoSource } from "@/lib/logo-assets";
import { shortProductName, storyId, type RecallSeverity, type RecallStory } from "@/lib/recall-stories";
import { LinearGradient } from "expo-linear-gradient";
import { recallPhotoCredit, recallPhotoKind, recallPhotoShortNote } from "@/lib/recall-photo-credit";
import { RECALL_CATEGORY_PHOTOS, recallCategoryPhotoCredit } from "@/lib/recall-category-photos";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import React from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

export const SEVERITY_COLORS: Record<RecallSeverity, { ring: string; tint: string; deep: string; ink: string }> = {
  serious: { ring: "#E24B4A", tint: "#FDF0F0", deep: "#F6CFCF", ink: "#791F1F" },
  moderate: { ring: "#EF9F27", tint: "#FDF4E6", deep: "#F5D9AE", ink: "#633806" },
  minor: { ring: "#C9B458", tint: "#FAF6E6", deep: "#E9DFB4", ink: "#5C5220" },
};
const SEEN_RING = "#D8DED9";

/** Brand logo when the app bundles one, otherwise a category icon. */
/** "Sweet Sensi Elevated Edibles…" under a "Sweet Sensi" heading → "Elevated Edibles…". */
function withoutBrand(product: string, brand: string): string {
  const trimmed = product.toLowerCase().startsWith(brand.toLowerCase()) ? product.slice(brand.length).trim() : product;
  return trimmed || product;
}

/** Product photo when we found a reliable one; else brand logo; else a category icon. */
export function RecallStoryArt({
  story,
  size,
  seen,
  fit = "cover",
  variant = "bubble",
}: {
  story: RecallStory;
  size: number;
  seen?: boolean;
  fit?: "cover" | "contain";
  /** "hero" = the large card in the story viewer. */
  variant?: "bubble" | "hero";
}) {
  const colors = SEVERITY_COLORS[story.severity];
  const photoCredit = recallPhotoCredit(story.photoUrl);
  if (story.photoUrl) {
    return (
      <View style={[styles.art, { backgroundColor: "#FFFFFF" }]}>
        <CachedImage
          source={{ uri: story.photoUrl }}
          style={[StyleSheet.absoluteFill, seen && styles.photoSeen]}
          contentFit={fit}
          recyclingKey={story.photoUrl}
          accessibilityLabel={`${story.brand} product photo`}
        />
        {variant === "hero" && photoCredit ? (
          <View style={styles.creditBar}>
            <Text style={styles.creditText} numberOfLines={1}>
              {photoCredit}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }
  const logo = story.report.logoKey ? getBrandReportLogoSource(story.report.logoKey) : null;
  if (logo) {
    return (
      <View style={[styles.art, { backgroundColor: "#FFFFFF" }]}>
        <Image source={logo} style={{ width: size * 0.62, height: size * 0.62 }} resizeMode="contain" />
      </View>
    );
  }
  // Last resort, and it always exists: a real photo of this *kind* of product,
  // labelled as representative wherever it's shown large.
  const representative = RECALL_CATEGORY_PHOTOS[story.photoCategory];
  if (representative) {
    return (
      <View style={[styles.art, { backgroundColor: "#FFFFFF" }]}>
        <CachedImage
          source={representative}
          style={[StyleSheet.absoluteFill, seen && styles.photoSeen]}
          contentFit="cover"
          accessibilityLabel={`Representative photo of ${story.photoCategory.replace(/-/g, " ")}`}
        />
        {variant === "bubble" ? (
          // Names the brand on the picture, so a stock photo is never taken for its package.
          <View style={styles.brandBadge}>
            <Text style={styles.brandBadgeText} numberOfLines={1}>
              {story.brand}
            </Text>
          </View>
        ) : null}
        {variant === "hero" ? (
          <View style={styles.repBar}>
            <Text style={styles.repTitle}>Representative photo · not the recalled package</Text>
            <Text style={styles.repCredit} numberOfLines={1}>
              {recallCategoryPhotoCredit(story.photoCategory)}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  const wash: [string, string] = seen ? ["#F4F6F4", "#E4E9E5"] : [colors.tint, colors.deep];
  if (variant === "hero") {
    // No photo exists for this product: a designed card that names it plainly.
    return (
      <LinearGradient colors={wash} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.poster}>
        <MaterialCommunityIcons name={story.icon} size={190} color={colors.ink} style={styles.posterWatermark} />
        <View style={styles.posterBadge}>
          <MaterialCommunityIcons name={story.icon} size={40} color={colors.ink} />
        </View>
        <Text style={[styles.posterBrand, { color: colors.ink }]} numberOfLines={2}>
          {story.brand}
        </Text>
        <Text style={[styles.posterProduct, { color: colors.ink }]} numberOfLines={2}>
          {withoutBrand(shortProductName(story.report), story.brand)}
        </Text>
        <Text style={[styles.posterNote, { color: colors.ink }]}>No product photo in the FDA notice</Text>
      </LinearGradient>
    );
  }
  return (
    <LinearGradient colors={wash} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.art}>
      <MaterialCommunityIcons name={story.icon} size={size * 0.44} color={seen ? Colors.textMuted : colors.ink} />
    </LinearGradient>
  );
}

interface Props {
  stories: RecallStory[];
  loading: boolean;
  onOpen: (index: number) => void;
  /** Staggers this section's reveal against the other Home sections. */
  revealDelay?: number;
}

export function RecallStoriesRow({ stories, loading, onOpen, revealDelay = 0 }: Props) {
  if (!loading && stories.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Latest recalls</Text>
        {stories.length > 0 ? (
          <Pressable onPress={() => onOpen(0)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>View all {stories.length}</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        style={styles.rowScroll}
      >
        {loading
          ? Array.from({ length: 5 }, (_, i) => (
              <View key={i} style={styles.story}>
                <ShimmerCircle size={72} />
              </View>
            ))
          : (
            <FadeIn visible={true} delay={revealDelay} style={styles.rowFade}>
              {stories.map((story, index) => {
                const colors = SEVERITY_COLORS[story.severity];
                const tag = story.matchesUser ? "YOU" : story.isNew && !story.seen ? "NEW" : null;
                const hasLogo = !!story.report.logoKey && getBrandReportLogoSource(story.report.logoKey) != null;
                const photoNote = recallPhotoShortNote(recallPhotoKind(story.photoUrl, hasLogo));
                return (
                  <Pressable
                    key={storyId(story.report)}
                    style={styles.story}
                    onPress={() => onOpen(index)}
                    accessibilityRole="button"
                    accessibilityLabel={`${story.brand} recall, ${story.severity}${
                      story.matchesUser ? ", a brand you've scanned" : ""
                    }${story.seen ? ", seen" : ""}`}
                  >
                    <View style={[styles.ring, { backgroundColor: story.seen ? SEEN_RING : colors.ring }]}>
                      <View style={styles.ringGap}>
                        <RecallStoryArt story={story} size={60} seen={story.seen} />
                      </View>
                    </View>
                    {tag ? (
                      <View style={[styles.tag, { backgroundColor: tag === "YOU" ? "#1D4E89" : "#E24B4A" }]}>
                        <Text style={styles.tagText}>{tag}</Text>
                      </View>
                    ) : null}
                    <Text style={[styles.label, story.seen && styles.labelSeen]} numberOfLines={1}>
                      {story.brand}
                    </Text>
                    {photoNote ? (
                      <Text style={styles.photoNote} numberOfLines={1}>
                        {photoNote}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </FadeIn>
          )}
      </ScrollView>

      <View style={styles.legend}>
        <LegendDot color={SEVERITY_COLORS.serious.ring} label="Serious" />
        <LegendDot color={SEVERITY_COLORS.moderate.ring} label="Moderate" />
        <LegendDot color={SEEN_RING} label="Seen" />
        <Text style={styles.source}>Source: FDA</Text>
      </View>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 28 },
  headerRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(18), color: Colors.text, letterSpacing: -0.3 },
  link: { fontFamily: Fonts.button, fontSize: rf(14), color: Colors.primary },
  // Bleed the row to the screen edges; Home pads its content by 24.
  rowScroll: { marginHorizontal: -24 },
  row: { paddingHorizontal: 24, gap: 10 },
  rowFade: { flexDirection: "row", gap: 10 },
  story: { width: 76, alignItems: "center", gap: 6 },
  ring: { width: 72, height: 72, borderRadius: 36, padding: 3 },
  ringGap: { flex: 1, borderRadius: 33, borderWidth: 3, borderColor: "#FAF8F3", overflow: "hidden" },
  art: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  photoSeen: { opacity: 0.55 },
  repBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  creditBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  creditText: { fontFamily: Fonts.body, fontSize: 11, color: "rgba(255,255,255,0.9)" },
  repTitle: { fontFamily: Fonts.button, fontSize: 12, color: "#FFFFFF" },
  repCredit: { fontFamily: Fonts.body, fontSize: 10, color: "rgba(255,255,255,0.75)", marginTop: 1 },
  poster: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 6, overflow: "hidden" },
  posterWatermark: { position: "absolute", right: -40, bottom: -36, opacity: 0.08, transform: [{ rotate: "-12deg" }] },
  posterBadge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(255,255,255,0.75)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  posterBrand: { fontFamily: Fonts.pageTitle, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, textAlign: "center" },
  posterProduct: { fontFamily: Fonts.button, fontSize: 15, lineHeight: 20, textAlign: "center", opacity: 0.85 },
  posterNote: { fontFamily: Fonts.body, fontSize: 11, opacity: 0.6, marginTop: 6 },
  tag: {
    position: "absolute",
    top: 58,
    alignSelf: "center",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#FAF8F3",
  },
  tagText: { fontFamily: Fonts.button, fontSize: 9, letterSpacing: 0.6, color: "#FFFFFF" },
  label: { fontFamily: Fonts.button, fontSize: 12, color: Colors.text, maxWidth: 76, textAlign: "center" },
  labelSeen: { color: Colors.textSecondary },
  // Sits right under the brand name: where the picture came from, in small print.
  brandBadge: { position: "absolute", left: 0, right: 0, bottom: 0, paddingVertical: 2, paddingHorizontal: 4, backgroundColor: "rgba(0,0,0,0.6)" },
  brandBadgeText: { fontFamily: Fonts.body, fontSize: 9, color: "#FFFFFF", textAlign: "center" },
  photoNote: { fontFamily: Fonts.body, fontSize: 10, color: ScanResultColors.textMuted, marginTop: -5, maxWidth: 76, textAlign: "center" },
  legend: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontFamily: Fonts.button, fontSize: 11, color: ScanResultColors.textSecondary },
  source: { marginLeft: "auto", fontFamily: Fonts.body, fontSize: 11, color: ScanResultColors.textMuted },
});
