import { ScanResultColors } from "@/constants/theme";
import { getProductInsightFromScan } from "@/lib/scan-result/map-legacy-scan";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { ProductAlternative, ProductInsight } from "@/types/product-scan";
import type { ScanResult } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AtAGlanceCard, type AdditiveRouteParams } from "./AtAGlanceCard";
import { BetterAlternativesCard } from "./BetterAlternativesCard";
import { HealthFlagsCard } from "./HealthFlagsCard";
import { IngredientAnalysisCard, type IngredientRouteParams } from "./IngredientAnalysisCard";
import { ProductInfoCard, type RecallRouteParams } from "./ProductInfoCard";
import { ChainMenuSourceCard } from "./ChainMenuSourceCard";
import { ScanResultCTAs } from "./ScanResultCTAs";
import { H_PAD, SECTION_GAP } from "./scan-result-styles";

interface ProductScanResultScreenProps {
  result: ScanResult;
  profile?: OnboardingProfile | null;
  /** Ad/marketing hook ingredient to surface first on the scan result. */
  hookIngredient?: string;
  savedAlternatives: AlternativeProduct[] | null;
  alternativesLoading?: boolean;
  scrollEnabled?: boolean;
  sheetFullScreen?: boolean;
  dragHandlers?: any;
  onDismiss: () => void;
  onExpand?: () => void;
  onScanAgain?: () => void;
  onContinue?: () => void;
  onSelectAlternative: (alt: ProductAlternative) => void;
  onRecallPress: (params: RecallRouteParams) => void;
  onAdditivePress: (params: AdditiveRouteParams) => void;
  onIngredientPress: (params: IngredientRouteParams) => void;
  fromOnboarding?: boolean;
  alternativesLocked?: boolean;
  onLockedAlternativePress?: () => void;
}

export function ProductScanResultScreen({
  result,
  profile,
  hookIngredient,
  savedAlternatives,
  alternativesLoading,
  scrollEnabled = true,
  sheetFullScreen = true,
  dragHandlers,
  onDismiss,
  onExpand,
  onScanAgain,
  onContinue,
  onSelectAlternative,
  onRecallPress,
  onAdditivePress,
  onIngredientPress,
  fromOnboarding = false,
  alternativesLocked = false,
  onLockedAlternativePress,
}: ProductScanResultScreenProps) {
  const insets = useSafeAreaInsets();

  const insight: ProductInsight = useMemo(
    () => getProductInsightFromScan(result, savedAlternatives, profile),
    [result, savedAlternatives, profile],
  );

  const alternatives = insight.alternatives;

  return (
    <View style={[styles.root, { paddingTop: insets.top || 8 }]}>
      <View style={styles.header}>
        {fromOnboarding ? (
          <View style={styles.headerSpacer} />
        ) : (
          <Pressable style={styles.iconBtn} onPress={onDismiss} hitSlop={8}>
            <Ionicons name="chevron-back" size={18} color={ScanResultColors.textPrimary} />
          </Pressable>
        )}
        <Text style={styles.headerTitle}>Scan Result</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 44 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={scrollEnabled}
      >
        <ProductInfoCard
          insight={insight}
          barcode={result.barcode ?? undefined}
          hookIngredient={hookIngredient}
          bloatScore={result.bloat_score}
          skinScore={result.skin_score}
          digestionScore={result.digestion_score}
          energyScore={result.energy_score}
          impactDetails={result.analysis.impactDetails}
          captureMethod={result.capture_method}
          scanConfidence={result.confidence}
          onRecallPress={onRecallPress}
        />
        <View style={styles.gap} />
        <AtAGlanceCard atAGlance={insight.atAGlance} onAdditivePress={onAdditivePress} />
        <View style={styles.gap} />
        {(insight.ingredients.length > 0 || (result.ingredients?.length ?? 0) > 0) ? (
          <>
            <IngredientAnalysisCard
              ingredients={insight.ingredients}
              totalAnalyzed={insight.ingredientsAnalyzedCount}
              rawLabelIngredients={result.ingredients}
              productContext={{
                productName: insight.productName,
                brandName: insight.brandName,
                gutsyScore: insight.gutsyScore,
                hasAlternatives: alternatives.length > 0,
              }}
              onIngredientPress={onIngredientPress}
            />
            <View style={styles.gap} />
          </>
        ) : null}
        {result.scan_type === "chain_menu" && result.source_url ? (
          <>
            <ChainMenuSourceCard
              chainName={result.manufacturer ?? "chain"}
              sourceUrl={result.source_url}
              allergens={result.chain_allergens}
            />
            <View style={styles.gap} />
          </>
        ) : null}
        <HealthFlagsCard flags={insight.healthFlags} />
        <View style={styles.alternativesTopGap} />
        <BetterAlternativesCard
          alternatives={alternatives}
          currentScore={insight.gutsyScore}
          loading={alternativesLoading}
          alternativesLocked={alternativesLocked}
          onSelectAlternative={onSelectAlternative}
          onLockedAlternativePress={onLockedAlternativePress}
        />
        <View style={styles.gap} />
        <ScanResultCTAs
          onContinue={fromOnboarding ? onContinue : undefined}
          onScanAgain={fromOnboarding ? undefined : onScanAgain}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ScanResultColors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: H_PAD,
    paddingBottom: 8,
    minHeight: 44,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ScanResultColors.card,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "600",
    color: ScanResultColors.textPrimary,
  },
  headerSpacer: { width: 40 },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: H_PAD,
    paddingTop: 8,
  },
  gap: { height: SECTION_GAP },
  /** TEMP: extra breathing room above Better Alternatives — revert when asked */
  alternativesTopGap: { height: SECTION_GAP + 40 },
});
