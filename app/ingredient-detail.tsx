import { BorderRadius, Colors, Fonts, ScanResultColors, Shadows, Spacing } from "@/constants/theme";
import { buildIngredientDetailView } from "@/lib/ingredient-detail-content";
import { fetchConsumedGuidance } from "@/lib/ingredient-consumed-guidance";
import { getIngredientCta } from "@/lib/ingredient-detail-trust";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { isOnboardingDetailPreview } from "@/lib/onboarding-preview";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { getScoreRiskColor } from "@/lib/scan-result/risk-colors";
import type { ProductIngredient } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { openBrowserAsync, WebBrowserPresentationStyle } from "expo-web-browser";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Modal } from "@/components/FramedModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const DISCLAIMER_TEXT =
  "Gutsy does not individually test products or ingredients. Scores and ingredient information are generated from publicly available databases, regulatory sources, and published research — then summarized for you.\n\nThis is general educational information, not medical advice. Always check the physical label and talk to a healthcare professional for personal dietary or allergy decisions.";

// ─── helpers ────────────────────────────────────────────────────────────────

function parseIngredientParam(raw: string | string[] | undefined): ProductIngredient | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as ProductIngredient;
    return parsed?.name ? parsed : null;
  } catch {
    return null;
  }
}

function paramString(raw: string | string[] | undefined): string {
  return Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
}

type VerdictConfig = {
  label: string;
  activeIdx: number;
  filledCount: number;
  color: string;
  lightColor: string;
  badgeBg: string;
  badgeText: string;
};

function getVerdictConfig(level: string): VerdictConfig {
  switch (level) {
    case "hi":
      return {
        label: "Avoid it", activeIdx: 4, filledCount: 5,
        color: ScanResultColors.riskRed, lightColor: ScanResultColors.riskRed + "70",
        badgeBg: ScanResultColors.riskRedBg, badgeText: ScanResultColors.riskRedText,
      };
    case "med":
      return {
        label: "Limit it", activeIdx: 2, filledCount: 3,
        color: ScanResultColors.riskAmber, lightColor: ScanResultColors.riskAmber + "70",
        badgeBg: ScanResultColors.riskAmberBg, badgeText: ScanResultColors.riskAmberText,
      };
    case "lo":
      return {
        label: "Generally safe", activeIdx: 1, filledCount: 2,
        color: ScanResultColors.riskGreen, lightColor: ScanResultColors.riskGreen + "70",
        badgeBg: ScanResultColors.riskGreenBg, badgeText: ScanResultColors.riskGreenText,
      };
    case "ben":
      return {
        label: "Beneficial", activeIdx: 0, filledCount: 1,
        color: ScanResultColors.riskGreen, lightColor: ScanResultColors.riskGreen + "70",
        badgeBg: ScanResultColors.riskGreenBg, badgeText: ScanResultColors.riskGreenText,
      };
    default:
      return {
        label: "Moderate", activeIdx: 2, filledCount: 2,
        color: ScanResultColors.chevron, lightColor: ScanResultColors.chevron + "70",
        badgeBg: ScanResultColors.neutralBg, badgeText: ScanResultColors.textSecondary,
      };
  }
}

/** Derive up to 3 impact tiles from concerns + positives. */
function buildImpactTiles(ingredient: ProductIngredient): Array<{ text: string; isWarning: boolean }> {
  const tiles: Array<{ text: string; isWarning: boolean }> = [];
  for (const c of ingredient.concerns.slice(0, 2)) {
    const short = c.replace(/^[\s•\-–]+/, "").split(/[.!]/)[0].trim();
    tiles.push({ text: short.length > 32 ? short.slice(0, 30) + "…" : short, isWarning: true });
  }
  for (const p of ingredient.positives.slice(0, Math.max(0, 3 - tiles.length))) {
    const short = p.replace(/^[\s•\-–]+/, "").split(/[.!]/)[0].trim();
    tiles.push({ text: short.length > 32 ? short.slice(0, 30) + "…" : short, isWarning: false });
  }
  return tiles.slice(0, 3);
}

