import { AboutInfoModal } from "@/components/detail/AboutInfoModal";
import {
  DetailColors,
  DetailHero,
  DetailSheet,
  FactTiles,
  FloatingCta,
  FoundInRow,
  LeadText,
  NoteCard,
  ReadMoreText,
  ReasonList,
  Section,
  SourcesFooter,
  categoryIcon,
  displayAlias,
  floatingCtaSpace,
  ingredientTone,
  useStatusBarScrim,
  type FactTile,
  type Reason,
} from "@/components/detail/DetailPage";
import { Fonts } from "@/constants/theme";
import { lookupAdditiveProfile } from "@/lib/additive-profiles";
import { rp } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { buildIngredientDetailView } from "@/lib/ingredient-detail-content";
import { lookupIngredient } from "@/lib/ingredient-library";
import { isOnboardingDetailPreview } from "@/lib/onboarding-preview";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import type { ProductIngredient, RegulatoryStatus } from "@/types/product-scan";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { openBrowserAsync, WebBrowserPresentationStyle } from "expo-web-browser";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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

function firstSentence(text: string | undefined): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.match(/^[^.!?]+[.!?]/)?.[0].trim() ?? t;
}

function sentenceCase(text: string): string {
  const t = text.replace(/_/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** A label spelling that isn't just the name again (or its plural). */
function pickAlias(name: string, aliases: string[] | undefined, eNumber: string | null | undefined): string | null {
  const key = name.toLowerCase().trim();
  const alias = (aliases ?? []).find((a) => {
    const k = a.toLowerCase().trim();
    return k !== key && k !== `${key}s` && `${k}s` !== key && !k.startsWith(`${key} `) && !key.includes(k);
  });
  if (alias) return displayAlias(alias);
  return eNumber ? eNumber.toUpperCase() : null;
}

/** "Generally recognized as safe (GRAS)" → "GRAS"; other statuses as written. */
function shortFdaStatus(statuses: RegulatoryStatus[]): string | null {
  const fda = statuses.find((r) => /fda/i.test(r.body));
  if (!fda) return null;
  if (/gras|generally recognized/i.test(fda.status)) return "GRAS";
  return sentenceCase(fda.status);
}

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
  const [showAbout, setShowAbout] = useState(false);

  useEffect(() => {
    getOnboardingProfile().then(setProfile).catch(() => setProfile(null));
  }, []);

  const ingredient = useMemo(() => parseIngredientParam(params.data), [params.data]);
  const hasAlternatives = params.hasAlternatives === "1";

  const detail = useMemo(
    () => (ingredient ? buildIngredientDetailView(ingredient, { profile, hasAlternatives }) : null),
    [ingredient, profile, hasAlternatives],
  );
  const library = useMemo(() => (ingredient ? lookupIngredient(ingredient.name) : null), [ingredient]);
  const additive = useMemo(() => (ingredient ? lookupAdditiveProfile(ingredient.name) : null), [ingredient]);

  const productName = paramString(params.productName);
  const brandName = paramString(params.brandName);
  const gutsyScoreRaw = paramString(params.gutsyScore);
  const gutsyScore = gutsyScoreRaw && !Number.isNaN(Number(gutsyScoreRaw)) ? Number(gutsyScoreRaw) : null;
  const productLabel = [brandName, productName].filter(Boolean).join(" · ");

  const handleBack = useCallback(() => {
    if (params.fromOnboarding === "1") { router.back(); return; }
    if (params.fromScanSheet === "1") {
      if (params.scanId) { router.replace(`/scan-result?id=${params.scanId}`); }
      else { router.replace("/scan-result"); }
      return;
    }
    router.back();
  }, [params.fromOnboarding, params.fromScanSheet, params.scanId, router]);

  const openSource = useCallback(async (url: string) => {
    await openBrowserAsync(url, { presentationStyle: WebBrowserPresentationStyle.AUTOMATIC });
  }, []);

  const { onScroll, scrim } = useStatusBarScrim(insets.top);

  if (!hasPremiumAccess) return null;

  if (!ingredient || !detail) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <View style={styles.fallbackNav}>
          <Pressable onPress={handleBack} style={styles.fallbackBack} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={rp(20)} color={DetailColors.ink} />
          </Pressable>
        </View>
        <View style={styles.fallback}>
          <Text style={styles.fallbackText}>Ingredient details are unavailable.</Text>
        </View>
      </View>
    );
  }

  const tone = ingredientTone(ingredient.level);
  const icon = categoryIcon(library?.rating.category ?? null, `${ingredient.role} ${ingredient.badge}`);

  const lead =
    library?.why?.trim() ||
    firstSentence(ingredient.healthImpact || ingredient.gutImpact) ||
    ingredient.riskContext;

  const typeValue = ingredient.role?.trim()
    ? sentenceCase(ingredient.role)
    : library?.rating.category
      ? sentenceCase(library.rating.category)
      : null;
  const alias = pickAlias(ingredient.name, library?.aliases, library?.eNumber);
  const fda = shortFdaStatus(detail.regulatoryStatus);
  const tiles: FactTile[] = [
    ...(typeValue ? [{ icon: "pricetag-outline" as const, label: "Type", value: typeValue }] : []),
    ...(alias ? [{ icon: "reorder-three-outline" as const, label: "On labels", value: alias }] : []),
    ...(fda ? [{ icon: "shield-outline" as const, label: "FDA", value: fda }] : []),
  ];

  const concerns = detail.risks.slice(0, 3);
  const positives = detail.benefits.slice(0, concerns.length > 0 ? 2 : 3);
  const reasons: Reason[] = [
    ...concerns.map((text) => ({ text, positive: false })),
    ...positives.map((text) => ({ text, positive: true })),
  ];

  const showCta = hasAlternatives && (ingredient.level === "hi" || ingredient.level === "med");
  const bottomSpace = showCta ? floatingCtaSpace(insets.bottom) : Math.max(insets.bottom, rp(16)) + rp(24);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <DetailHero
          topInset={insets.top}
          kind="Ingredient"
          name={detail.name}
          icon={icon}
          tone={tone}
          onBack={handleBack}
        />
        <DetailSheet bottomPadding={bottomSpace}>
          {lead ? <LeadText>{lead}</LeadText> : null}

          <FactTiles tiles={tiles} />

          {reasons.length > 0 || detail.forYou || additive?.sensitiveTip ? (
            <Section title="Why it matters">
              <ReasonList reasons={reasons} tone={tone} />
              {detail.forYou ? (
                <NoteCard icon="person" title="For your goals" body={detail.forYou} />
              ) : additive?.sensitiveTip ? (
                <NoteCard icon="bulb" title="If you're sensitive" body={additive.sensitiveTip} />
              ) : null}
            </Section>
          ) : null}

          {detail.whatItIs ? (
            <Section title="What it is">
              <ReadMoreText text={detail.whatItIs} />
            </Section>
          ) : null}

          {productLabel ? <FoundInRow product={productLabel} score={gutsyScore} onPress={handleBack} /> : null}

          <SourcesFooter sources={detail.sources} onOpenSource={openSource} onAbout={() => setShowAbout(true)} />
        </DetailSheet>
      </Animated.ScrollView>
      {scrim}

      {showCta ? <FloatingCta label="See better alternatives" bottomInset={insets.bottom} onPress={handleBack} /> : null}

      <AboutInfoModal visible={showAbout} onClose={() => setShowAbout(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DetailColors.page,
  },
  scroll: {
    flexGrow: 1,
  },
  fallbackNav: {
    paddingHorizontal: rp(20),
    paddingTop: rp(6),
  },
  fallbackBack: {
    width: rp(40),
    height: rp(40),
    borderRadius: rp(20),
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  fallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: rp(32),
  },
  fallbackText: {
    fontFamily: Fonts.body,
    fontSize: rp(15),
    color: DetailColors.muted,
    textAlign: "center",
  },
});
