import { ProductScanResultScreen } from "@/components/scan-result/ProductScanResultScreen";
import type { AdditiveRouteParams } from "@/components/scan-result/AtAGlanceCard";
import type { AlternativeSwapControls } from "@/components/scan-result/BetterAlternativesCard";
import type { IngredientRouteParams } from "@/components/scan-result/IngredientAnalysisCard";
import type { RecallRouteParams } from "@/components/scan-result/ProductInfoCard";
import { ScanResultColors } from "@/constants/theme";
import { buildDiscoverScanParams } from "@/lib/curated-product-resolve";
import { shouldLockAlternatives } from "@/lib/alternatives-access";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { ProductAlternative } from "@/types/product-scan";
import type { ScanResult } from "@/types/scan";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Animated, Dimensions, PanResponder, StyleSheet, View } from "react-native";
import { usePaidAccess } from "@/lib/hooks/use-paid-access";
import { ScanResultSheetChrome } from "@/components/scan-result/ScanResultSheetChrome";
import { SHEET_TOP_PADDING } from "@/components/scan-result/ProductScanResultScreen";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface ScanResultSheetProps {
  variant: "page" | "sheet";
  result: ScanResult;
  profile: OnboardingProfile | null;
  onDismiss: () => void;
  onContinue: () => void;
  savedScanId: string | null;
  onScanAgain: () => void;
  fromOnboarding: boolean;
  /** Ad/marketing hook ingredient to surface first on the scan result. */
  hookIngredient?: string;
  savedAlternatives: AlternativeProduct[] | null;
  alternativesLoading?: boolean;
  /**
   * Height of a footer overlaid on the bottom of the sheet (e.g. the shopping
   * trip bar). Raises the collapsed peek so content isn't hidden behind it,
   * and pads the end of the scroll.
   */
  footerOverlayHeight?: number;
  sheetHeightAnim?: Animated.Value;
  onSheetStateChange?: (fullScreen: boolean) => void;
  /** Parent stops entry translateY animation when the user begins dragging the sheet. */
  onSheetDragStart?: () => void;
  /** Parent can flush deferred content after drag settles. */
  onSheetDragEnd?: () => void;
  /** When set (sheet over scan camera), parent handles dismiss + navigation smoothly. */
  onOpenRecall?: (params: RecallRouteParams) => void;
  onOpenAdditive?: (params: AdditiveRouteParams) => void;
  onOpenIngredient?: (params: IngredientRouteParams) => void;
  /** Called before navigating to an alternative's scan result, so the parent
   * can stash state and re-present this result when the user comes back. */
  onWillNavigateToAlternative?: () => void;
  /** When true, the sheet mounts already in full-screen/scroll-enabled state. */
  initialFullScreen?: boolean;
  /**
   * Shopping trip only. Swap buttons in the alternatives dropdowns, and
   * `original` (the scanned product) is sent along when an alternative's page
   * is opened so that page can offer "Swap … for this" too.
   */
  alternativeSwap?: AlternativeSwapControls & { original: SwapOriginal };
  /** Passed to the result screen: a card above the product card. */
  topSlot?: React.ReactNode;
  /** Passed to the result screen: a card right under the product card. */
  afterScoreSlot?: React.ReactNode;
  /** Passed to the result screen: show only the product card and slots. */
  hideDetails?: boolean;
  /** Onboarding demo scan (see ProductScanResultScreen). */
  demo?: boolean;
  /** Collapsed height override (defaults to a quarter of the screen plus the footer overlay). */
  peekHeight?: number;
}

export type SwapOriginal = { name: string; brand: string | null; barcode: string | null; score: number | null };

/** Route params that tell an alternative's scan result page what it would replace. */
export function swapFromParams(original: SwapOriginal): Record<string, string> {
  return {
    swapFromName: original.name,
    swapFromBrand: original.brand ?? "",
    swapFromBarcode: original.barcode ?? "",
    swapFromScore: original.score === null ? "" : String(original.score),
  };
}

export const ScanResultSheet = React.memo(function ScanResultSheet(props: ScanResultSheetProps) {
  return <ProductScanResultSheet {...props} />;
});

