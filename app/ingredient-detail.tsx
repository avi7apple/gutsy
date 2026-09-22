import { BorderRadius, Colors, Fonts, ScanResultColors, Shadows, Spacing } from "@/constants/theme";
import { buildIngredientDetailView } from "@/lib/ingredient-detail-content";
import { fetchConsumedGuidance } from "@/lib/ingredient-consumed-guidance";
import { getIngredientCta } from "@/lib/ingredient-detail-trust";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { getIngredientLevelStyles, getScoreRiskColor } from "@/lib/scan-result/risk-colors";
import type { ProductIngredient } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { openBrowserAsync, WebBrowserPresentationStyle } from "expo-web-browser";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const DISCLAIMER_TEXT =
  "Gutsy does not individually test products or ingredients. Scores and ingredient information are generated from publicly available databases, regulatory sources, and published research — then summarized for you.\n\nThis is general educational information, not medical advice. Always check the physical label and talk to a healthcare professional for personal dietary or allergy decisions.";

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

function riskMeterSegments(level: string): number {
  if (level === "hi") return 3;
  if (level === "med") return 2;
  if (level === "ben") return 2;
  if (level === "lo") return 1;
  return 1;
}

function riskMeterColor(level: string, filled: boolean): string {
  if (!filled) return ScanResultColors.divider;
  if (level === "hi") return ScanResultColors.riskRed;
  if (level === "med") return ScanResultColors.riskAmber;
  if (level === "lo") return ScanResultColors.riskGreen;
  if (level === "ben") return ScanResultColors.riskGreen;
  return ScanResultColors.chevron;
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function BulletBlock({ items, emptyLabel }: { items: string[]; emptyLabel: string }) {
  if (items.length === 0) {
    return <Text style={styles.sectionEmpty}>{emptyLabel}</Text>;
  }
  return (
    <View style={styles.bulletList}>
      {items.map((item) => (
        <View key={item} style={styles.bulletRow}>
          <Text style={styles.bulletDot}>•</Text>
          <Text style={styles.bulletText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

export default function IngredientDetailScreen() {
  const hasPremiumAccess = usePremiumAccessGuard();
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

  useEffect(() => {
    getOnboardingProfile().then(setProfile).catch(() => setProfile(null));
  }, []);

  const ingredient = useMemo(() => parseIngredientParam(params.data), [params.data]);
  const hasAlternatives = params.hasAlternatives === "1";

  const detail = useMemo(
    () =>
      ingredient
        ? buildIngredientDetailView(ingredient, { profile, hasAlternatives })
        : null,
    [ingredient, profile, hasAlternatives],
  );

  const levelStyles = getIngredientLevelStyles(ingredient?.level ?? "neutral");
  const filled = riskMeterSegments(ingredient?.level ?? "neutral");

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

    fetchConsumedGuidance(ingredient, {
      productName,
      brandName,
      profile,
      risks: detail.risks,
    })
      .then((text) => {
        if (!cancelled) setConsumedGuidance(text);
      })
      .finally(() => {
        if (!cancelled) setGuidanceLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ingredient, detail, productName, brandName, profile]);

  const handleBack = useCallback(() => {
    if (params.fromOnboarding === "1") {
      router.back();
      return;
    }
    if (params.fromScanSheet === "1") {
      if (params.scanId) {
        router.replace(`/scan-result?id=${params.scanId}`);
      } else {
        router.replace("/scan-result");
      }
      return;
    }
    router.back();
  }, [params.fromOnboarding, params.fromScanSheet, params.scanId, router]);

  const handleCtaPress = useCallback(() => {
    if (!cta) return;
    if (cta.action === "scan") {
      router.push("/(tabs)/scan");
      return;
    }
    handleBack();
  }, [cta, handleBack, router]);

  const openSource = async (url: string) => {
    await openBrowserAsync(url, {
      presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
    });
  };

  if (!hasPremiumAccess) return null;

  if (!ingredient || !detail) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.headerIconBtn}>
            <Ionicons name="chevron-back" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Ingredient Info</Text>
          <View style={styles.headerIconSpacer} />
        </View>
        <View style={styles.fallback}>
          <Text style={styles.fallbackText}>Ingredient details are unavailable.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.headerIconBtn}>
          <Ionicons name="chevron-back" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Ingredient Info
        </Text>
        <TouchableOpacity
          onPress={() => setShowDisclaimer(true)}
          style={styles.headerIconBtn}
          accessibilityLabel="About this information"
        >
          <Ionicons name="information-circle-outline" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxxl }]}
        showsVerticalScrollIndicator={false}
      >
        {productLabel ? (
          <Pressable style={styles.contextCard} onPress={handleBack}>
            <View style={styles.contextRow}>
              <Ionicons name="cube-outline" size={16} color={ScanResultColors.primary} />
              <View style={styles.contextTextWrap}>
                <Text style={styles.contextLabel}>Found in</Text>
                <Text style={styles.contextProduct} numberOfLines={2}>
                  {productLabel}
                </Text>
              </View>
              {gutsyScore != null && !Number.isNaN(gutsyScore) ? (
                <View style={styles.contextScoreWrap}>
                  <Text style={[styles.contextScore, { color: getScoreRiskColor(gutsyScore) }]}>
                    {gutsyScore}
                  </Text>
                  <Text style={styles.contextScoreLabel}>health</Text>
                </View>
              ) : null}
            </View>
          </Pressable>
        ) : null}

        <View style={styles.titleBlock}>
          <Text style={styles.ingredientName}>{detail.name}</Text>
          {detail.quantityContext?.trim() || detail.role ? (
            <Text style={styles.roleText}>
              {detail.quantityContext?.trim() || detail.role}
            </Text>
          ) : null}
          <View style={[styles.badge, { backgroundColor: levelStyles.badgeBg }]}>
            <View style={[styles.badgeDot, { backgroundColor: levelStyles.dot }]} />
            <Text style={[styles.badgeText, { color: levelStyles.badgeText }]}>
              {detail.badge || levelStyles.badgeLabel}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Risk level</Text>
          <View style={styles.meter}>
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={[
                  styles.meterSeg,
                  { backgroundColor: riskMeterColor(ingredient.level, i < filled) },
                ]}
              />
            ))}
          </View>
          {detail.riskLevelNote ? (
            <Text style={styles.sectionBody}>{detail.riskLevelNote}</Text>
          ) : null}
        </View>

        {detail.whatItIs ? (
          <SectionCard title="What it is">
            <Text style={styles.sectionBody}>{detail.whatItIs}</Text>
          </SectionCard>
        ) : null}

        {detail.healthImpact ? (
          <SectionCard title="Health impact">
            <Text style={styles.sectionBody}>{detail.healthImpact}</Text>
          </SectionCard>
        ) : null}

        <SectionCard title="Risks">
          <BulletBlock
            items={detail.risks}
            emptyLabel="No major risks identified at typical food levels."
          />
        </SectionCard>

        <SectionCard title="Benefits">
          <BulletBlock
            items={detail.benefits}
            emptyLabel="Functional and nutritional upsides are limited for this ingredient at typical portions."
          />
        </SectionCard>

        {detail.commonIn ? (
          <SectionCard title="Where you'll see it">
            <Text style={styles.sectionBody}>{detail.commonIn}</Text>
          </SectionCard>
        ) : null}

        {detail.forYou ? (
          <View style={styles.forYouCard}>
            <View style={styles.forYouHeader}>
              <Ionicons name="person-outline" size={18} color={ScanResultColors.primary} />
              <Text style={styles.forYouTitle}>For you</Text>
            </View>
            <Text style={styles.forYouBody}>{detail.forYou}</Text>
          </View>
        ) : null}

        {detail.practicalTip ? (
          <View style={styles.tipCard}>
            <Ionicons name="bulb-outline" size={20} color={ScanResultColors.riskAmber} />
            <View style={styles.tipTextWrap}>
              <Text style={styles.tipTitle}>Practical tip</Text>
              <Text style={styles.tipBody}>{detail.practicalTip}</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.ctaCard}>
          <Text style={styles.ctaTitle}>What to do next</Text>
          <Text style={styles.ctaLead}>If you already ate this ingredient</Text>
          {guidanceLoading ? (
            <View style={styles.guidanceLoading}>
              <ActivityIndicator size="small" color={ScanResultColors.primary} />
              <Text style={styles.guidanceLoadingText}>Personalizing guidance…</Text>
            </View>
          ) : (
            <Text style={styles.ctaBody}>{consumedGuidance}</Text>
          )}
          {cta && cta.action !== "back" ? (
            <Pressable style={styles.ctaButton} onPress={handleCtaPress}>
              <Ionicons name={cta.icon} size={18} color="#FFFFFF" />
              <Text style={styles.ctaButtonText}>{cta.label}</Text>
            </Pressable>
          ) : null}
        </View>

        {detail.safetyNote || detail.regulatoryStatus.length > 0 ? (
          <SectionCard title="Safety & regulation">
            {detail.safetyNote ? (
              <Text style={styles.sectionBody}>{detail.safetyNote}</Text>
            ) : null}
            {detail.regulatoryStatus.length > 0 ? (
              <View style={[styles.pillRow, detail.safetyNote ? styles.pillRowSpaced : undefined]}>
                {detail.regulatoryStatus.map((r) => (
                  <View key={`${r.body}-${r.status}`} style={styles.regPill}>
                    <Text style={styles.regText}>
                      {r.flag} {r.body}: {r.status}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </SectionCard>
        ) : null}

        {detail.sources.length > 0 ? (
          <View style={styles.sourcesRow}>
            {detail.sources.map((source) => (
              <Pressable key={source.url} onPress={() => openSource(source.url)}>
                <Text style={styles.sourceLink}>{source.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={showDisclaimer}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDisclaimer(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowDisclaimer(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconWrap}>
                <Ionicons name="information" size={22} color={ScanResultColors.primary} />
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
    gap: Spacing.md,
    paddingHorizontal: Spacing.xxl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  headerIconBtn: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: Colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerIconSpacer: {
    width: rs(36),
  },
  headerTitle: {
    flex: 1,
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    color: Colors.text,
    textAlign: "center",
  },
  content: {
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.lg,
  },
  fallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xxl,
  },
  fallbackText: {
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: Colors.textSecondary,
    textAlign: "center",
  },
  contextCard: {
    backgroundColor: ScanResultColors.neutralBg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  contextRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  contextTextWrap: {
    flex: 1,
    gap: 2,
  },
  contextLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(11),
    fontWeight: "600",
    color: ScanResultColors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  contextProduct: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: Colors.text,
    lineHeight: rf(19),
  },
  contextScoreWrap: {
    alignItems: "center",
    minWidth: rs(44),
  },
  contextScore: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(20),
    fontWeight: "700",
  },
  contextScoreLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(10),
    color: ScanResultColors.textMuted,
    textTransform: "uppercase",
  },
  titleBlock: {
    gap: Spacing.sm,
  },
  ingredientName: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(22),
    color: Colors.text,
    lineHeight: rf(28),
  },
  roleText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  badgeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  badgeText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    fontWeight: "600",
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.sm,
  },
  sectionTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(16),
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  sectionBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(22),
  },
  phraseText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(22),
  },
  bulletList: {
    gap: Spacing.sm,
  },
  bulletRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "flex-start",
  },
  bulletDot: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(21),
  },
  bulletText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(21),
  },
  sectionEmpty: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: ScanResultColors.textMuted,
    fontStyle: "italic",
    lineHeight: rf(22),
  },
  meter: {
    flexDirection: "row",
    gap: 4,
    marginBottom: Spacing.sm,
  },
  meterSeg: {
    flex: 1,
    height: 5,
    borderRadius: 3,
  },
  forYouCard: {
    backgroundColor: ScanResultColors.neutralBg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: ScanResultColors.primary + "33",
    gap: Spacing.sm,
  },
  forYouHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  forYouTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(15),
    color: ScanResultColors.primary,
  },
  forYouBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(21),
  },
  tipCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    backgroundColor: ScanResultColors.riskAmberBg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: "#F5DEB3",
  },
  tipTextWrap: { flex: 1 },
  tipTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: ScanResultColors.riskAmberText,
    marginBottom: 4,
  },
  tipBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.riskAmberText,
    lineHeight: rf(20),
    opacity: 0.9,
  },
  ctaCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.sm,
    gap: Spacing.sm,
  },
  ctaTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(16),
    color: Colors.text,
  },
  ctaLead: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    fontWeight: "600",
    color: ScanResultColors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  ctaBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(22),
  },
  guidanceLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  guidanceLoadingText: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textMuted,
  },
  ctaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    backgroundColor: ScanResultColors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.xs,
  },
  ctaButtonText: {
    fontFamily: Fonts.button,
    fontSize: rf(15),
    color: "#FFFFFF",
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  pillRowSpaced: {
    marginTop: Spacing.md,
  },
  regPill: {
    backgroundColor: ScanResultColors.neutralBg,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: 20,
    paddingVertical: 3,
    paddingHorizontal: 9,
  },
  regText: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
  },
  sourcesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  sourceLink: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.primary,
    textDecorationLine: "underline",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xxl,
  },
  modalCard: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    ...Shadows.sm,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  modalIconWrap: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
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
    marginBottom: Spacing.lg,
  },
  modalButton: {
    backgroundColor: ScanResultColors.primary,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    alignItems: "center",
  },
  modalButtonText: {
    fontFamily: Fonts.button,
    fontSize: rf(15),
    color: "#FFFFFF",
  },
});
