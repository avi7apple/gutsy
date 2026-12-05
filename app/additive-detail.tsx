import { AboutInfoModal } from "@/components/detail/AboutInfoModal";
import {
  DetailColors,
  DetailHero,
  DetailSheet,
  FactTiles,
  FoundInRow,
  LeadText,
  NoteCard,
  ReadMoreText,
  Section,
  SourcesFooter,
  additiveTone,
  categoryIcon,
  useStatusBarScrim,
  type FactTile,
} from "@/components/detail/DetailPage";
import { getAdditiveProfile } from "@/lib/additive-profiles";
import { rp } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { isOnboardingDetailPreview } from "@/lib/onboarding-preview";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { openBrowserAsync, WebBrowserPresentationStyle } from "expo-web-browser";
import React, { useCallback, useMemo, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

function paramString(raw: string | string[] | undefined): string {
  return Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
}

function firstSentence(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.match(/^[^.!?]+[.!?]/)?.[0].trim() ?? t;
}

/** "Processed snacks, soups, frozen dinners, …" → "Processed snacks, soups". */
function shortCommonIn(commonIn: string): string | null {
  const parts = commonIn
    .replace(/\.$/, "")
    .split(/,\s*|\s+and\s+/)
    .map((p) => p.replace(/^and\s+/i, "").trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  return parts.slice(0, 2).join(", ");
}

/** Only what the profile's safety text says outright. */
function shortFdaStatus(safetyStatus: string): string | null {
  if (/\bGRAS\b|generally recognized as safe/i.test(safetyStatus)) return "GRAS";
  if (/FDA (?:permits|caps|allows|approves)|FDA[- ]approved/i.test(safetyStatus)) return "Permitted";
  return null;
}

export default function AdditiveDetailScreen() {
  // Onboarding's reveal scan and first own scan may open this page before sign-up.
  const { fromOnboarding: previewParam } = useLocalSearchParams<{ fromOnboarding?: string }>();
  const hasPremiumAccess = usePremiumAccessGuard({ preview: isOnboardingDetailPreview(previewParam) });
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    name?: string;
    category?: string;
    matchedFrom?: string;
    productName?: string;
    brandName?: string;
    gutsyScore?: string;
    productImage?: string;
    fromScanSheet?: string;
    scanId?: string;
    fromOnboarding?: string;
  }>();
  const [showAbout, setShowAbout] = useState(false);

  const name = paramString(params.name) || "Unknown additive";
  const category = paramString(params.category);
  const profile = useMemo(() => getAdditiveProfile(name, category), [name, category]);

  const productLabel = [paramString(params.brandName), paramString(params.productName)].filter(Boolean).join(" · ");
  const scoreRaw = paramString(params.gutsyScore);
  const gutsyScore = scoreRaw && !Number.isNaN(Number(scoreRaw)) ? Number(scoreRaw) : null;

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

  const tone = additiveTone(profile.riskLevel);
  const icon = categoryIcon(undefined, `${category} ${profile.name}`);
  const gutNote = profile.gutHealthNote?.trim();
  const lead = gutNote || firstSentence(profile.healthEffects);
  // When the lead is the first sentence of the effects text, don't show it twice.
  const whyText = gutNote ? profile.healthEffects : profile.healthEffects.trim().slice(lead.length).trim();

  const commonIn = shortCommonIn(profile.commonIn);
  const fda = shortFdaStatus(profile.safetyStatus);
  const tiles: FactTile[] = [
    { icon: "pricetag-outline", label: "Type", value: category || "Additive" },
    ...(commonIn ? [{ icon: "basket-outline" as const, label: "Common in", value: commonIn }] : []),
    ...(fda ? [{ icon: "shield-outline" as const, label: "FDA", value: fda }] : []),
  ];

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <DetailHero topInset={insets.top} kind="Additive" name={profile.name} icon={icon} tone={tone} onBack={handleBack} />
        <DetailSheet bottomPadding={Math.max(insets.bottom, rp(16)) + rp(24)}>
          {lead ? <LeadText>{lead}</LeadText> : null}

          <FactTiles tiles={tiles} />

          {whyText || profile.sensitiveTip ? (
            <Section title="Why it matters">
              {whyText ? <ReadMoreText text={whyText} inCard /> : null}
              {profile.sensitiveTip ? (
                <NoteCard icon="bulb" title="If you're sensitive" body={profile.sensitiveTip} />
              ) : null}
            </Section>
          ) : null}

          <Section title="What it is">
            <ReadMoreText text={profile.whatItIs} />
          </Section>

          <Section title="Safety & regulation">
            <ReadMoreText text={profile.safetyStatus} />
          </Section>

          {productLabel ? <FoundInRow product={productLabel} score={gutsyScore} imageUrl={paramString(params.productImage)} onPress={handleBack} /> : null}

          <SourcesFooter sources={profile.sources} onOpenSource={openSource} onAbout={() => setShowAbout(true)} />
        </DetailSheet>
      </Animated.ScrollView>
      {scrim}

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
});