function ProductScanResultSheet({
  variant,
  result,
  profile,
  onDismiss,
  onContinue,
  onScanAgain,
  savedScanId,
  savedAlternatives,
  alternativesLoading,
  footerOverlayHeight = 0,
  sheetHeightAnim,
  onSheetStateChange,
  onSheetDragStart,
  onSheetDragEnd,
  onOpenRecall,
  onOpenAdditive,
  onOpenIngredient,
  onWillNavigateToAlternative,
  hookIngredient,
  fromOnboarding,
  initialFullScreen,
  alternativeSwap,
  topSlot,
  afterScoreSlot,
  hideDetails,
  demo,
  peekHeight,
}: ScanResultSheetProps) {
  const router = useRouter();
  const { hasPaidAccess, isLoading: paidAccessResolving } = usePaidAccess();
  // While access is resolving (first launch, no cached entitlement) we don't
  // flash the padlock; taps are no-op'd below until verification completes.
  const alternativesLocked = shouldLockAlternatives({
    fromOnboarding,
    hasPaidAccess,
    accessResolving: paidAccessResolving,
  });
  const { height: windowHeight } = Dimensions.get("window");
  const collapsedHeight = peekHeight ?? Math.max(200, windowHeight * 0.25) + footerOverlayHeight;
  const fullHeight = windowHeight;

  const startFullScreen = variant === "page" || (variant === "sheet" && !!initialFullScreen);

  const [scrollEnabled, setScrollEnabled] = useState(startFullScreen);

  const internalAnim = useRef(new Animated.Value(startFullScreen ? fullHeight : collapsedHeight)).current;
  const heightAnim = sheetHeightAnim ?? internalAnim;

  // The sheet only needs to clear the status bar once its top slides under it.
  // Growing the padding with the height (instead of switching it when the spring
  // settles) keeps the content from jumping down at the end of the drag.
  const insets = useSafeAreaInsets();
  const statusBarRoom = Math.max(insets.top - SHEET_TOP_PADDING, 0);
  const statusBarPadding = useMemo(
    () =>
      heightAnim.interpolate({
        inputRange: [fullHeight - Math.max(insets.top, 1), fullHeight],
        outputRange: [0, statusBarRoom],
        extrapolate: "clamp",
      }),
    [fullHeight, heightAnim, insets.top, statusBarRoom],
  );
  const isDraggingRef = useRef(false);
  /** Where the sheet is heading right now (state settles only after the spring). */
  const targetFullScreenRef = useRef(startFullScreen);

  // State flips re-render the whole result screen; the height spring runs on the
  // JS thread (non-native driver), so defer them until the spring settles to
  // avoid dropping frames mid-animation.
  const expandSheet = useCallback(() => {
    heightAnim.stopAnimation();
    targetFullScreenRef.current = true;
    onSheetStateChange?.(true);
    Animated.spring(heightAnim, {
      toValue: fullHeight,
      useNativeDriver: false,
      friction: 9,
      restDisplacementThreshold: 0.4,
      restSpeedThreshold: 0.4,
    }).start(({ finished }) => {
      if (!finished) return;
      setScrollEnabled(true);
      onSheetDragEndRef.current?.();
    });
  }, [fullHeight, heightAnim, onSheetStateChange]);

  const collapseSheet = useCallback(() => {
    if (variant === "page") return;
    heightAnim.stopAnimation();
    targetFullScreenRef.current = false;
    onSheetStateChange?.(false);
    setScrollEnabled(false);
    Animated.spring(heightAnim, {
      toValue: collapsedHeight,
      useNativeDriver: false,
      friction: 9,
      restDisplacementThreshold: 0.4,
      restSpeedThreshold: 0.4,
    }).start(({ finished }) => {
      if (!finished) return;
      onSheetDragEndRef.current?.();
    });
  }, [collapsedHeight, heightAnim, onSheetStateChange, variant]);

  const dragStartHeightRef = useRef(startFullScreen ? fullHeight : collapsedHeight);
  const currentHeightRef = useRef(startFullScreen ? fullHeight : collapsedHeight);
  const expandSheetRef = useRef(expandSheet);
  const collapseSheetRef = useRef(collapseSheet);
  const onSheetDragStartRef = useRef(onSheetDragStart);
  const onSheetDragEndRef = useRef(onSheetDragEnd);

  useEffect(() => {
    expandSheetRef.current = expandSheet;
  }, [expandSheet]);

  useEffect(() => {
    collapseSheetRef.current = collapseSheet;
  }, [collapseSheet]);

  useEffect(() => {
    onSheetDragStartRef.current = onSheetDragStart;
  }, [onSheetDragStart]);

  useEffect(() => {
    onSheetDragEndRef.current = onSheetDragEnd;
  }, [onSheetDragEnd]);

  useEffect(() => {
    const id = heightAnim.addListener(({ value }) => {
      currentHeightRef.current = value;
    });
    return () => heightAnim.removeListener(id);
  }, [heightAnim]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          variant === "sheet" && Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx),
        onMoveShouldSetPanResponderCapture: (_, g) =>
          variant === "sheet" && Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderGrant: () => {
          isDraggingRef.current = true;
          heightAnim.stopAnimation((value) => {
            const next = value ?? currentHeightRef.current;
            dragStartHeightRef.current = next;
            currentHeightRef.current = next;
          });
          onSheetDragStartRef.current?.();
        },
        onPanResponderMove: (_, g) => {
          if (variant !== "sheet") return;
          const next = Math.min(fullHeight, Math.max(collapsedHeight, dragStartHeightRef.current - g.dy));
          heightAnim.setValue(next);
        },
        onPanResponderRelease: (_, g) => {
          if (variant !== "sheet") return;
          isDraggingRef.current = false;
          // expand/collapse fire onSheetDragEnd once their spring settles, so the
          // parent doesn't flush state updates while the sheet is still moving.
          if (g.dy < -15 || g.vy < -0.15) {
            expandSheetRef.current();
          } else if (g.dy > 20 || g.vy > 0.2) {
            collapseSheetRef.current();
          } else {
            const midpoint = (collapsedHeight + fullHeight) / 2;
            if (currentHeightRef.current >= midpoint) expandSheetRef.current();
            else collapseSheetRef.current();
          }
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [variant, fullHeight, collapsedHeight, heightAnim],
  );

  const handleSelectAlternative = useCallback(
    (alt: ProductAlternative) => {
      if (alternativesLocked || paidAccessResolving || !alt.barcode) return;
      onWillNavigateToAlternative?.();
      // "sheet" renders inside a native Modal that would cover the pushed
      // screen, so it must be dismissed first (the parent re-presents it on
      // focus return). "page" is a routed screen — keep it on the stack so the
      // back button returns to this product.
      if (variant === "sheet") onDismiss();
      router.push({
        pathname: "/scan-result",
        params: {
          ...buildDiscoverScanParams(
            {
              barcode: alt.barcode,
              name: alt.productName,
              brand: alt.brandName,
              imageUrl: alt.imageUrl,
              gutScore: alt.gutsyScore,
            },
            { viewOnly: true },
          ),
          ...(alternativeSwap ? swapFromParams(alternativeSwap.original) : {}),
        },
      });
    },
    [alternativesLocked, paidAccessResolving, onDismiss, onWillNavigateToAlternative, router, variant, alternativeSwap],
  );

  const handleLockedAlternativePress = useCallback(() => {
    if (fromOnboarding) {
      Alert.alert(
        "Premium feature",
        "Finish signup to explore better alternatives and compare products side by side.",
        [{ text: "OK" }],
      );
      return;
    }
    router.push("/paywall");
  }, [fromOnboarding, router]);

  const handleOpenRecall = useCallback(
    (params: RecallRouteParams) => {
      if (onOpenRecall) {
        onOpenRecall(params);
        return;
      }
      router.push({ pathname: "/recall-detail", params });
    },
    [onOpenRecall, router],
  );

  const handleOpenAdditive = useCallback(
    (params: AdditiveRouteParams) => {
      if (onOpenAdditive) {
        onOpenAdditive(params);
        return;
      }
      router.push({ pathname: "/additive-detail", params: fromOnboarding ? { ...params, fromOnboarding: "1" } : params });
    },
    [fromOnboarding, onOpenAdditive, router],
  );

  const handleOpenIngredient = useCallback(
    (params: IngredientRouteParams) => {
      if (onOpenIngredient) {
        onOpenIngredient(params);
        return;
      }
      router.push({ pathname: "/ingredient-detail", params: fromOnboarding ? { ...params, fromOnboarding: "1" } : params });
    },
    [fromOnboarding, onOpenIngredient, router],
  );

  const content = (
    <ProductScanResultScreen
      result={result}
      profile={profile}
      hookIngredient={hookIngredient}
      savedScanId={savedScanId}
      savedAlternatives={savedAlternatives}
      alternativesLoading={alternativesLoading}
      scrollEnabled={scrollEnabled}
      clearStatusBar={variant === "page"}
      onDismiss={onDismiss}
      onExpand={variant === "sheet" ? expandSheet : undefined}
      onScanAgain={onScanAgain}
      onContinue={onContinue}
      fromOnboarding={fromOnboarding}
      alternativesLocked={alternativesLocked}
      onLockedAlternativePress={handleLockedAlternativePress}
      onSelectAlternative={handleSelectAlternative}
      onRecallPress={handleOpenRecall}
      onAdditivePress={handleOpenAdditive}
      onIngredientPress={handleOpenIngredient}
      extraBottomPadding={footerOverlayHeight}
      alternativeSwap={alternativeSwap}
      topSlot={topSlot}
      afterScoreSlot={afterScoreSlot}
      hideDetails={hideDetails}
      demo={demo}
    />
  );

  if (variant === "page") {
    return <View style={styles.page}>{content}</View>;
  }

  return (
    <View style={styles.sheetRoot}>
      <ScanResultSheetChrome
        panHandlers={panResponder.panHandlers}
        onPress={() => {
          if (targetFullScreenRef.current) collapseSheet();
          else expandSheet();
        }}
      />
      {/* While collapsed the content can't scroll, so trying to scroll it drags
          the sheet instead: it follows the finger and springs open on release.
          Many people never notice the handle. Taps still reach the cards (the
          drag only claims moves past a few points), and once open the
          handlers come off so the content scrolls normally. */}
      <Animated.View
        style={[styles.sheetContent, { paddingTop: statusBarPadding }]}
        {...(scrollEnabled ? null : panResponder.panHandlers)}
      >
        {content}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: ScanResultColors.background },
  sheetRoot: { flex: 1, backgroundColor: ScanResultColors.background },
  sheetContent: { flex: 1 },
});