// ─── sub-components ─────────────────────────────────────────────────────────

function Divider() {
  return <View style={cStyles.divider} />;
}

function SectionCard({ children }: { children: React.ReactNode }) {
  return <View style={cStyles.card}>{children}</View>;
}

function CardTitle({ children }: { children: React.ReactNode }) {
  return <Text style={cStyles.cardTitle}>{children}</Text>;
}

function EvidenceBar({ filled }: { filled: 1 | 2 | 3 }) {
  return (
    <View style={cStyles.evidenceBarRow}>
      {[1, 2, 3].map((i) => (
        <View
          key={i}
          style={[cStyles.evidenceSeg, i <= filled ? cStyles.evidenceSegFilled : cStyles.evidenceSegEmpty]}
        />
      ))}
    </View>
  );
}

const EVIDENCE_LABEL: Record<1 | 2 | 3, string> = { 1: "Early", 2: "Moderate", 3: "Strong" };

const cStyles = StyleSheet.create({
  divider: { height: rp(1), backgroundColor: "#EDF1EE" },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: rs(20),
    padding: rs(18),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    gap: rs(14),
    ...Shadows.sm,
  },
  cardTitle: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(17),
    color: ScanResultColors.textPrimary,
  },
  evidenceBarRow: { flexDirection: "row", gap: rp(3) },
  evidenceSeg: { width: rs(14), height: rs(6), borderRadius: rs(3) },
  evidenceSegFilled: { backgroundColor: ScanResultColors.primary },
  evidenceSegEmpty: { backgroundColor: "#DCE3DD" },
});

// ─── main screen ────────────────────────────────────────────────────────────

