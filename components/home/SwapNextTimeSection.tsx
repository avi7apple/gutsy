import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { FadeIn, Shimmer } from "@/components/SkeletonCard";
import { rf } from "@/lib/hooks/use-responsive";
import { Colors, Fonts } from "@/constants/theme";
import type { SwapSuggestion } from "@/lib/hooks/use-swap-suggestions";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

const CARD_WIDTH = 300;

function ScorePill({ score }: { score: number }) {
  const badge = getScoreRiskBadgeStyles(score);
  return (
    <View style={[styles.pill, { backgroundColor: badge.bg }]}>
      <View style={[styles.pillDot, { backgroundColor: badge.accent }]} />
      <Text style={[styles.pillText, { color: badge.text }]}>{Math.round(score)}</Text>
    </View>
  );
}

interface Props {
  suggestions: SwapSuggestion[];
  loading: boolean;
  onOpenProduct: (barcode: string) => void;
  /** Staggers this section's reveal against the other Home sections. */
  revealDelay?: number;
}

/** Low scorers from the user's trips, each paired with its best alternative. */
export function SwapNextTimeSection({ suggestions, loading, onOpenProduct, revealDelay = 0 }: Props) {
  if (!loading && suggestions.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Swap these next time</Text>
      </View>
      <Text style={styles.subtitle}>From your recent trips</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowScroll} contentContainerStyle={styles.row}>
        {loading
          ? [0, 1].map((i) => (
              <View key={i} style={styles.card}>
                <View style={styles.halves}>
                  <Shimmer width={128} height={120} borderRadius={14} />
                  <Shimmer width={128} height={120} borderRadius={14} />
                </View>
                <Shimmer width={160} height={14} />
              </View>
            ))
          : (
            <FadeIn visible={true} delay={revealDelay} style={styles.rowFade}>
              {suggestions.map(({ candidate, alternative }) => {
                const alt = alternative.product;
                const altScore = alternative.scores.gut_score;
                const fromBadge = getScoreRiskBadgeStyles(candidate.score);
                return (
                  <Pressable
                    key={candidate.key}
                    style={styles.card}
                    onPress={() => onOpenProduct(alt.barcode)}
                    accessibilityRole="button"
                    accessibilityLabel={`Swap ${candidate.name} (${candidate.score}) for ${alt.name} (${Math.round(altScore)})`}
                  >
                    <View style={styles.halves}>
                      <View style={styles.half}>
                        <View style={[styles.photo, { backgroundColor: fromBadge.bg }]}>
                          <DiscoverProductThumbnail
                            barcode={candidate.barcode}
                            name={candidate.name}
                            brand={candidate.brand ?? undefined}
                            style={styles.photoImage}
                            recyclingKey={`swap-from-${candidate.barcode}`}
                          />
                        </View>
                        <ScorePill score={candidate.score} />
                        <Text style={styles.name} numberOfLines={2}>
                          {candidate.name}
                        </Text>
                      </View>
                      <View style={styles.half}>
                        <View style={[styles.photo, { backgroundColor: "#EAF3DE" }]}>
                          <DiscoverProductThumbnail
                            barcode={alt.barcode}
                            name={alt.name}
                            brand={alt.brand}
                            imageUrl={alt.imageUrl}
                            style={styles.photoImage}
                            recyclingKey={`swap-to-${alt.barcode}`}
                          />
                        </View>
                        <ScorePill score={altScore} />
                        <Text style={styles.name} numberOfLines={2}>
                          {alt.brand && !alt.name.toLowerCase().includes(alt.brand.toLowerCase())
                            ? `${alt.brand} ${alt.name}`
                            : alt.name}
                        </Text>
                      </View>
                      <View style={styles.arrow} pointerEvents="none">
                        <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                      </View>
                    </View>
                    {candidate.trips > 1 ? (
                      <Text style={styles.trips}>On {candidate.trips} of your trips</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </FadeIn>
          )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 28 },
  headerRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(18), color: Colors.text, letterSpacing: -0.3 },
  subtitle: { fontFamily: Fonts.body, fontSize: rf(13), color: Colors.textSecondary, marginTop: 2, marginBottom: 12 },
  rowScroll: { marginHorizontal: -24 },
  row: { paddingHorizontal: 24, gap: 12 },
  rowFade: { flexDirection: "row", gap: 12 },
  card: {
    width: CARD_WIDTH,
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E8EDEA",
    padding: 14,
    gap: 10,
  },
  halves: { flexDirection: "row", gap: 10 },
  half: { flex: 1, gap: 8 },
  photo: { height: 120, borderRadius: 14, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  photoImage: { width: "100%", height: "100%", backgroundColor: "transparent" },
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: Fonts.scoreNumber, fontSize: 12 },
  name: { fontFamily: Fonts.button, fontSize: 13, lineHeight: 17, color: Colors.text },
  arrow: {
    position: "absolute",
    left: "50%",
    top: 42,
    marginLeft: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primary,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  trips: { fontFamily: Fonts.button, fontSize: 12, color: Colors.textSecondary },
});