export default function IngredientDetailScreen() {
  // Onboarding's reveal scan and first own scan may open this page before sign-up.
  const { fromOnboarding: previewParam } = useLocalSearchParams<{ fromOnboarding?: string }>();
  const hasPremiumAccess = usePremiumAccessGuard({ preview: isOnboardingDetailPreview(previewParam) });
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    data?: string;
    productName?: string;
    brandName?: string;
    gutsyScore?: string;
    hasAlternatives?: string;
    fromScanSheet?: string;
    scanId?: string;
    fromOnboarding?: string;
  }>();

  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [consumedGuidance, setConsumedGuidance] = useState<string | null>(null);
  const [guidanceLoading, setGuidanceLoading] = useState(false);
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [gutExpanded, setGutExpanded] = useState(false);

  useEffect(() => {
    getOnboardingProfile().then(setProfile).catch(() => setProfile(null));
  }, []);

  const ingredient = useMemo(() => parseIngredientParam(params.data), [params.data]);
  const hasAlternatives = params.hasAlternatives === "1";

  const detail = useMemo(
    () => (ingredient ? buildIngredientDetailView(ingredient, { profile, hasAlternatives }) : null),
    [ingredient, profile, hasAlternatives],
  );

  const productName = paramString(params.productName);
  const brandName = paramString(params.brandName);
  const gutsyScoreRaw = paramString(params.gutsyScore);
  const gutsyScore = gutsyScoreRaw ? Number(gutsyScoreRaw) : null;
  const productLabel = [brandName, productName].filter(Boolean).join(" · ");

  const cta = useMemo(
    () => (ingredient ? getIngredientCta(ingredient, hasAlternatives) : null),
    [ingredient, hasAlternatives],
  );

  useEffect(() => {
    if (!ingredient || !detail) return;
    let cancelled = false;
    setGuidanceLoading(true);
    setConsumedGuidance(null);
    fetchConsumedGuidance(ingredient, { productName, brandName, profile, risks: detail.risks })
      .then((text) => { if (!cancelled) setConsumedGuidance(text); })
      .finally(() => { if (!cancelled) setGuidanceLoading(false); });
    return () => { cancelled = true; };
  }, [ingredient, detail, productName, brandName, profile]);

  const handleBack = useCallback(() => {
    if (params.fromOnboarding === "1") { router.back(); return; }
    if (params.fromScanSheet === "1") {
      if (params.scanId) { router.replace(`/scan-result?id=${params.scanId}`); }
      else { router.replace("/scan-result"); }
      return;
    }
    router.back();
  }, [params.fromOnboarding, params.fromScanSheet, params.scanId, router]);

  const handleCtaPress = useCallback(() => {
    if (!cta) return;
    // In onboarding the scan tab isn't reachable yet: just go back to the scan.
    if (cta.action === "scan" && params.fromOnboarding !== "1") { router.push("/(tabs)/scan"); return; }
    handleBack();
  }, [cta, handleBack, params.fromOnboarding, router]);

  const openSource = async (url: string) => {
    await openBrowserAsync(url, { presentationStyle: WebBrowserPresentationStyle.AUTOMATIC });
  };

  if (!hasPremiumAccess) return null;

  if (!ingredient || !detail) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.iconBtn}>
            <Ionicons name="chevron-back" size={rs(22)} color={ScanResultColors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.headerRight} />
        </View>
        <View style={styles.fallback}>
          <Text style={styles.fallbackText}>Ingredient details are unavailable.</Text>
        </View>
      </View>
    );
  }

  const verdict = getVerdictConfig(ingredient.level);
  const tiles = buildImpactTiles(ingredient);
  const gutBody = ingredient.healthImpact || ingredient.gutImpact || "";
  const gutShort = gutBody.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");

  // Evidence items: first 2 concerns as "Moderate"/"Early", then a safety item if approved
  const evidenceItems: Array<{ label: string; strength: 1 | 2 | 3 }> = [];
  if (ingredient.concerns.length > 0) {
    evidenceItems.push({ label: ingredient.concerns[0].split(/[.!]/)[0].trim(), strength: 2 });
  }
  if (ingredient.concerns.length > 1) {
    evidenceItems.push({ label: ingredient.concerns[1].split(/[.!]/)[0].trim(), strength: 1 });
  }
  const hasApproval = detail.regulatoryStatus.some(
    (r) => r.status.toLowerCase().includes("approved") || r.status.toLowerCase().includes("gras"),
  );
  if (hasApproval) {
    evidenceItems.push({ label: "Safe at approved daily amounts", strength: 3 });
  }

  // Sticky bar bottom padding
  const stickyBarHeight = rs(52) + rs(14) + rs(14) + Math.max(insets.bottom, rs(20));

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.iconBtn} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={rs(22)} color={ScanResultColors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={() => setShowDisclaimer(true)}
            style={styles.iconBtn}
            accessibilityLabel="About this information"
          >
            <Ionicons name="information-circle-outline" size={rs(22)} color={ScanResultColors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: stickyBarHeight + rs(12) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Found in ── */}
        {productLabel ? (
          <Pressable style={styles.foundInCard} onPress={handleBack}>
            <View style={styles.foundInIcon}>
              <Ionicons name="cube-outline" size={rs(20)} color={ScanResultColors.primary} />
            </View>
            <View style={styles.foundInText}>
              <Text style={styles.foundInLabel}>Found in</Text>
              <Text style={styles.foundInProduct} numberOfLines={1}>{productLabel}</Text>
            </View>
            {gutsyScore != null && !Number.isNaN(gutsyScore) ? (
              <View style={[styles.scoreBadge, { backgroundColor: getScoreRiskColor(gutsyScore) + "22" }]}>
                <View style={[styles.scoreDot, { backgroundColor: getScoreRiskColor(gutsyScore) }]} />
                <Text style={[styles.scoreNum, { color: getScoreRiskColor(gutsyScore) }]}>{gutsyScore}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}

        {/* ── Hero ── */}
        <View style={styles.hero}>
          <View style={styles.heroPills}>
            {ingredient.role ? (
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>{ingredient.role}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.ingredientName}>{detail.name}</Text>
          {detail.whatItIs ? (
            <Text style={styles.ingredientSummary}>{detail.whatItIs}</Text>
          ) : ingredient.riskContext ? (
            <Text style={styles.ingredientSummary}>{ingredient.riskContext}</Text>
          ) : null}
        </View>

        {/* ── Gut verdict ── */}
        <SectionCard>
          <View style={styles.verdictHeader}>
            <Text style={styles.verdictLabel}>Gut verdict</Text>
            <View style={[styles.verdictBadge, { backgroundColor: verdict.badgeBg }]}>
              <View style={[styles.verdictDot, { backgroundColor: verdict.color }]} />
              <Text style={[styles.verdictBadgeText, { color: verdict.badgeText }]}>{verdict.label}</Text>
            </View>
          </View>
          {/* 5-segment scale */}
          <View style={styles.scaleWrap}>
            <View style={styles.scaleTrack}>
              {[0, 1, 2, 3, 4].map((i) => {
                const isActive = i === verdict.activeIdx;
                const isFilled = i < verdict.filledCount;
                let bg = "#EDEFEC";
                if (isFilled) bg = i === verdict.activeIdx ? verdict.color : verdict.lightColor;
                return (
                  <View
                    key={i}
                    style={[
                      styles.scaleSeg,
                      { backgroundColor: bg },
                      isActive && { shadowColor: verdict.color, shadowOpacity: 0.5, shadowRadius: rp(4), shadowOffset: { width: 0, height: 0 } },
                    ]}
                  />
                );
              })}
            </View>
            <View style={styles.scaleLabels}>
              <Text style={styles.scaleLabel}>Gut-friendly</Text>
              <Text style={styles.scaleLabel}>Avoid</Text>
            </View>
          </View>
          {/* Impact tiles */}
          {tiles.length > 0 ? (
            <View style={[styles.tilesRow, tiles.length === 1 && styles.tilesRowSingle]}>
              {tiles.map((tile, idx) => (
                <View key={idx} style={[styles.tile, tiles.length === 1 && styles.tileFull]}>
                  <Ionicons
                    name={tile.isWarning ? "warning-outline" : "checkmark-circle-outline"}
                    size={rs(18)}
                    color={tile.isWarning ? ScanResultColors.riskAmber : ScanResultColors.riskGreen}
                  />
                  <Text style={styles.tileText} numberOfLines={3}>{tile.text}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </SectionCard>

        {/* ── What it means for you ── */}
        {detail.forYou ? (
          <SectionCard>
            <View style={styles.forYouHeader}>
              <View style={styles.forYouIcon}>
                <Ionicons name="person-outline" size={rs(18)} color={ScanResultColors.riskAmber} />
              </View>
              <CardTitle>What it means for you</CardTitle>
            </View>
            <Text style={styles.bodyText}>{detail.forYou}</Text>
            {profile?.goal ? (
              <View style={styles.pillsRow}>
                <View style={styles.neutralPill}>
                  <Text style={styles.neutralPillText}>{profile.goal}</Text>
                </View>
              </View>
            ) : null}
          </SectionCard>
        ) : null}

        {/* ── How it affects your gut ── */}
        {gutBody ? (
          <SectionCard>
            <CardTitle>How it affects your gut</CardTitle>
            <Text style={styles.bodyText}>{gutExpanded ? gutBody : gutShort}</Text>
            {gutBody.length > gutShort.length ? (
              <Pressable onPress={() => setGutExpanded((v) => !v)} hitSlop={8}>
                <Text style={styles.readMore}>{gutExpanded ? "Show less" : "Read more"}</Text>
              </Pressable>
            ) : null}
          </SectionCard>
        ) : null}

        {/* ── What the research says ── */}
        {evidenceItems.length > 0 ? (
          <SectionCard>
            <View style={styles.researchHeader}>
              <CardTitle>What the research says</CardTitle>
              <Text style={styles.evidenceHint}>Evidence strength</Text>
            </View>
            {evidenceItems.map((item, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 ? <Divider /> : null}
                <View style={styles.evidenceRow}>
                  <Text style={styles.evidenceText} numberOfLines={3}>{item.label}</Text>
                  <View style={styles.evidenceRight}>
                    <EvidenceBar filled={item.strength} />
                    <Text style={styles.evidenceStrengthLabel}>{EVIDENCE_LABEL[item.strength]}</Text>
                  </View>
                </View>
              </React.Fragment>
            ))}
          </SectionCard>
        ) : null}

        {/* ── Spot it on labels ── */}
        {(detail.commonIn || detail.practicalTip) ? (
          <SectionCard>
            <View style={styles.spotHeader}>
              <CardTitle>Spot it on labels</CardTitle>
              <Text style={styles.bodyTextMuted}>It can appear under these names.</Text>
            </View>
            {detail.commonIn ? (
              <View style={styles.pillsRow}>
                <View style={styles.aliasPill}><Text style={styles.aliasPillText}>{detail.name}</Text></View>
              </View>
            ) : null}
            {detail.practicalTip ? (
              <View style={styles.tipRow}>
                <Ionicons name="bulb-outline" size={rs(17)} color={ScanResultColors.primary} style={{ flexShrink: 0, marginTop: rs(1) }} />
                <Text style={styles.tipText}>{detail.practicalTip}</Text>
              </View>
            ) : null}
            {detail.commonIn ? (
              <Text style={styles.bodyText}>{detail.commonIn}</Text>
            ) : null}
          </SectionCard>
        ) : null}

        {/* ── Already had some? ── */}
        <SectionCard>
          <CardTitle>Already had some?</CardTitle>
          {guidanceLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={ScanResultColors.primary} />
              <Text style={styles.bodyTextMuted}>Personalizing guidance…</Text>
            </View>
          ) : (
            <Text style={styles.bodyText}>{consumedGuidance}</Text>
          )}
        </SectionCard>

        {/* ── Regulation + sources ── */}
        {(detail.regulatoryStatus.length > 0 || detail.sources.length > 0) ? (
          <View style={styles.footerBlock}>
            {detail.regulatoryStatus.length > 0 ? (
              <>
                <Text style={styles.footerLabel}>Regulation</Text>
                <View style={styles.pillsRow}>
                  {detail.regulatoryStatus.map((r) => (
                    <View key={`${r.body}-${r.status}`} style={styles.regPill}>
                      <Text style={styles.regPillText}>{r.flag} {r.body} · {r.status}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
            {detail.sources.length > 0 ? (
              <Text style={styles.sourcesLine}>
                Sources:{" "}
                {detail.sources.map((s, i) => (
                  <React.Fragment key={s.url}>
                    {i > 0 ? <Text style={styles.sourcesSep}> · </Text> : null}
                    <Text style={styles.sourceLink} onPress={() => openSource(s.url)}>{s.label}</Text>
                  </React.Fragment>
                ))}
              </Text>
            ) : null}
            <Text style={styles.disclaimer}>This is general information, not medical advice.</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* ── Sticky bottom bar ── */}
      <View style={[styles.stickyBar, { paddingBottom: Math.max(insets.bottom, rs(20)) }]}>
        <Pressable
          style={[styles.ctaBtn, styles.ctaBtnSecondary]}
          onPress={handleBack}
          accessibilityRole="button"
        >
          <Text style={styles.ctaBtnSecondaryText}>Go back</Text>
        </Pressable>
        {cta ? (
          <Pressable
            style={[styles.ctaBtn, styles.ctaBtnPrimary]}
            onPress={handleCtaPress}
            accessibilityRole="button"
          >
            <Ionicons name={cta.icon} size={rs(17)} color="#FFFFFF" />
            <Text style={styles.ctaBtnPrimaryText}>{cta.label}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* ── Disclaimer modal ── */}
      <Modal visible={showDisclaimer} transparent animationType="fade" onRequestClose={() => setShowDisclaimer(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowDisclaimer(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconWrap}>
                <Ionicons name="information" size={rs(22)} color={ScanResultColors.primary} />
              </View>
              <Text style={styles.modalTitle}>About this information</Text>
            </View>
            <Text style={styles.modalBody}>{DISCLAIMER_TEXT}</Text>
            <Pressable style={styles.modalButton} onPress={() => setShowDisclaimer(false)}>
              <Text style={styles.modalButtonText}>Got it</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: rs(20),
    paddingTop: rs(8),
    paddingBottom: rs(4),
    minHeight: rs(52),
  },
  headerRight: {
    flexDirection: "row",
    gap: rs(8),
  },
  iconBtn: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: "#E3E8E4",
    alignItems: "center",
    justifyContent: "center",
  },
  fallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: rs(32),
  },
  fallbackText: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: Colors.textSecondary,
    textAlign: "center",
  },
  content: {
    paddingHorizontal: rs(20),
    paddingTop: rs(4),
    gap: rs(14),
    width: "100%",
    maxWidth: rp(640),
    alignSelf: "center",
  },

  // Found in
  foundInCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    backgroundColor: Colors.surface,
    borderRadius: rs(16),
    padding: rs(10),
    paddingRight: rs(12),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  foundInIcon: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(10),
    backgroundColor: ScanResultColors.neutralBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  foundInText: {
    flex: 1,
    gap: rs(2),
  },
  foundInLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(11),
    fontWeight: "700",
    letterSpacing: rp(0.5),
    textTransform: "uppercase",
    color: ScanResultColors.textMuted,
  },
  foundInProduct: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: ScanResultColors.textPrimary,
  },
  scoreBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(5),
    borderRadius: rs(999),
    paddingVertical: rs(4),
    paddingHorizontal: rs(10),
  },
  scoreDot: {
    width: rs(7),
    height: rs(7),
    borderRadius: rs(4),
  },
  scoreNum: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(14),
  },

  // Hero
  hero: {
    gap: rs(10),
    paddingHorizontal: rs(2),
    paddingTop: rs(6),
  },
  heroPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: rs(6),
  },
  rolePill: {
    backgroundColor: ScanResultColors.riskGreenBg,
    borderRadius: rs(999),
    paddingVertical: rs(4),
    paddingHorizontal: rs(10),
  },
  rolePillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    fontWeight: "700",
    color: ScanResultColors.primary,
  },
  ingredientName: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(34),
    lineHeight: rf(40),
    letterSpacing: rp(-0.5),
    color: ScanResultColors.textPrimary,
  },
  ingredientSummary: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(16),
    lineHeight: rf(24),
    fontWeight: "600",
    color: "#2E3A30",
  },

  // Verdict card internals
  verdictHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  verdictLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: rp(0.5),
    color: ScanResultColors.textMuted,
  },
  verdictBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
    borderRadius: rs(999),
    paddingVertical: rs(5),
    paddingHorizontal: rs(12),
  },
  verdictDot: {
    width: rs(8),
    height: rs(8),
    borderRadius: rs(4),
  },
  verdictBadgeText: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(13),
  },
  scaleWrap: {
    gap: rs(6),
  },
  scaleTrack: {
    flexDirection: "row",
    gap: rs(4),
  },
  scaleSeg: {
    flex: 1,
    height: rs(8),
    borderRadius: rs(4),
  },
  scaleLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  scaleLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(11),
    fontWeight: "600",
    color: ScanResultColors.textMuted,
  },
  tilesRow: {
    flexDirection: "row",
    gap: rs(8),
  },
  tilesRowSingle: {},
  tile: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: rs(14),
    padding: rs(12),
    gap: rs(6),
  },
  tileFull: {
    flex: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rs(8),
  },
  tileText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    lineHeight: rf(18),
    color: ScanResultColors.textSecondary,
    flexShrink: 1,
  },

  // For you card
  forYouHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
  },
  forYouIcon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: ScanResultColors.riskAmberBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  pillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: rs(6),
  },
  neutralPill: {
    backgroundColor: ScanResultColors.neutralBg,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: rs(999),
    paddingVertical: rs(4),
    paddingHorizontal: rs(10),
  },
  neutralPillText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    fontWeight: "700",
    color: "#3D4A3F",
  },

  // Research
  researchHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  evidenceHint: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    fontWeight: "600",
    color: ScanResultColors.textMuted,
  },
  evidenceRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rs(12),
  },
  evidenceText: {
    flex: 1,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    lineHeight: rf(20),
    color: ScanResultColors.textPrimary,
  },
  evidenceRight: {
    alignItems: "flex-end",
    gap: rs(4),
    minWidth: rs(84),
  },
  evidenceStrengthLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(11),
    fontWeight: "700",
    color: ScanResultColors.textMuted,
  },

  // Spot on labels
  spotHeader: {
    gap: rs(4),
  },
  aliasPill: {
    backgroundColor: ScanResultColors.neutralBg,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: rs(10),
    paddingVertical: rs(7),
    paddingHorizontal: rs(11),
  },
  aliasPillText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    fontWeight: "700",
    color: ScanResultColors.textPrimary,
  },
  tipRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rs(10),
    backgroundColor: Colors.background,
    borderRadius: rs(14),
    padding: rs(12),
  },
  tipText: {
    flex: 1,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    lineHeight: rf(19),
    fontWeight: "600",
    color: "#3D4A3F",
  },

  // Body text
  bodyText: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    lineHeight: rf(23),
    fontWeight: "500",
    color: "#3D4A3F",
  },
  bodyTextMuted: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    fontWeight: "500",
    color: ScanResultColors.textMuted,
  },
  readMore: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(14),
    color: ScanResultColors.primary,
    paddingVertical: rs(4),
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    paddingVertical: rs(4),
  },

  // Footer
  footerBlock: {
    gap: rs(10),
    paddingHorizontal: rs(2),
    paddingBottom: rs(4),
  },
  footerLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: rp(0.5),
    color: ScanResultColors.textMuted,
  },
  regPill: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: rs(999),
    paddingVertical: rs(6),
    paddingHorizontal: rs(12),
  },
  regPillText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(13),
    fontWeight: "700",
    color: ScanResultColors.textSecondary,
  },
  sourcesLine: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(20),
    color: ScanResultColors.textMuted,
  },
  sourcesSep: {
    color: ScanResultColors.textMuted,
  },
  sourceLink: {
    color: ScanResultColors.primary,
    textDecorationLine: "underline",
  },
  disclaimer: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    lineHeight: rf(18),
    color: ScanResultColors.textMuted,
  },

  // Sticky bar
  stickyBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: rs(10),
    paddingTop: rs(14),
    paddingHorizontal: rs(20),
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: ScanResultColors.border,
  },
  ctaBtn: {
    flex: 1,
    height: rs(52),
    borderRadius: rs(14),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(6),
  },
  ctaBtnSecondary: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: ScanResultColors.primary,
    flex: 1,
  },
  ctaBtnSecondaryText: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(15),
    color: ScanResultColors.primary,
  },
  ctaBtnPrimary: {
    backgroundColor: ScanResultColors.primary,
    flex: 2,
  },
  ctaBtnPrimaryText: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(15),
    color: "#FFFFFF",
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: rs(32),
  },
  modalCard: {
    width: "100%",
    maxWidth: rp(400),
    backgroundColor: Colors.surface,
    borderRadius: rs(20),
    padding: rs(20),
    ...Shadows.sm,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    marginBottom: rs(14),
  },
  modalIconWrap: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    backgroundColor: ScanResultColors.neutralBg,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    flex: 1,
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(17),
    color: Colors.text,
  },
  modalBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(22),
    marginBottom: rs(18),
  },
  modalButton: {
    backgroundColor: ScanResultColors.primary,
    borderRadius: rs(12),
    paddingVertical: rs(14),
    alignItems: "center",
  },
  modalButtonText: {
    fontFamily: Fonts.button,
    fontSize: rf(15),
    color: "#FFFFFF",
  },
});
