import { CapturedPhoto, getPhotoFrameDimensions, ProductPhotoWizard } from "@/components/scan/ProductPhotoWizard";
import { CaptureButton } from "@/components/scan/CaptureButton";
import type { AdditiveRouteParams } from "@/components/scan-result/AtAGlanceCard";
import type { IngredientRouteParams } from "@/components/scan-result/IngredientAnalysisCard";
import type { RecallRouteParams } from "@/components/scan-result/ProductInfoCard";
import { Colors } from "@/constants/theme";
import {
  analyzeScan,
  ProductNotFoundError,
  readInstantProductFrame,
} from "@/lib/analyze-scan";
import { isShortScreen, rp, rf, rs } from "@/lib/hooks/use-responsive";
import { track } from "@/lib/analytics";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { loadAlternativesForScanResult } from "@/lib/alternatives-loader";
import { prefetchBarcodeScan } from "@/lib/discover-scan-prefetch";
import { isNetworkRequestFailure } from "@/lib/network-errors";
import { persistMealScan } from "@/lib/persist-meal-scan";
import { saveFirstScanSummary } from "@/lib/onboarding-storage";
import { allowOnboardingDetailPreview } from "@/lib/onboarding-preview";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import { findUsProductForPhoto, type PhotoMatch } from "@/lib/photo-match";
import { forgetRecentPackages, matchPackageText } from "@/lib/photo-on-device";
import { hasEnoughPackageText } from "@/lib/photo-text";
import { PackageLockBrackets } from "@/components/scan/PackageLockBrackets";
import { HAS_ON_DEVICE_CAMERA, ScanCamera, type PackageBox, type ScanCameraHandle } from "@/components/scan/ScanCamera";
import { isOnDeviceTextReadingAvailable, readPackageText } from "@/modules/gutsy-vision";
import { IngredientsUnavailableError, nameMatchScore, warmUpConnections, type ProductInfo } from "@/lib/product-lookup";
import { getPendingScanResult, setPendingScanResult } from "@/lib/scan-result-store";
import { supabase } from "@/lib/supabase";
import type { InstantProductFrame, PhotoWizardStep, ScanResult } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { Camera } from "expo-camera";
import { useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  AppState,
  Dimensions,
  Easing,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Modal } from "@/components/FramedModal";
import { IS_TABLET_FRAMED } from "@/lib/tablet-frame";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScanResultSheet } from "@/components/scan-result/ScanResultSheet";
import { CART_BAR_SPACE, CartBar } from "@/components/trip/CartBar";
import { TRIP_DECISION_BAR_HEIGHT, TripDecisionBar } from "@/components/trip/TripDecisionBar";
import { getProductInsightFromScan } from "@/lib/scan-result/map-legacy-scan";
import { useCartSheetOpen } from "@/lib/trip/cart-sheet-state";
import { gotItems, swapGain, tripItemKey } from "@/lib/trip/trip-logic";
import { canUndoSwap, recordTripDecision, startTrip, swapInTrip, undoSwap } from "@/lib/trip/trip-store";
import type { TripDecision } from "@/lib/trip/types";
import type { ProductAlternative } from "@/types/product-scan";
import { useActiveTrip } from "@/lib/trip/use-active-trip";

type ScanMode = "barcode" | "photo";
type ScanState = "idle" | "detecting" | "analyzing" | "processing" | "complete" | "error";
type ErrorType =
  "camera_permission" | "product_not_found" | "ingredients_unavailable" | "network_error" | "analysis_error" | "barcode_damaged" | "multiple_items";

interface ScanScreenContentProps {
  variant: "app" | "onboarding";
  previousTab?: string;
  barcode?: string;
  /** Ad/marketing hook ingredient to surface first on the scan result. */
  hookIngredient?: string;
}

/**
 * Extra peek height so the collapsed result sheet shows the product photo, name
 * and gut score, not just the header row.
 */
const PEEK_SCORE_ROOM = rp(81);
/**
 * Height of the button pinned over the bottom of the result sheet outside a trip
 * (Continue on the first scan, Scan next product otherwise), above the inset.
 */
const PINNED_CTA_BAR_HEIGHT = rp(89);
const PHOTO_FRAME_SIZE = 280;
const BARCODE_FRAME_WIDTH = 320;
const BARCODE_FRAME_HEIGHT = 120;
const BARCODE_FRAME_VERTICAL_OFFSET = -78;
const PHOTO_FRAME_VERTICAL_OFFSET = -140;
const SCAN_TARGET_TOLERANCE = 4;
const BARCODE_MIN_SCAN_QUALITY = 0.22;
const BARCODE_FAST_SCAN_QUALITY = 0.32;
const BARCODE_MOVEMENT_TOLERANCE = 40;
const FALLBACK_SHEET_HEIGHT = 720;

/**
 * How Photo mode captures. "instant": no shutter — live frames are read until a
 * packaged product is in view, then it's scored (the Exposr / Oasis pattern).
 * "wizard": the original 3-step front → ingredients → nutrition capture, still
 * fully wired. Set this to "wizard" to revert.
 */
const DEFAULT_PHOTO_CAPTURE_STYLE: "instant" | "wizard" = "instant";
/** Pause between instant frame reads (each read is one vision call). */
const INSTANT_FRAME_INTERVAL_MS = 700;
/** Empty frames in a row before instant scanning pauses (~1 min) — saves battery and vision calls. */
const INSTANT_IDLE_FRAME_LIMIT = 30;
/** After a result is dismissed, ignore the product just scored for this long so it doesn't pop right back up. */
const INSTANT_RESCAN_COOLDOWN_MS = 8_000;
/** While the camera stays on a package we couldn't find, don't search for it again for this long. */
const INSTANT_NO_MATCH_COOLDOWN_MS = 6_000;
/** Two frame reads with names this similar are the same product. */
const INSTANT_SAME_PRODUCT_MIN = 0.5;
/** Long edge of the frame sent to the vision model — enough to read a package front, small enough to upload fast. */
const INSTANT_FRAME_MAX_EDGE = 768;

/**
 * iPhone builds with the on-device camera: the phone spots the package and reads
 * its words itself (Apple Vision); only the words go to the AI. Android and older
 * builds keep the frame-by-frame loop above.
 */
const ON_DEVICE_PHOTO = HAS_ON_DEVICE_CAMERA && isOnDeviceTextReadingAvailable;
/** On-device reads cost nothing; with no package spotted, still look this often. */
const ON_DEVICE_IDLE_INTERVAL_MS = 900;
/** Never read more often than this, even with a package in view (battery). */
const ON_DEVICE_MIN_GAP_MS = 250;
/** A package counts as "in view" once it's held this still for this long. */
const PACKAGE_STEADY_MS = 250;
/** ...and covers at least this share of the screen. */
const PACKAGE_MIN_AREA = 0.06;
/** Moving its center more than this share of the screen width restarts the hold. */
const PACKAGE_MAX_SHIFT = 0.06;
/** A steady package whose words couldn't be read this many times in a row: send the photo instead. */
const LOW_TEXT_READS_BEFORE_PHOTO = 2;

type InstantStatus = "searching" | "no_match" | "paused";
type InstantNoMatch = { name: string; reason: "not_found" | "search_failed" };
/** Where the barcode pipeline was started from: a scanned code, or a product matched from a photo. */
type BarcodeRunSource =
  | { via: "barcode" }
  | { via: "photo"; reading: InstantProductFrame; others: ProductInfo[] };

function instantReadingLabel(frame: InstantProductFrame): string {
  const brand = frame.brand?.trim();
  const name = frame.product_name.trim();
  if (brand && !name.toLowerCase().includes(brand.toLowerCase())) return `${brand} ${name}`;
  return name;
}

const MIN_VISIBLE_SHEET_HEIGHT = 200;
const RESULT_SHEET_RADIUS = rs(28);

/**
 * White status bar text over the black camera, dark once the result sheet
 * covers the screen. Rendered only while the scanner is focused: tabs stay
 * mounted, and a leftover entry would keep the other tabs' clock white. Its own
 * component so sheet changes don't re-render the camera screen.
 */
const ScannerStatusBar = React.memo(function ScannerStatusBar({
  focused,
  setterRef,
  initialOverSheet,
}: {
  focused: boolean;
  setterRef: React.MutableRefObject<((overSheet: boolean) => void) | null>;
  initialOverSheet: boolean;
}) {
  const [overSheet, setOverSheet] = useState(initialOverSheet);
  useEffect(() => {
    setterRef.current = setOverSheet;
    return () => {
      setterRef.current = null;
    };
  }, [setterRef]);
  if (!focused) return null;
  return <StatusBar style={overSheet ? "dark" : "light"} />;
});

export function ScanScreenContent({ variant, previousTab, barcode, hookIngredient }: ScanScreenContentProps) {
  const queryClient = useQueryClient();
  // The user's own first scan in onboarding opens ingredient and additive pages before sign-up.
  useEffect(() => {
    if (variant === "onboarding") allowOnboardingDetailPreview();
  }, [variant]);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanMode, setScanMode] = useState<ScanMode>("barcode");
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [scanned, setScanned] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isActivelyScanning, setIsActivelyScanning] = useState(false);
  const [detectionQuality, setDetectionQuality] = useState<number>(0);
  const [scanGuidance, setScanGuidance] = useState<string>("");
  const [errorType, setErrorType] = useState<ErrorType | null>(null);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStageMessage, setAnalysisStageMessage] = useState("Analyzing photo");
  const [lookupPhase, setLookupPhase] = useState<"searching" | "off" | "secondary" | "notfound">("searching");
  const flashEnabled = false;
  const [showResult, setShowResult] = useState(false);
  const [scanDetailNavCover, setScanDetailNavCover] = useState(false);
  const [currentScanResult, setCurrentScanResult] = useState<ScanResult | null>(null);
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  // Shopping trip ("grocery mode"): when a trip is open, every result gets a
  // Got it / Skip bar and the decision lands in the Groceries tab.
  const activeTrip = useActiveTrip();
  const shoppingOn = variant === "app" && !!activeTrip;
  // The open cart covers the camera: nothing may scan behind it.
  const cartOpen = useCartSheetOpen();
  // Everything at the bottom of the camera moves up to make room for the cart bar.
  const cartBarLift = shoppingOn ? CART_BAR_SPACE : 0;
  // Read by analytics without making scan callbacks change when a trip starts.
  const shoppingOnRef = useRef(shoppingOn);
  shoppingOnRef.current = shoppingOn;
  const [tripDeciding, setTripDeciding] = useState(false);

  const [savedScanId, setSavedScanId] = useState<string | null>(null);
  const [savedAlternatives, setSavedAlternatives] = useState<AlternativeProduct[] | null>(null);
  const [alternativesLoading, setAlternativesLoading] = useState(false);
  const [persistError, setPersistError] = useState<string | null>(null);
  const [persistRetrying, setPersistRetrying] = useState(false);
  const [photoStep, setPhotoStep] = useState<PhotoWizardStep>(1);
  const [photoCaptures, setPhotoCaptures] = useState<
    Partial<Record<"front" | "ingredients" | "nutrition", CapturedPhoto>>
  >({});
  const [photoReviewUri, setPhotoReviewUri] = useState<string | undefined>(undefined);
  const [pendingPhotoCapture, setPendingPhotoCapture] = useState<CapturedPhoto | undefined>(undefined);
  const [photoCaptureStyle, setPhotoCaptureStyle] = useState(DEFAULT_PHOTO_CAPTURE_STYLE);
  const [instantStatus, setInstantStatus] = useState<InstantStatus>("searching");
  const [instantNoMatch, setInstantNoMatch] = useState<InstantNoMatch | null>(null);
  /** Other likely products when the result came from a photo match ("Not this product?"). */
  const [photoMatchOthers, setPhotoMatchOthers] = useState<ProductInfo[]>([]);
  const [screenFocused, setScreenFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === "active");

  // Sizes scale with width, so only the shorter SE-style screens need the tight layout.
  const isSmallScreen = isShortScreen;
  const isCompactScreen = isShortScreen;

  const cameraRef = useRef<ScanCameraHandle>(null);
  const isMountedRef = useRef(true);
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const isProcessingScanRef = useRef(false);
  const scanningTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBarcodeCenterRef = useRef<{ x: number; y: number } | null>(null);
  const lastPrefetchBarcodeRef = useRef<string | null>(null);
  const showResultRef = useRef(false);
  const currentScanResultRef = useRef<ScanResult | null>(null);
  const sheetFullScreenRef = useRef(false);
  const setStatusBarOverSheetRef = useRef<((overSheet: boolean) => void) | null>(null);
  // The status bar follows the sheet without re-rendering the camera screen.
  const markSheetFullScreen = useCallback((fullScreen: boolean) => {
    sheetFullScreenRef.current = fullScreen;
    setStatusBarOverSheetRef.current?.(fullScreen);
  }, []);
  const savedScanIdRef = useRef<string | null>(null);
  // Set when the user taps a better alternative: the result modal must close
  // (native Modal covers pushed screens), so we stash the current result and
  // re-present it when this screen regains focus.
  const resumeResultAfterAlternativeRef = useRef<{
    result: ScanResult;
    alternatives: AlternativeProduct[] | null;
    savedScanId: string | null;
    restoreFullScreen?: boolean;
  } | null>(null);
  const alternativesRequestIdRef = useRef(0);
  const alternativesBarcodeRef = useRef<string | null>(null);
  const sheetEntrySettledRef = useRef(false);
  const sheetInitialFullScreenRef = useRef(false);
  const pendingAlternativesRef = useRef<AlternativeProduct[] | null>(null);
  const pendingAlternativesLoadingRef = useRef(false);
  const persistInFlightRef = useRef(false);
  /** The save under way, and the scan run it belongs to. `pending` is saved over it when it's done. */
  const activePersistRef = useRef<{
    runToken: number;
    done: Promise<string | null>;
    pending: { result: ScanResult; alternatives: AlternativeProduct[] } | null;
  } | null>(null);
  // Instant photo mode.
  const instantIdleFramesRef = useRef(0);
  /** Last package we searched for and couldn't find, so the loop doesn't search it every frame. */
  const instantNoMatchRef = useRef<{ name: string; at: number } | null>(null);
  /** Bumped whenever a new scan run starts; an older photo match that finishes late is dropped. */
  const scanRunTokenRef = useRef(0);
  /** The photo reading behind the result on screen, so "Not this product?" can offer the rest. */
  const photoMatchReadingRef = useRef<InstantProductFrame | null>(null);
  /** The scan the user rejected with "Not this product?" (its run token): never saved. */
  const rejectedRunTokenRef = useRef<number | null>(null);
  const instantLoopActiveRef = useRef(false);
  // On-device Photo mode (iPhone).
  /** The package the camera is pointed at: where, since when it's been steady, whether it's locked. */
  const packageRef = useRef<{ box: PackageBox; steadySince: number; locked: boolean } | null>(null);
  /** Shows the lock brackets around the package. */
  const [lockedPackage, setLockedPackage] = useState<PackageBox | null>(null);
  const lowTextReadsRef = useRef(0);
  /** The photo fallback was already used for the package in view; don't pay for it again. */
  const photoFallbackUsedRef = useRef(false);
  /** Starts the next on-device read now instead of waiting for the idle interval. */
  const wakeInstantLoopRef = useRef<(() => void) | null>(null);
  const instantLastScoredRef = useRef<{ name: string; at: number } | null>(null);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = Dimensions.get("window");
  const safeWindowHeight = Number.isFinite(windowHeight) && windowHeight > 0 ? windowHeight : FALLBACK_SHEET_HEIGHT;
  // While a shopping trip is open the Got it / Skip bar overlays the bottom of
  // the result sheet, so the collapsed peek grows by the bar's height.
  const tripBarOverlayHeight = shoppingOn ? TRIP_DECISION_BAR_HEIGHT + insets.bottom : 0;
  // Outside a trip the sheet pins a button over its bottom instead (Continue on
  // the first scan, Scan next product otherwise). Either way the peek grows by
  // what covers its bottom, so the product and its score stay visible above it.
  const pinnedCtaHeight = shoppingOn ? 0 : PINNED_CTA_BAR_HEIGHT + insets.bottom;
  const collapsedSheetHeight =
    Math.max(200, safeWindowHeight * 0.25) + PEEK_SCORE_ROOM + tripBarOverlayHeight + pinnedCtaHeight;
  // Async flows (e.g. the auto-barcode run) can present a result using a
  // callback captured before the trip finished loading; read the live value.
  const collapsedSheetHeightRef = useRef(collapsedSheetHeight);
  collapsedSheetHeightRef.current = collapsedSheetHeight;
  const fullScreenHeight = Math.max(MIN_VISIBLE_SHEET_HEIGHT, safeWindowHeight);
  const sheetHeightAnim = useRef(new Animated.Value(collapsedSheetHeight)).current;
  // iPad: the app column has square top corners, so a rounded sheet would show
  // black camera wedges once it reaches the top. Square it off as it arrives.
  // (On iPhone the screen's own rounded corners hide them.)
  const sheetTopRadius = useMemo(
    () =>
      IS_TABLET_FRAMED
        ? sheetHeightAnim.interpolate({
            inputRange: [fullScreenHeight - Math.max(insets.top, 1), fullScreenHeight],
            outputRange: [RESULT_SHEET_RADIUS, 0],
            extrapolate: "clamp",
          })
        : RESULT_SHEET_RADIUS,
    [fullScreenHeight, insets.top, sheetHeightAnim],
  );
  const resultBackdropOpacity = useRef(new Animated.Value(0)).current;
  const resultSheetTranslateY = useRef(new Animated.Value(64)).current;
  const scanLineProgress = useRef(new Animated.Value(0)).current;
  const detectionPulse = useRef(new Animated.Value(1)).current;
  const qualityIndicator = useRef(new Animated.Value(0)).current;

  const photoFrameDimensions = useMemo(
    () => getPhotoFrameDimensions(photoStep, isSmallScreen),
    [photoStep, isSmallScreen],
  );

  const frameMetrics = useMemo(() => {
    const sizeScale = isSmallScreen ? 0.88 : 1;
    const offsetScale = isSmallScreen ? 0.85 : 1;
    return {
      photoSize: rs(PHOTO_FRAME_SIZE * sizeScale),
      barcodeWidth: rs(BARCODE_FRAME_WIDTH * sizeScale),
      barcodeHeight: rs(BARCODE_FRAME_HEIGHT * sizeScale),
      barcodeOffset: rs(BARCODE_FRAME_VERTICAL_OFFSET * offsetScale),
      photoOffset: rs(PHOTO_FRAME_VERTICAL_OFFSET * offsetScale),
    };
  }, [isSmallScreen]);

  const ensureCameraPermission = useCallback(async () => {
    try {
      const { status: currentStatus } = await Camera.getCameraPermissionsAsync();
      if (currentStatus === "granted") {
        setHasPermission(true);
      } else {
        const { status } = await Camera.requestCameraPermissionsAsync();
        setHasPermission(status === "granted");
      }
    } catch (error) {
      console.error("[Scan] Camera permission error:", error);
      setHasPermission(false);
    }
  }, []);

  const scanLineTranslate = scanLineProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, (scanMode === "barcode" ? frameMetrics.barcodeHeight : frameMetrics.photoSize) - 4],
  });

  // Premium feedback functions (simplified for compatibility)
  const triggerHapticFeedback = useCallback(async (type: "light" | "medium" | "heavy" | "success" | "error") => {
    try {
      const Haptics = await import("expo-haptics");
      switch (type) {
        case "light":
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          break;
        case "medium":
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          break;
        case "heavy":
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          break;
        case "success":
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          break;
        case "error":
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          break;
      }
    } catch (error) {
      console.log("Haptic feedback not available:", error);
    }
  }, []);

  const flushPendingAlternatives = useCallback(() => {
    if (!sheetEntrySettledRef.current) return;
    if (pendingAlternativesRef.current !== null) {
      setSavedAlternatives(pendingAlternativesRef.current);
      pendingAlternativesRef.current = null;
    }
    if (pendingAlternativesLoadingRef.current) {
      setAlternativesLoading(false);
      pendingAlternativesLoadingRef.current = false;
    }
  }, []);

  const animateResultSheetIn = useCallback(() => {
    sheetEntrySettledRef.current = false;
    resultBackdropOpacity.setValue(0);
    resultSheetTranslateY.setValue(64);
    Animated.parallel([
      Animated.timing(resultBackdropOpacity, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(resultSheetTranslateY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 24,
        stiffness: 320,
        mass: 0.85,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        sheetEntrySettledRef.current = true;
        flushPendingAlternatives();
      }
    });
  }, [flushPendingAlternatives, resultBackdropOpacity, resultSheetTranslateY]);

  const animateResultSheetOut = useCallback(
    (onComplete?: () => void) => {
      Animated.parallel([
        Animated.timing(resultBackdropOpacity, {
          toValue: 0,
          duration: 180,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(resultSheetTranslateY, {
          toValue: 48,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => onComplete?.());
    },
    [resultBackdropOpacity, resultSheetTranslateY],
  );

  const updateScanGuidance = useCallback((quality: number, mode: ScanMode) => {
    if (mode === "barcode") {
      if (quality < 0.25) {
        setScanGuidance("Move a little closer. We'll scan as soon as the barcode is visible");
      } else if (quality < BARCODE_MIN_SCAN_QUALITY) {
        setScanGuidance("Hold steady and keep barcode in view");
      } else {
        setScanGuidance("Barcode locked — analyzing...");
      }
    } else {
      if (quality < 0.3) {
        setScanGuidance("Improve lighting for better results");
      } else if (quality < 0.6) {
        setScanGuidance("Good - hold steady for capture");
      } else {
        setScanGuidance("Ready to capture!");
      }
    }
  }, []);

  const animateDetectionPulse = useCallback(() => {
    detectionPulse.setValue(1);
    Animated.sequence([
      Animated.timing(detectionPulse, {
        toValue: 1.2,
        duration: 800,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(detectionPulse, {
        toValue: 1,
        duration: 800,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();
  }, [detectionPulse]);

  const animateQualityIndicator = useCallback(
    (quality: number) => {
      Animated.timing(qualityIndicator, {
        toValue: quality,
        duration: 300,
        easing: Easing.out(Easing.ease),
        useNativeDriver: false,
      }).start();
    },
    [qualityIndicator],
  );

  const getFrameCenter = useCallback(
    (mode: ScanMode) => {
      const { width, height } = Dimensions.get("window");
      const frameWidth = mode === "barcode" ? frameMetrics.barcodeWidth : photoFrameDimensions.width;
      const frameHeight = mode === "barcode" ? frameMetrics.barcodeHeight : photoFrameDimensions.height;
      const offset = mode === "barcode" ? frameMetrics.barcodeOffset : frameMetrics.photoOffset;
      const frameTop = height / 2 + offset - frameHeight / 2;
      const frameLeft = (width - frameWidth) / 2;

      return {
        left: frameLeft,
        right: frameLeft + frameWidth,
        top: frameTop,
        bottom: frameTop + frameHeight,
      };
    },
    [
      frameMetrics.barcodeHeight,
      frameMetrics.barcodeOffset,
      frameMetrics.barcodeWidth,
      frameMetrics.photoOffset,
      photoFrameDimensions.height,
      photoFrameDimensions.width,
    ],
  );

  // Helper functions
  const calculateDetectionQuality = useCallback(
    (scanEvent: any): number => {
      const bounds = scanEvent.bounds;
      if (!bounds?.size) return 0.3;

      const { width, height } = bounds.size;
      const frameArea = frameMetrics.barcodeWidth * frameMetrics.barcodeHeight;
      const barcodeArea = width * height;

      // Quality based on how much of frame the barcode occupies
      const sizeQuality = Math.min(barcodeArea / frameArea, 1);

      // Position quality - center is better
      const center = getScanCenterPoint(scanEvent);
      if (!center) return sizeQuality * 0.5;

      const frame = getFrameCenter("barcode");
      const frameCenterX = (frame.left + frame.right) / 2;
      const frameCenterY = (frame.top + frame.bottom) / 2;

      const distanceX = Math.abs(center.x - frameCenterX) / (frame.right - frame.left);
      const distanceY = Math.abs(center.y - frameCenterY) / (frame.bottom - frame.top);
      const positionQuality = Math.max(0, 1 - (distanceX + distanceY) / 2);

      return sizeQuality * 0.6 + positionQuality * 0.4;
    },
    [frameMetrics.barcodeHeight, frameMetrics.barcodeWidth, getFrameCenter],
  );

  const STEP_KEYS: Record<PhotoWizardStep, "front" | "ingredients" | "nutrition"> = {
    1: "front",
    2: "ingredients",
    3: "nutrition",
  };

  const resetPhotoWizard = useCallback(() => {
    setPhotoStep(1);
    setPhotoCaptures({});
    setPhotoReviewUri(undefined);
    setPendingPhotoCapture(undefined);
    instantIdleFramesRef.current = 0;
    instantNoMatchRef.current = null;
    setInstantStatus("searching");
    setInstantNoMatch(null);
  }, []);

  const resetScanState = useCallback(() => {
    setScanned(false);
    setIsActivelyScanning(false);
    setIsAnalyzing(false);
    setScanState("idle");
    setDetectionQuality(0);
    setScanGuidance("");
    setErrorType(null);
    setAnalysisProgress(0);
    setAnalysisStageMessage("Analyzing photo");
    setLookupPhase("searching");
    resetPhotoWizard();
    isProcessingScanRef.current = false;
    if (scanningTimeoutRef.current) {
      clearTimeout(scanningTimeoutRef.current);
      scanningTimeoutRef.current = null;
    }
    lastBarcodeCenterRef.current = null;
    lastPrefetchBarcodeRef.current = null;
  }, [resetPhotoWizard]);

  const switchToPhotoMode = useCallback((style: "instant" | "wizard" = DEFAULT_PHOTO_CAPTURE_STYLE) => {
    setErrorType(null);
    setScanState("idle");
    setScanned(false);
    setIsAnalyzing(false);
    setIsActivelyScanning(false);
    setLookupPhase("searching");
    setAnalysisProgress(0);
    setAnalysisStageMessage("Analyzing photo");
    setScanGuidance("");
    isProcessingScanRef.current = false;
    lastBarcodeCenterRef.current = null;
    resetPhotoWizard();
    setPhotoCaptureStyle(style);
    if (style === "wizard") setScanGuidance("Scan the package in 3 quick photos.");
    setScanMode("photo");
  }, [resetPhotoWizard]);

  const showBarcodeNotFoundPrompt = useCallback(() => {
    // Which barcodes we can't find tells us where the product data is thin.
    track("scan_failed", { method: "barcode", reason: "product_not_found", from: variant });
    setErrorType("product_not_found");
    setScanState("error");
    triggerHapticFeedback("error");
    Alert.alert(
      "Product Not Found",
      "This product isn't in our database yet. Take 3 photos of the package (front, ingredients and nutrition label) and we'll score it from the label.",
      [
        { text: "Try Again", style: "cancel", onPress: () => resetScanState() },
        { text: "Take Photos", onPress: () => switchToPhotoMode("wizard") },
      ],
    );
  }, [resetScanState, switchToPhotoMode, triggerHapticFeedback, variant]);

  const buildPhotoErrorMessage = useCallback((error: unknown) => {
    const msg = error instanceof Error ? error.message.toLowerCase() : "";
    if (msg.includes("timeout") || msg.includes("network") || msg.includes("fetch")) {
      return {
        type: "network_error" as ErrorType,
        title: "Connection Issue",
        body: "We couldn't reach the analysis service. Check your connection and try again.",
      };
    }
    if (msg.includes("capture") || msg.includes("camera")) {
      return {
        type: "analysis_error" as ErrorType,
        title: "Capture Failed",
        body: "Couldn't capture a clear image. Hold steady and try again.",
      };
    }
    return {
      type: "analysis_error" as ErrorType,
      title: "Photo Analysis Error",
      body: "We couldn't complete this scan. Retake the photos and keep each label panel clear in frame.",
    };
  }, []);

  const uploadCapturedPhotoToStorage = useCallback(async (photoUri: string, suffix?: string) => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;

      const response = await fetch(photoUri);
      const blob = await response.blob();
      const ext = (photoUri.split(".").pop() || "jpg").split("?")[0] || "jpg";
      const filePath = `${user.id}/${Date.now()}-${suffix ?? "scan"}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const contentType = blob.type || "image/jpeg";

      const bucketCandidates = ["scan-images"];
      for (const bucket of bucketCandidates) {
        const maxAttempts = 3;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          if (attempt > 0) await new Promise<void>((r) => setTimeout(r, 1000 * attempt));
          const { error: uploadError } = await supabase.storage
            .from(bucket)
            .upload(filePath, blob, { contentType, upsert: false });

          if (!uploadError) {
            const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
            return {
              image_url: data.publicUrl,
              image_storage_path: `${bucket}/${filePath}`,
            };
          }

          console.warn(`[scan] Upload attempt ${attempt + 1}/${maxAttempts} failed (${bucket}):`, uploadError.message);
          const isFatal =
            uploadError.message?.includes("Bucket not found") ||
            uploadError.message?.includes("not authorized") ||
            uploadError.message?.includes("Invalid key");
          if (isFatal) break;
        }
      }

      return null;
    } catch (error) {
      console.warn("[scan] Failed to upload captured photo:", error);
      return null;
    }
  }, []);

  const persistScanResult = useCallback(
    async (
      result: ScanResult,
      alternatives?: AlternativeProduct[],
      options?: { forceCoreColumns?: boolean },
    ): Promise<string | null> => {
      // Shopping moves on before a scan is saved: another product's save must never
      // stand in for this one's, or leave its row for this one to overwrite.
      const runToken = scanRunTokenRef.current;
      const isCurrent = () => scanRunTokenRef.current === runToken;
      const active = activePersistRef.current;
      if (active?.runToken === runToken) {
        if (alternatives !== undefined) active.pending = { result, alternatives };
        return active.done;
      }

      const existingScanId = savedScanIdRef.current;
      const save: NonNullable<typeof activePersistRef.current> = { runToken, done: Promise.resolve(null), pending: null };
      activePersistRef.current = save;
      save.done = (async (): Promise<string | null> => {
        let scanId = existingScanId;
        persistInFlightRef.current = true;
        try {
          const outcome = await persistMealScan({
            result,
            alternatives,
            existingScanId,
            queryClient,
            forceCoreColumns: options?.forceCoreColumns,
          });

          if (outcome.ok && outcome.scanId) {
            scanId = outcome.scanId;
            if (!isCurrent()) return scanId;
            savedScanIdRef.current = outcome.scanId;
            if (isMountedRef.current) {
              setSavedScanId(outcome.scanId);
              setPersistError(null);
              setPersistRetrying(false);
            }
            return outcome.scanId;
          }

          const message =
            outcome.code === "PGRST204" || outcome.error?.includes("Could not find the")
              ? "Scan save failed (database update pending). Tap to retry."
              : (outcome.error ?? "Scan couldn't be saved");
          // No account exists yet during onboarding, so there's nothing to save to and nothing to report.
          if (isMountedRef.current && isCurrent() && variant !== "onboarding") setPersistError(message);
          return scanId;
        } finally {
          if (activePersistRef.current === save) {
            activePersistRef.current = null;
            persistInFlightRef.current = false;
          }
          if (isMountedRef.current && isCurrent()) setPersistRetrying(false);
          const { pending } = save;
          if (pending && isCurrent()) void persistScanResult(pending.result, pending.alternatives);
          else if (pending) void persistMealScan({ ...pending, existingScanId: scanId, queryClient });
        }
      })();
      return save.done;
    },
    [queryClient, variant],
  );

  const retryPersistScan = useCallback(() => {
    const result = currentScanResultRef.current;
    if (!result || persistRetrying || persistInFlightRef.current) return;
    setPersistRetrying(true);
    void persistScanResult(result, savedAlternatives ?? undefined, {
      forceCoreColumns: true,
    });
  }, [persistScanResult, persistRetrying, savedAlternatives]);

  const loadAlternativesForResult = useCallback(
    /** `finished`: the scan to save with the swaps, when `result` is still being completed (null: don't save). */
    async (result: ScanResult, finished?: Promise<ScanResult | null>) => {
      const requestId = alternativesRequestIdRef.current + 1;
      alternativesRequestIdRef.current = requestId;
      const resultBarcode = result.barcode?.trim() || null;

      if (sheetEntrySettledRef.current) {
        setAlternativesLoading(true);
      } else {
        pendingAlternativesLoadingRef.current = true;
      }
      if (alternativesBarcodeRef.current !== resultBarcode) {
        if (sheetEntrySettledRef.current) {
          setSavedAlternatives(null);
        } else {
          pendingAlternativesRef.current = null;
        }
        alternativesBarcodeRef.current = resultBarcode;
      }

      try {
        const filtered = await loadAlternativesForScanResult(result, profile, {
          maxCount: 6,
          onEarlyResults: (partial) => {
            if (!isMountedRef.current) return;
            if (alternativesRequestIdRef.current !== requestId) return;
            if (sheetEntrySettledRef.current) {
              setSavedAlternatives(partial);
            } else {
              pendingAlternativesRef.current = partial;
            }
          },
        });
        if (!isMountedRef.current) return;
        if (alternativesRequestIdRef.current !== requestId) return;

        if (sheetEntrySettledRef.current) setSavedAlternatives(filtered);
        else pendingAlternativesRef.current = filtered;
        if (filtered.length > 0) {
          void Promise.resolve(finished ?? result).then((done) => {
            if (done && alternativesRequestIdRef.current === requestId) void persistScanResult(done, filtered);
          });
        }
      } catch (error) {
        if (!isMountedRef.current) return;
        if (alternativesRequestIdRef.current !== requestId) return;
        console.warn("[scan] Failed to load alternatives:", error);
        if (alternativesBarcodeRef.current !== resultBarcode) {
          const empty: AlternativeProduct[] = [];
          if (sheetEntrySettledRef.current) {
            setSavedAlternatives(empty);
          } else {
            pendingAlternativesRef.current = empty;
          }
        }
      } finally {
        if (isMountedRef.current && alternativesRequestIdRef.current === requestId) {
          if (sheetEntrySettledRef.current) {
            setAlternativesLoading(false);
          } else {
            pendingAlternativesLoadingRef.current = false;
            flushPendingAlternatives();
          }
        }
      }
    },
    [flushPendingAlternatives, persistScanResult, profile],
  );

  const presentScanResult = useCallback(
    (result: ScanResult, method?: string) => {
      // The core "used the product" action: retention and activation charts
      // count this. Not-found and errors go to scan_failed instead.
      track("scan_completed", {
        method: method ?? result.capture_method ?? result.scan_type,
        score: typeof result.gut_score === "number" ? Math.round(result.gut_score) : null,
        product_name: result.product_name ?? null,
        barcode: result.barcode ?? null,
        from: variant,
        in_trip: shoppingOnRef.current,
      });
      sheetEntrySettledRef.current = false;
      pendingAlternativesRef.current = null;
      pendingAlternativesLoadingRef.current = false;
      setCurrentScanResult(result);
      // Every scan, onboarding included, opens as the small peek sheet the user drags up.
      markSheetFullScreen(false);
      sheetInitialFullScreenRef.current = false;
      sheetHeightAnim.setValue(collapsedSheetHeightRef.current);
      setShowResult(false);
      requestAnimationFrame(() => {
        setShowResult(true);
        requestAnimationFrame(() => {
          animateResultSheetIn();
        });
      });
    },
    [animateResultSheetIn, markSheetFullScreen, sheetHeightAnim, variant],
  );

  // Ref write only — a state update here re-renders the whole camera screen
  // mid-drag and causes a visible hitch in the sheet spring animation.
  const handleSheetStateChange = useCallback((fullScreen: boolean) => {
    markSheetFullScreen(fullScreen);
  }, [markSheetFullScreen]);

  const handleSheetDragStart = useCallback(() => {
    resultSheetTranslateY.stopAnimation((value) => {
      resultSheetTranslateY.setValue(value ?? 0);
    });
  }, [resultSheetTranslateY]);

  const handleSheetDragEnd = useCallback(() => {
    if (!sheetEntrySettledRef.current) return;
    flushPendingAlternatives();
  }, [flushPendingAlternatives]);

  useEffect(() => {
    showResultRef.current = showResult;
  }, [showResult]);

  useEffect(() => {
    warmUpConnections();
  }, []);

  useEffect(() => {
    currentScanResultRef.current = currentScanResult;
  }, [currentScanResult]);

  useEffect(() => {
    savedScanIdRef.current = savedScanId;
  }, [savedScanId]);

  useEffect(() => {
    // Instant mode sweeps only once a frame has seen a product — not over an empty view.
    const instantSweep =
      scanMode === "photo" &&
      photoCaptureStyle === "instant" &&
      !showResult &&
      isAnalyzing;
    const shouldAnimateScanLine =
      (scanMode === "barcode" && isActivelyScanning && !scanned && !isAnalyzing && !showResult) || instantSweep;
    if (!shouldAnimateScanLine) {
      scanLineProgress.stopAnimation();
      scanLineProgress.setValue(0);
      return;
    }

    scanLineProgress.setValue(0);
    const loopAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineProgress, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.linear),
          useNativeDriver: true,
        }),
        Animated.timing(scanLineProgress, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.linear),
          useNativeDriver: true,
        }),
      ]),
    );

    loopAnimation.start();

    return () => {
      loopAnimation.stop();
    };
  }, [
    scanMode,
    showResult,
    scanned,
    isAnalyzing,
    isActivelyScanning,
    scanLineProgress,
    photoCaptureStyle,
    instantStatus,
  ]);

  const getScanCenterPoint = (scanEvent: {
    bounds?: {
      origin?: { x: number; y: number };
      size?: { width: number; height: number };
    };
    cornerPoints?: { x: number; y: number }[];
  }) => {
    const bounds = scanEvent.bounds;
    if (bounds?.origin && bounds?.size) {
      return {
        x: bounds.origin.x + bounds.size.width / 2,
        y: bounds.origin.y + bounds.size.height / 2,
      };
    }

    const points = scanEvent.cornerPoints;
    if (points && points.length > 0) {
      const total = points.reduce((acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }), { x: 0, y: 0 });
      return { x: total.x / points.length, y: total.y / points.length };
    }

    return null;
  };

  const isInsideScanTarget = (scanEvent: {
    bounds?: {
      origin?: { x: number; y: number };
      size?: { width: number; height: number };
    };
    cornerPoints?: { x: number; y: number }[];
  }) => {
    const center = getScanCenterPoint(scanEvent);
    if (!center) return false;

    const frame = getFrameCenter("barcode");
    return (
      center.x >= frame.left + SCAN_TARGET_TOLERANCE &&
      center.x <= frame.right - SCAN_TARGET_TOLERANCE &&
      center.y >= frame.top + SCAN_TARGET_TOLERANCE &&
      center.y <= frame.bottom - SCAN_TARGET_TOLERANCE
    );
  };

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") return;
      void ensureCameraPermission();

      if (showResultRef.current && currentScanResult) {
        const targetHeight = sheetFullScreenRef.current
          ? Number.isFinite(fullScreenHeight) && fullScreenHeight > 0
            ? fullScreenHeight
            : FALLBACK_SHEET_HEIGHT
          : collapsedSheetHeightRef.current;
        sheetHeightAnim.setValue(targetHeight);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [collapsedSheetHeight, currentScanResult, ensureCameraPermission, fullScreenHeight, sheetHeightAnim]);

  const loadProfile = useCallback(async () => {
    try {
      const profileData = await getOnboardingProfile();
      setProfile(profileData);
    } catch (error) {
      console.error("Error loading profile:", error);
    }
  }, []);

  const checkPendingResult = useCallback(async () => {
    try {
      const pending = await getPendingScanResult();
      if (pending) {
        setCurrentScanResult(pending);
        markSheetFullScreen(true);
        const targetHeight =
          Number.isFinite(fullScreenHeight) && fullScreenHeight > 0 ? fullScreenHeight : FALLBACK_SHEET_HEIGHT;
        sheetHeightAnim.setValue(targetHeight);
        setShowResult(false);
        requestAnimationFrame(() => {
          setShowResult(true);
        });
        setScanned(true);
        // getPendingScanResult() already clears the pending result
      }
    } catch (error) {
      console.error("Error checking pending result:", error);
    }
  }, [fullScreenHeight, markSheetFullScreen, sheetHeightAnim]);

  useEffect(() => {
    ensureCameraPermission();
    void loadProfile();
    void checkPendingResult();
  }, [checkPendingResult, ensureCameraPermission, loadProfile]);

  const hasAutoBarcodeRunRef = useRef(false);
  useEffect(() => {
    if (!barcode) return;
    if (!profile) return;
    if (hasAutoBarcodeRunRef.current) return;
    hasAutoBarcodeRunRef.current = true;

    // Same pipeline as a live barcode scan: the card opens as soon as the score is ready.
    setScanMode("barcode");
    void runBarcodeAnalysisRef.current(barcode);
  }, [barcode, profile]);

  /**
   * The barcode pipeline: look the code up, score it, show the card. A photo
   * scan that matched a US product runs through here too, so both modes give
   * the same result for the same product.
   */
  const runBarcodeAnalysis = async (barcodeData: string, source: BarcodeRunSource = { via: "barcode" }) => {
    const method = source.via === "photo" ? "photo_match" : "barcode";
    scanRunTokenRef.current += 1;
    isProcessingScanRef.current = true;
    setIsActivelyScanning(false);
    setScanState("analyzing");
    triggerHapticFeedback(source.via === "photo" ? "success" : "heavy");

    setScanned(true);
    setIsAnalyzing(true);
    setAnalysisProgress(25);
    setLookupPhase("searching"); // Immediate feedback
    if (source.via === "photo") setAnalysisStageMessage("Loading product");

    prefetchBarcodeScan(barcodeData);

    const runToken = scanRunTokenRef.current;
    // The card opens as soon as the product and score are ready; the AI
    // explanation and recall check fill in a few seconds later.
    let presented = false;
    let finished = false;
    const present = (result: ScanResult) => {
      presented = true;
      setAnalysisProgress(100);
      setScanState("complete");
      if (source.via === "barcode") triggerHapticFeedback("success");
      if (source.via === "photo") {
        photoMatchReadingRef.current = source.reading;
        instantLastScoredRef.current = { name: source.reading.product_name, at: Date.now() };
        setPhotoMatchOthers(source.others);
      } else {
        photoMatchReadingRef.current = null;
        setPhotoMatchOthers([]);
      }
      presentScanResult(result, method);
    };
    // Still showing this scan (not dismissed, no newer scan started)?
    const stillCurrent = () => isMountedRef.current && scanRunTokenRef.current === runToken;
    let resolveFinished: (result: ScanResult | null) => void = () => {};
    const finishedScan = new Promise<ScanResult | null>((resolve) => (resolveFinished = resolve));
    let swapsStarted = false;
    // Swaps start with the first result, not after the whole scan is done.
    const startSwaps = (found: ScanResult) => {
      if (swapsStarted) return;
      swapsStarted = true;
      void loadAlternativesForResult(found, finishedScan);
    };

    try {
      const result = await analyzeScan(
        {
          scan_type: "barcode",
          barcode: barcodeData,
        },
        profile,
        (quickResult) => {
          if (finished || !stillCurrent()) return;
          if (presented) setCurrentScanResult(quickResult);
          else present(quickResult);
          startSwaps(quickResult);
        },
      );
      finished = true;

      if (!isMountedRef.current) return;
      if (rejectedRunTokenRef.current === runToken) return;
      if (!stillCurrent()) {
        // The user moved on to another scan before this one finished: save it as its
        // own row, without touching the card now on screen.
        await persistMealScan({ result, queryClient }).catch(() => undefined);
        return;
      }
      if (!presented) present(result);
      else setCurrentScanResult(result);
      startSwaps(result);
      resolveFinished(result);
      await persistScanResult(result);
    } catch (error) {
      finished = true;
      resolveFinished(null);
      if (!isMountedRef.current) return;
      if (presented) {
        // The card is already up with its score; only the explanation failed.
        if (stillCurrent()) setCurrentScanResult((prev) => (prev ? { ...prev, analysis_pending: false } : prev));
        return;
      }
      setLookupPhase("notfound");
      if (error instanceof ProductNotFoundError && source.via === "photo") {
        // The match had no usable record after all: same as finding nothing.
        track("scan_failed", { method, reason: "product_not_found", from: variant });
        const name = instantReadingLabel(source.reading);
        instantNoMatchRef.current = { name: source.reading.product_name, at: Date.now() };
        setInstantNoMatch({ name, reason: "not_found" });
        setInstantStatus("no_match");
        setScanState("idle");
        triggerHapticFeedback("error");
      } else if (error instanceof ProductNotFoundError) {
        showBarcodeNotFoundPrompt();
      } else if (error instanceof IngredientsUnavailableError && !error.offline) {
        // Never a score from a record without its ingredients: say so, and offer another go.
        track("scan_failed", { method, reason: "ingredients_unavailable", from: variant });
        setErrorType("ingredients_unavailable");
        setScanState("error");
        triggerHapticFeedback("error");
        Alert.alert(
          "Couldn't Load Ingredients",
          `We couldn't load the ingredients for ${error.product?.name ?? "this product"}, so we can't score it yet. The product database is slow right now.`,
          [
            { text: "Cancel", style: "cancel", onPress: () => resetScanState() },
            { text: "Try Again", onPress: () => void runBarcodeAnalysisRef.current(barcodeData, source) },
          ],
        );
      } else if (isNetworkRequestFailure(error)) {
        track("scan_failed", { method, reason: "network_error", from: variant });
        setErrorType("network_error");
        setScanState("error");
        triggerHapticFeedback("error");
        Alert.alert(
          "Connection Issue",
          "We couldn't reach the lookup service. Check your connection and try again.",
          [{ text: "OK", onPress: () => resetScanState() }],
        );
      } else {
        track("scan_failed", { method, reason: "analysis_error", from: variant });
        setErrorType("analysis_error");
        setScanState("error");
        triggerHapticFeedback("error");
        Alert.alert("Scan Error", "Unable to process the scan. Please check the barcode and try again.", [
          { text: "OK", onPress: () => resetScanState() },
        ]);
      }
      setScanned(false);
      setIsActivelyScanning(false);
    } finally {
      // A newer scan owns these now (this one was closed or replaced while loading).
      if (scanRunTokenRef.current === runToken) {
        if (isMountedRef.current) setIsAnalyzing(false);
        isProcessingScanRef.current = false;
      }
    }
  };
  const runBarcodeAnalysisRef = useRef(runBarcodeAnalysis);
  runBarcodeAnalysisRef.current = runBarcodeAnalysis;

  const handleBarCodeScanned = async (scanEvent: {
    type: string;
    data: string;
    bounds?: {
      origin?: { x: number; y: number };
      size?: { width: number; height: number };
    };
    cornerPoints?: { x: number; y: number }[];
  }) => {
    const barcodeAllowed = scanMode === "barcode" || (scanMode === "photo" && photoCaptureStyle === "instant");
    if (!barcodeAllowed || scanned || isAnalyzing || isProcessingScanRef.current) return;

    const barcodeData = scanEvent.data;
    if (lastPrefetchBarcodeRef.current !== barcodeData) {
      lastPrefetchBarcodeRef.current = barcodeData;
      prefetchBarcodeScan(barcodeData);
    }

    // Calculate detection quality based on barcode size and position
    const baseQuality = calculateDetectionQuality(scanEvent);

    const center = getScanCenterPoint(scanEvent);
    let movementAdjustedQuality = baseQuality;
    if (center && lastBarcodeCenterRef.current) {
      const dx = center.x - lastBarcodeCenterRef.current.x;
      const dy = center.y - lastBarcodeCenterRef.current.y;
      const movement = Math.sqrt(dx * dx + dy * dy);
      const movementFactor =
        movement <= BARCODE_MOVEMENT_TOLERANCE ? 1 : Math.max(0.65, 1 - (movement - BARCODE_MOVEMENT_TOLERANCE) / 220);
      movementAdjustedQuality = baseQuality * movementFactor;
    }
    if (center) {
      lastBarcodeCenterRef.current = center;
    }
    const quality = Math.max(0, Math.min(1, movementAdjustedQuality));

    setDetectionQuality(quality);
    animateQualityIndicator(quality);

    // Set actively scanning when barcode is detected in frame
    setIsActivelyScanning(true);
    setScanState("detecting");

    // Trigger haptic feedback for detection
    if (quality > 0.56) {
      triggerHapticFeedback("medium");
      animateDetectionPulse();
    }

    // Clear existing timeout and set a new one to reset after 2 seconds
    if (scanningTimeoutRef.current) {
      clearTimeout(scanningTimeoutRef.current);
    }
    scanningTimeoutRef.current = setTimeout(() => {
      setIsActivelyScanning(false);
      setScanState("idle");
      setScanGuidance("");
      lastBarcodeCenterRef.current = null;
    }, 1200);

    const insideTarget = isInsideScanTarget(scanEvent);
    if (!insideTarget && quality < BARCODE_MIN_SCAN_QUALITY) {
      updateScanGuidance(quality * 0.8, "barcode");
      return;
    }

    updateScanGuidance(quality, "barcode");
    if (quality >= BARCODE_FAST_SCAN_QUALITY || quality >= BARCODE_MIN_SCAN_QUALITY) {
      await runBarcodeAnalysis(barcodeData);
    }
  };

  const handleCapturePhoto = async () => {
    if (scanMode !== "photo" || isAnalyzing || isProcessingScanRef.current || photoReviewUri) return;

    try {
      isProcessingScanRef.current = true;

      const photo = await cameraRef.current?.takePhoto({ base64: true, quality: 0.65 });

      if (!photo?.base64) {
        throw new Error("Unable to capture photo");
      }

      setPhotoReviewUri(photo.uri);
      setPendingPhotoCapture({ uri: photo.uri, base64: photo.base64 });
    } catch (error) {
      const photoError = buildPhotoErrorMessage(error);
      Alert.alert(photoError.title, photoError.body);
    } finally {
      isProcessingScanRef.current = false;
    }
  };

  const handlePhotoRetake = useCallback(() => {
    setPhotoReviewUri(undefined);
    setPendingPhotoCapture(undefined);
  }, []);

  const handlePhotoBack = useCallback(() => {
    if (photoStep <= 1) return;
    const prevStep = (photoStep - 1) as PhotoWizardStep;
    setPhotoStep(prevStep);
    setPhotoReviewUri(undefined);
    setPendingPhotoCapture(undefined);
  }, [photoStep]);

  const handlePhotoStepSelect = useCallback(
    (step: PhotoWizardStep) => {
      if (step > photoStep || isAnalyzing) return;
      setPhotoStep(step);
      setPhotoReviewUri(undefined);
      setPendingPhotoCapture(undefined);
    },
    [isAnalyzing, photoStep],
  );

  const uploadProductPhotoSet = useCallback(
    async (captures: Partial<Record<"front" | "ingredients" | "nutrition", CapturedPhoto>>) => {
      const [frontResult, ingredientsResult, nutritionResult] = await Promise.all([
        captures.front?.uri ? uploadCapturedPhotoToStorage(captures.front.uri, "front") : Promise.resolve(null),
        captures.ingredients?.uri
          ? uploadCapturedPhotoToStorage(captures.ingredients.uri, "ingredients")
          : Promise.resolve(null),
        captures.nutrition?.uri
          ? uploadCapturedPhotoToStorage(captures.nutrition.uri, "nutrition")
          : Promise.resolve(null),
      ]);
      return {
        front: frontResult?.image_url,
        ingredients: ingredientsResult?.image_url,
        nutrition: nutritionResult?.image_url,
        frontStoragePath: frontResult?.image_storage_path,
      };
    },
    [uploadCapturedPhotoToStorage],
  );

  const runPhotoAnalysis = useCallback(
    async (captures: Partial<Record<"front" | "ingredients" | "nutrition", CapturedPhoto>>) => {
      const front = captures.front;
      const ingredients = captures.ingredients;
      const nutrition = captures.nutrition;
      if (!front?.base64 || !ingredients?.base64 || !nutrition?.base64) {
        throw new Error("Missing photo captures");
      }

      isProcessingScanRef.current = true;
      setScanState("analyzing");
      setScanned(true);
      setIsAnalyzing(true);
      setAnalysisProgress(8);
      setAnalysisStageMessage("Analyzing photos");

      // Upload and vision analysis run in parallel — uploads don't block OCR.
      const [result, imageUrls] = await Promise.all([
        analyzeScan(
          {
            scan_type: "photo",
            productPhotoCapture: {
              front_base64: front.base64,
              ingredients_base64: ingredients.base64,
              nutrition_base64: nutrition.base64,
              front_url: front.uri,
              ingredients_url: ingredients.uri,
              nutrition_url: nutrition.uri,
            },
          },
          profile,
          undefined,
          (update) => {
            if (!isMountedRef.current) return;
            setAnalysisProgress(Math.max(10, Math.min(96, Math.round(update.progress))));
            setAnalysisStageMessage(update.message);
            setScanGuidance(update.message);
          },
        ),
        uploadProductPhotoSet(captures),
      ]);

      if (!isMountedRef.current) return;

      // For display: local file URIs work while the session is open.
      const displayResult: ScanResult = {
        ...result,
        image_url: imageUrls.front ?? front.uri,
        image_urls: {
          front: imageUrls.front ?? front.uri,
          ingredients: imageUrls.ingredients ?? ingredients.uri,
          nutrition: imageUrls.nutrition ?? nutrition.uri,
        },
        capture_method: "multi_step_product",
      };

      // For DB: only persist durable Supabase URLs — local file:// paths are
      // useless after the session ends and break history/recent-scans images.
      const persistResult: ScanResult = {
        ...displayResult,
        image_url: imageUrls.front ?? undefined,
        image_storage_path: imageUrls.frontStoragePath,
        image_urls: imageUrls.front
          ? {
              front: imageUrls.front,
              ingredients: imageUrls.ingredients,
              nutrition: imageUrls.nutrition,
            }
          : undefined,
      };

      setAnalysisProgress(100);
      setAnalysisStageMessage("Finalizing result");
      presentScanResult(displayResult);
      setScanState("complete");
      void loadAlternativesForResult(displayResult);
      const scanId = await persistScanResult(persistResult);

      // If the initial upload failed (e.g. bucket not yet created, transient network),
      // retry in the background using the still-valid local file URIs.
      if (!imageUrls.front && captures.front?.uri && scanId) {
        setTimeout(async () => {
          const retryUrls = await uploadProductPhotoSet(captures);
          if (!retryUrls.front) return;
          await supabase
            .from("meal_scans")
            .update({
              image_url: retryUrls.front,
              image_urls: {
                front: retryUrls.front,
                ingredients: retryUrls.ingredients,
                nutrition: retryUrls.nutrition,
              },
            })
            .eq("id", scanId);
        }, 3000);
      }
    },
    [loadAlternativesForResult, persistScanResult, presentScanResult, profile, uploadProductPhotoSet],
  );

  const handlePhotoContinue = useCallback(async () => {
    if (!photoReviewUri || !pendingPhotoCapture) return;

    try {
      const key = STEP_KEYS[photoStep];
      const nextCaptures = { ...photoCaptures, [key]: pendingPhotoCapture };
      setPhotoCaptures(nextCaptures);
      setPhotoReviewUri(undefined);
      setPendingPhotoCapture(undefined);

      if (photoStep < 3) {
        setPhotoStep((photoStep + 1) as PhotoWizardStep);
        return;
      }

      await runPhotoAnalysis(nextCaptures);
    } catch (error) {
      const photoError = buildPhotoErrorMessage(error);
      track("scan_failed", { method: "multi_step_product", reason: photoError.type, from: variant });
      setErrorType(photoError.type);
      setScanState("error");
      Alert.alert(photoError.title, photoError.body, [{ text: "OK", onPress: () => resetScanState() }]);
      setScanned(false);
    } finally {
      setIsAnalyzing(false);
      isProcessingScanRef.current = false;
    }
  }, [pendingPhotoCapture, photoCaptures, photoReviewUri, photoStep, resetScanState, runPhotoAnalysis, variant]);

  // ── Instant photo mode: no shutter. Read live frames until a product is in view. ──

  const isInstantPhoto = scanMode === "photo" && photoCaptureStyle === "instant";
  const instantLoopActive =
    isInstantPhoto &&
    hasPermission === true &&
    screenFocused &&
    appActive &&
    !showResult &&
    !scanned &&
    !isAnalyzing &&
    !cartOpen &&
    instantStatus !== "paused";

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, []),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => setAppActive(next === "active"));
    return () => subscription.remove();
  }, []);

  /**
   * A package is in view: find its US record and run the barcode pipeline on it.
   * No match means no score — the pill asks for the barcode instead of guessing.
   */
  const runInstantMatch = useCallback(
    async (frame: InstantProductFrame, readyMatch?: PhotoMatch | null) => {
      const token = ++scanRunTokenRef.current;
      const label = instantReadingLabel(frame);
      isProcessingScanRef.current = true;
      setScanState("analyzing");
      setIsAnalyzing(true);
      setInstantNoMatch(null);
      setInstantStatus("searching");
      setScanGuidance(label);
      setAnalysisStageMessage("Finding it");
      animateDetectionPulse();

      let match: PhotoMatch | null = null;
      if (readyMatch !== undefined) {
        match = readyMatch; // on-device path: already searched
      } else {
        try {
          match = await findUsProductForPhoto(frame);
        } catch {
          match = null;
        }
      }
      // A barcode came into view meanwhile, or the screen went away.
      if (token !== scanRunTokenRef.current || !isMountedRef.current) return;

      if (!match?.best?.barcode) {
        isProcessingScanRef.current = false;
        setIsAnalyzing(false);
        setScanState("idle");
        setScanGuidance("");
        instantNoMatchRef.current = { name: frame.product_name, at: Date.now() };
        setInstantNoMatch({ name: label, reason: match ? "not_found" : "search_failed" });
        setInstantStatus("no_match");
        track("scan_failed", {
          method: "photo_match",
          reason: match ? "no_us_match" : "search_failed",
          from: variant,
        });
        return;
      }

      await runBarcodeAnalysisRef.current(match.best.barcode, {
        via: "photo",
        reading: frame,
        others: match.others,
      });
    },
    [animateDetectionPulse, variant],
  );

  const readInstantFrame = useCallback(async () => {
    if (isProcessingScanRef.current) return;
    let photo: { uri: string; base64?: string } | undefined;
    try {
      const shot = await cameraRef.current?.grabFrame();
      if (!shot?.uri) return;
      // A full-size frame is several MB of base64; a 768px one reads just as well and uploads fast.
      const { manipulateAsync, SaveFormat } = await import("expo-image-manipulator");
      const longEdgeIsWidth = (shot.width ?? 0) >= (shot.height ?? 0);
      photo = await manipulateAsync(
        shot.uri,
        [{ resize: longEdgeIsWidth ? { width: INSTANT_FRAME_MAX_EDGE } : { height: INSTANT_FRAME_MAX_EDGE } }],
        { compress: 0.6, format: SaveFormat.JPEG, base64: true },
      );
    } catch {
      return; // camera not ready yet — the next tick tries again
    }
    if (!photo?.base64 || !instantLoopActiveRef.current || isProcessingScanRef.current) return;

    const frame = await readInstantProductFrame(photo.base64);
    if (!instantLoopActiveRef.current || !isMountedRef.current || isProcessingScanRef.current) return;

    if (!frame.is_product) {
      // Product left the frame: back to looking.
      setInstantStatus((prev) => (prev === "no_match" ? "searching" : prev));
      setInstantNoMatch(null);
      instantNoMatchRef.current = null;
      instantIdleFramesRef.current += 1;
      if (instantIdleFramesRef.current >= INSTANT_IDLE_FRAME_LIMIT) setInstantStatus("paused");
      return;
    }
    instantIdleFramesRef.current = 0;

    const sameAs = (ref: { name: string; at: number } | null, windowMs: number) =>
      !!ref &&
      Date.now() - ref.at < windowMs &&
      nameMatchScore(ref.name, frame.product_name) >= INSTANT_SAME_PRODUCT_MIN;
    // Still pointing at the product we just showed, or one we just couldn't find.
    if (sameAs(instantLastScoredRef.current, INSTANT_RESCAN_COOLDOWN_MS)) return;
    if (sameAs(instantNoMatchRef.current, INSTANT_NO_MATCH_COOLDOWN_MS)) return;

    await runInstantMatch(frame);
  }, [runInstantMatch]);

  /**
   * iPhone: the package's words are read on the phone (free). Only when there
   * are enough words do they go to the AI, as text. A package held steady whose
   * words can't be read (glare, all logo) gets one photo read instead.
   */
  const readOnDeviceFrame = useCallback(async () => {
    if (isProcessingScanRef.current) return;
    const started = Date.now();
    const pkg = packageRef.current;
    const wantPhoto =
      !!pkg?.locked && !photoFallbackUsedRef.current && lowTextReadsRef.current >= LOW_TEXT_READS_BEFORE_PHOTO;

    const still = await cameraRef.current?.grabFrame();
    if (!still?.uri) return;
    const grabbedAt = Date.now();
    let text: Awaited<ReturnType<typeof readPackageText>> = null;
    try {
      text = await readPackageText(still.uri, { includeJpeg: wantPhoto, jpegMaxEdge: INSTANT_FRAME_MAX_EDGE });
    } catch {
      text = null;
    }
    if (!text || !instantLoopActiveRef.current || !isMountedRef.current || isProcessingScanRef.current) return;
    const readAt = Date.now();

    if (!hasEnoughPackageText(text.lines)) {
      if (packageRef.current?.locked) lowTextReadsRef.current += 1;
      if (wantPhoto && text.jpegBase64) {
        photoFallbackUsedRef.current = true;
        const frame = await readInstantProductFrame(text.jpegBase64);
        if (__DEV__) console.log(`[PhotoTiming] photo fallback: grab ${grabbedAt - started}ms, read ${readAt - grabbedAt}ms, AI ${Date.now() - readAt}ms`);
        if (!frame.is_product || !instantLoopActiveRef.current || isProcessingScanRef.current) return;
        await runInstantMatch(frame);
        return;
      }
      instantIdleFramesRef.current += 1;
      if (!packageRef.current && instantIdleFramesRef.current >= INSTANT_IDLE_FRAME_LIMIT) setInstantStatus("paused");
      return;
    }
    instantIdleFramesRef.current = 0;
    lowTextReadsRef.current = 0;

    const token = scanRunTokenRef.current;
    const result = await matchPackageText(text.lines);
    // A barcode came into view meanwhile, or the screen moved on.
    if (token !== scanRunTokenRef.current || !instantLoopActiveRef.current || !isMountedRef.current || isProcessingScanRef.current) {
      return;
    }
    if (__DEV__) {
      console.log(
        `[PhotoTiming] ${result.source}: grab ${grabbedAt - started}ms, read on phone ${readAt - grabbedAt}ms (${text.lines.length} lines), ` +
          `AI ${result.aiMs}ms, search ${result.searchMs}ms, total ${Date.now() - started}ms → ${result.reading.product_name || "no product"}`,
      );
    }
    if (result.source === "not_a_product") return;

    const frame = result.reading;
    const sameAs = (ref: { name: string; at: number } | null, windowMs: number) =>
      !!ref &&
      Date.now() - ref.at < windowMs &&
      nameMatchScore(ref.name, frame.product_name) >= INSTANT_SAME_PRODUCT_MIN;
    if (sameAs(instantLastScoredRef.current, INSTANT_RESCAN_COOLDOWN_MS)) return;
    if (sameAs(instantNoMatchRef.current, INSTANT_NO_MATCH_COOLDOWN_MS)) return;

    await runInstantMatch(frame, result.match);
  }, [runInstantMatch]);

  useEffect(() => {
    if (isInstantPhoto && !showResult && !cartOpen) return;
    packageRef.current = null;
    lowTextReadsRef.current = 0;
    photoFallbackUsedRef.current = false;
    setLockedPackage(null);
  }, [isInstantPhoto, showResult, cartOpen]);

  /**
   * Apple's detector reports the thing the camera is pointed at, every frame.
   * Held still and big enough → lock the brackets onto it and read it now.
   */
  const handlePackageInView = useCallback(
    (box: PackageBox | null) => {
      const screen = Dimensions.get("window");
      if (!box || box.width * box.height < screen.width * screen.height * PACKAGE_MIN_AREA) {
        if (packageRef.current) {
          packageRef.current = null;
          lowTextReadsRef.current = 0;
          photoFallbackUsedRef.current = false;
          setLockedPackage(null);
        }
        return;
      }
      const now = Date.now();
      const prev = packageRef.current;
      const shift = prev
        ? Math.hypot(box.x + box.width / 2 - (prev.box.x + prev.box.width / 2), box.y + box.height / 2 - (prev.box.y + prev.box.height / 2))
        : Infinity;
      if (!prev || shift > screen.width * PACKAGE_MAX_SHIFT) {
        // New package, or it moved: start the hold again.
        if (prev?.locked) setLockedPackage(null);
        packageRef.current = { box, steadySince: now, locked: false };
        lowTextReadsRef.current = 0;
        photoFallbackUsedRef.current = false;
        return;
      }
      packageRef.current = { ...prev, box };
      if (!prev.locked && now - prev.steadySince >= PACKAGE_STEADY_MS) {
        packageRef.current.locked = true;
        setLockedPackage(box);
        if (instantLoopActiveRef.current && !isProcessingScanRef.current) triggerHapticFeedback("light");
        wakeInstantLoopRef.current?.();
      }
    },
    [triggerHapticFeedback],
  );

  useEffect(() => {
    instantLoopActiveRef.current = instantLoopActive;
    if (!instantLoopActive) return;

    let cancelled = false;
    let running = false;
    let lastReadAt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(tick, ms);
    };
    async function tick() {
      if (cancelled || running) return;
      running = true;
      lastReadAt = Date.now();
      try {
        await (ON_DEVICE_PHOTO ? readOnDeviceFrame() : readInstantFrame());
      } finally {
        running = false;
      }
      if (cancelled) return;
      if (!ON_DEVICE_PHOTO) schedule(INSTANT_FRAME_INTERVAL_MS);
      // A locked package keeps being read back to back; otherwise look now and then.
      else schedule(packageRef.current?.locked ? ON_DEVICE_MIN_GAP_MS : ON_DEVICE_IDLE_INTERVAL_MS);
    }
    if (ON_DEVICE_PHOTO) {
      wakeInstantLoopRef.current = () => {
        if (cancelled || running) return;
        schedule(Math.max(0, ON_DEVICE_MIN_GAP_MS - (Date.now() - lastReadAt)));
      };
    }
    // Short settle so the first frame isn't taken mid-transition.
    schedule(ON_DEVICE_PHOTO ? 150 : 600);

    return () => {
      cancelled = true;
      instantLoopActiveRef.current = false;
      wakeInstantLoopRef.current = null;
      if (timer) clearTimeout(timer);
    };
  }, [instantLoopActive, readInstantFrame, readOnDeviceFrame]);

  const resumeInstantScan = useCallback(() => {
    resetPhotoWizard();
    setErrorType(null);
    setScanState("idle");
  }, [resetPhotoWizard]);

  const handleScanModeChange = (mode: ScanMode) => {
    if (isAnalyzing || mode === scanMode) return;
    setScanMode(mode);
    setScanned(false);
    setIsActivelyScanning(false);
    lastBarcodeCenterRef.current = null;
    resetPhotoWizard();
    setPhotoCaptureStyle(DEFAULT_PHOTO_CAPTURE_STYLE);
    setScanGuidance(
      mode === "photo" && DEFAULT_PHOTO_CAPTURE_STYLE === "wizard"
        ? "No barcode? Scan the package in 3 quick photos."
        : "",
    );
    if (scanningTimeoutRef.current) {
      clearTimeout(scanningTimeoutRef.current);
      scanningTimeoutRef.current = null;
    }
  };

  const openDetailFromSheet = useCallback(
    (pathname: "/recall-detail" | "/additive-detail" | "/ingredient-detail", params: Record<string, string>) => {
      const scanId = savedScanIdRef.current;
      if (variant === "onboarding" && currentScanResultRef.current) {
        resumeResultAfterAlternativeRef.current = {
          result: currentScanResultRef.current,
          alternatives: null,
          savedScanId: scanId,
          restoreFullScreen: true,
        };
      } else if (!scanId && currentScanResultRef.current) {
        setPendingScanResult(currentScanResultRef.current);
      }
      setScanDetailNavCover(true);
      router.push({
        pathname,
        params: {
          ...params,
          fromScanSheet: "1",
          ...(scanId ? { scanId } : {}),
          ...(variant === "onboarding" ? { fromOnboarding: "1" } : {}),
        },
      });
      setShowResult(false);
      resetScanState();
    },
    [variant, resetScanState],
  );

  const handleOpenRecallFromSheet = useCallback(
    (params: RecallRouteParams) => {
      openDetailFromSheet("/recall-detail", params);
    },
    [openDetailFromSheet],
  );

  const handleOpenAdditiveFromSheet = useCallback(
    (params: AdditiveRouteParams) => {
      openDetailFromSheet("/additive-detail", params);
    },
    [openDetailFromSheet],
  );

  const handleOpenIngredientFromSheet = useCallback(
    (params: IngredientRouteParams) => {
      openDetailFromSheet("/ingredient-detail", params);
    },
    [openDetailFromSheet],
  );

  useFocusEffect(
    useCallback(() => {
      setScanDetailNavCover(false);

      // Returning from an alternative's scan result — re-present the original
      // product so the back journey lands where the user came from.
      const resume = resumeResultAfterAlternativeRef.current;
      if (resume) {
        resumeResultAfterAlternativeRef.current = null;
        setSavedAlternatives(resume.alternatives);
        setSavedScanId(resume.savedScanId);
        savedScanIdRef.current = resume.savedScanId;
        if (resume.restoreFullScreen) {
          setCurrentScanResult(resume.result);
          markSheetFullScreen(true);
          const targetHeight =
            Number.isFinite(fullScreenHeight) && fullScreenHeight > 0 ? fullScreenHeight : FALLBACK_SHEET_HEIGHT;
          sheetHeightAnim.setValue(targetHeight);
          resultBackdropOpacity.setValue(1);
          resultSheetTranslateY.setValue(0);
          sheetEntrySettledRef.current = true;
          sheetInitialFullScreenRef.current = true;
          setShowResult(true);
        } else {
          presentScanResult(resume.result);
        }
        return () => {
          if (!showResultRef.current) {
            resetScanState();
          }
        };
      }

      // After a scan, `scanned` stays true until explicitly cleared. Navigating
      // away (recall detail, another tab) without handleDismiss leaves the
      // barcode handler disabled — reset when the camera should be live again.
      if (!showResultRef.current) {
        resetScanState();
      }

      return () => {
        if (!showResultRef.current) {
          resetScanState();
        }
      };
    }, [
      presentScanResult,
      resetScanState,
      fullScreenHeight,
      sheetHeightAnim,
      resultBackdropOpacity,
      resultSheetTranslateY,
      markSheetFullScreen,
    ]),
  );

  /**
   * "Not this product?" on a photo match: offer the next likely US products.
   * Picking one replaces the wrong scan (it's removed from history) with the
   * right one; "None of these" goes to barcode scanning.
   */
  const handleNotThisProduct = useCallback(() => {
    const reading = photoMatchReadingRef.current;
    if (!reading || photoMatchOthers.length === 0) return;
    const current = currentScanResultRef.current;
    const switchTo = async (pick: ProductInfo) => {
      track("photo_match_corrected", { from: variant });
      forgetRecentPackages();
      const wrongScanId = savedScanIdRef.current;
      // Its explanation may still be loading; when it lands, it must not be saved.
      rejectedRunTokenRef.current = scanRunTokenRef.current;
      const remaining = photoMatchOthers.filter((p) => p.barcode !== pick.barcode);
      setShowResult(false);
      setSavedScanId(null);
      savedScanIdRef.current = null;
      setSavedAlternatives(null);
      if (wrongScanId) {
        try {
          const { data } = await supabase.auth.getUser();
          if (data.user) await supabase.from("meal_scans").delete().eq("id", wrongScanId).eq("user_id", data.user.id);
        } catch {
          // The wrong scan stays in history; the right one is still saved below.
        }
      }
      await runBarcodeAnalysisRef.current(pick.barcode, { via: "photo", reading, others: remaining });
    };
    const label = (p: ProductInfo) => {
      const name = [p.brand, p.name].filter(Boolean).join(" ");
      return name.length > 60 ? `${name.slice(0, 57)}…` : name;
    };
    Alert.alert(
      "Which one is it?",
      current?.product_name ? `We matched it to ${current.product_name}.` : undefined,
      [
        ...photoMatchOthers.map((p) => ({ text: label(p), onPress: () => void switchTo(p) })),
        {
          text: "None of these, scan barcode",
          onPress: () => {
            track("photo_match_rejected", { from: variant });
            handleDismissRef.current?.();
            setScanMode("barcode");
            setPhotoCaptureStyle(DEFAULT_PHOTO_CAPTURE_STYLE);
            setScanGuidance("");
          },
        },
        { text: "Cancel", style: "cancel" },
      ],
    );
  }, [photoMatchOthers, variant]);

  const resetScanAfterDismiss = useCallback(() => {
    // A scan whose explanation is still loading finishes in the background (it
    // still saves) without reopening or changing anything on screen.
    scanRunTokenRef.current += 1;
    setShowResult(false);
    setPhotoMatchOthers([]);
    photoMatchReadingRef.current = null;
    setCurrentScanResult(null);
    setScanned(false);
    setSavedScanId(null);
    savedScanIdRef.current = null;
    setSavedAlternatives(null);
    setAlternativesLoading(false);
    setPersistError(null);
    setPersistRetrying(false);
    setIsAnalyzing(false);
    setIsActivelyScanning(false);
    markSheetFullScreen(false);
    sheetInitialFullScreenRef.current = false;
    resetPhotoWizard();
    setPhotoCaptureStyle(DEFAULT_PHOTO_CAPTURE_STYLE);
    // The cooldown runs from when the sheet closes, not from when it opened.
    if (instantLastScoredRef.current) instantLastScoredRef.current.at = Date.now();
    setScanState("idle");
    setDetectionQuality(0);
    setScanGuidance("");
    setErrorType(null);
    setAnalysisProgress(0);
    setAnalysisStageMessage("Analyzing photo");
    isProcessingScanRef.current = false;
    if (scanningTimeoutRef.current) {
      clearTimeout(scanningTimeoutRef.current);
      scanningTimeoutRef.current = null;
    }
    lastBarcodeCenterRef.current = null;
    alternativesRequestIdRef.current += 1;
    sheetEntrySettledRef.current = false;
    pendingAlternativesRef.current = null;
    pendingAlternativesLoadingRef.current = false;
    sheetHeightAnim.setValue(collapsedSheetHeightRef.current);
    resultBackdropOpacity.setValue(0);
    resultSheetTranslateY.setValue(64);
  }, [markSheetFullScreen, resetPhotoWizard, resultBackdropOpacity, resultSheetTranslateY, sheetHeightAnim]);

  const handleDismiss = useCallback(() => {
    if (showResultRef.current) {
      animateResultSheetOut(() => {
        resetScanAfterDismiss();
      });
      return;
    }
    resetScanAfterDismiss();
  }, [animateResultSheetOut, resetScanAfterDismiss]);

  const navigateToPostScanOnboardingFlow = useCallback(() => {
    track("first_scan_completed");
    const scan = currentScanResultRef.current;
    if (scan?.product_name && typeof scan.gut_score === "number") {
      void saveFirstScanSummary({
        name: scan.product_name,
        score: Math.round(scan.gut_score),
        imageUrl: scan.image_url ?? null,
      });
    }
    router.push("/try-free");
  }, [router]);

  const handleSkipOnboardingScan = useCallback(() => {
    if (variant !== "onboarding") return;
    track("first_scan_skipped", { from: "camera" });
    router.push("/try-free");
  }, [router, variant]);

  const handleContinue = () => {
    if (variant === "onboarding") {
      // Dismiss the modal first, then navigate after a short delay
      // so expo-router can push from the correct navigation context.
      setShowResult(false);
      setTimeout(() => {
        navigateToPostScanOnboardingFlow();
      }, 100);
    } else {
      handleDismiss();
    }
  };

  const handleDismissRef = useRef<(() => void) | null>(null);
  handleDismissRef.current = handleDismiss;

  const handleScanAgain = () => {
    handleDismiss();
  };

  const handleTripChipPress = useCallback(async () => {
    try {
      const Haptics = await import("expo-haptics");
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // Haptics are optional.
    }
    await startTrip("scanner");
  }, []);

  // The scanned product as the trip records it (same score the result shows).
  const tripOriginal = useMemo(() => {
    if (!currentScanResult) return null;
    const insight = getProductInsightFromScan(currentScanResult, null, profile);
    return {
      name: insight.productName || currentScanResult.product_name || currentScanResult.food_name,
      brand: insight.brandName || currentScanResult.manufacturer || null,
      barcode: currentScanResult.barcode ?? null,
      score: Number.isFinite(insight.gutsyScore) ? Math.round(insight.gutsyScore) : null,
      shortName: insight.brandName || insight.productName || "this",
    };
  }, [currentScanResult, profile]);

  // Read from the trip itself, so a swap made on the alternative's own page
  // shows here too, and re-scanning a swapped-out product reminds you.
  const tripSwap = useMemo(() => {
    if (!activeTrip || !tripOriginal) return null;
    const originalKey = tripItemKey(tripOriginal.barcode, tripOriginal.name);
    const item = activeTrip.items.find((i) => i.decision === "got" && i.swappedFrom?.key === originalKey);
    if (!item) return null;
    const gain = swapGain(item);
    const altShort = item.brand || item.name;
    return {
      originalKey,
      barcode: item.barcode,
      canUndo: canUndoSwap(originalKey),
      message: `Swapped: ${altShort} is in your cart instead of ${tripOriginal.shortName}${gain && gain > 0 ? ` · +${gain} pts` : ""}`,
    };
  }, [activeTrip, tripOriginal]);

  const handleTripSwap = useCallback(
    async (alt: ProductAlternative) => {
      if (!tripOriginal || !alt.barcode || tripDeciding) return;
      setTripDeciding(true);
      try {
        const score = Number.isFinite(alt.gutsyScore) ? Math.round(alt.gutsyScore) : null;
        await swapInTrip(
          {
            name: tripOriginal.name,
            brand: tripOriginal.brand,
            barcode: tripOriginal.barcode,
            score: tripOriginal.score,
          },
          { name: alt.productName, brand: alt.brandName || null, barcode: alt.barcode, score },
        );
      } catch (error) {
        console.warn("[trip] swap failed:", error);
      } finally {
        setTripDeciding(false);
      }
    },
    [tripOriginal, tripDeciding],
  );

  const handleTripSwapUndo = useCallback(async () => {
    if (!tripSwap) return;
    await undoSwap(tripSwap.originalKey);
  }, [tripSwap]);

  const alternativeSwap = useMemo(
    () =>
      shoppingOn && tripOriginal
        ? {
            original: {
              name: tripOriginal.name,
              brand: tripOriginal.brand,
              barcode: tripOriginal.barcode,
              score: tripOriginal.score,
            },
            scannedShortName: tripOriginal.shortName,
            swappedBarcode: tripSwap?.barcode ?? null,
            onSwap: (alt: ProductAlternative) => void handleTripSwap(alt),
            onUndo: tripSwap?.canUndo ? () => void handleTripSwapUndo() : undefined,
          }
        : undefined,
    [shoppingOn, tripOriginal, tripSwap, handleTripSwap, handleTripSwapUndo],
  );

  const handleTripDecision = useCallback(
    async (decision: TripDecision) => {
      const result = currentScanResultRef.current ?? currentScanResult;
      if (!result || tripDeciding) return;
      setTripDeciding(true);
      try {
        const insight = getProductInsightFromScan(result, null, profile);
        const score = Number.isFinite(insight.gutsyScore) ? Math.round(insight.gutsyScore) : null;
        await recordTripDecision(
          {
            name: insight.productName || result.product_name || result.food_name,
            brand: insight.brandName || result.manufacturer || null,
            barcode: result.barcode ?? null,
            score,
          },
          decision,
        );
        try {
          const Haptics = await import("expo-haptics");
          void Haptics.notificationAsync(
            decision === "got" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
          );
        } catch {
          // Haptics are optional.
        }
      } catch (error) {
        console.warn("[trip] failed to record decision:", error);
      } finally {
        setTripDeciding(false);
        // Straight back to the camera for the next product.
        handleDismiss();
      }
    },
    [currentScanResult, tripDeciding, profile, handleDismiss],
  );

  if (hasPermission === null) {
    return (
      <View style={[styles.container, styles.loadingContainer, { paddingTop: insets.top }]}>
        <ScannerStatusBar focused={screenFocused} setterRef={setStatusBarOverSheetRef} initialOverSheet={sheetFullScreenRef.current} />
        <Text style={styles.loadingMessage}>Loading camera...</Text>
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <View style={[styles.container, styles.loadingContainer, { paddingTop: insets.top }]}>
        <ScannerStatusBar focused={screenFocused} setterRef={setStatusBarOverSheetRef} initialOverSheet={sheetFullScreenRef.current} />
        <Text style={styles.loadingMessage}>No access to camera</Text>
        <TouchableOpacity style={styles.button} onPress={() => Linking.openSettings()}>
          <Text style={styles.buttonText}>Go to Settings</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScannerStatusBar focused={screenFocused} setterRef={setStatusBarOverSheetRef} initialOverSheet={sheetFullScreenRef.current} />
      {/* Full screen camera */}
      <ScanCamera
        ref={cameraRef}
        style={styles.fullCamera}
        active={screenFocused && appActive}
        torch={flashEnabled}
        onPackageInView={ON_DEVICE_PHOTO && isInstantPhoto && !cartOpen ? handlePackageInView : undefined}
        onBarcodeScanned={
          scanned ||
          isAnalyzing ||
          showResult ||
          cartOpen ||
          !(scanMode === "barcode" || (scanMode === "photo" && photoCaptureStyle === "instant"))
            ? undefined
            : handleBarCodeScanned
        }
      />

      {/* Top overlay with title and subtitle */}
      <View
        style={[
          styles.topOverlay,
          isCompactScreen ? styles.topOverlayCompact : undefined,
          isSmallScreen ? styles.topOverlayTight : undefined,
          { paddingTop: insets.top + rs(isSmallScreen ? 8 : 12) },
        ]}
      >
        <View
          style={[
            styles.titleContainer,
            isSmallScreen ? styles.titleContainerTight : undefined,
            scanMode === "photo" ? styles.titleContainerPhoto : undefined,
          ]}
        >
          <Text style={[styles.mainTitle, isSmallScreen ? styles.mainTitleTight : undefined]}>Scan a product</Text>
          <Text
            style={[
              styles.mainSubtitle,
              isSmallScreen ? styles.mainSubtitleTight : undefined,
              scanMode === "photo" ? styles.mainSubtitlePhoto : undefined,
            ]}
          >
            {scanState === "analyzing"
              ? "Analyzing product..."
              : scanState === "detecting"
                ? scanGuidance || "Barcode detected!"
                : scanMode === "barcode"
                  ? "Point camera at barcode to scan instantly"
                  : isInstantPhoto
                    ? "Point at any packaged food — it scans on its own"
                    : "No barcode? Scan the package in 3 quick photos"}
          </Text>
          {errorType && scanState === "error" ? (
            <Text style={styles.errorHintText}>
              {errorType === "network_error"
                ? "Network issue detected. Retry when connected."
                : errorType === "product_not_found"
                  ? "Product not found in our database."
                  : errorType === "ingredients_unavailable"
                    ? "Couldn't load the ingredients. Please try again."
                    : "Scan failed. Please retake once."}
            </Text>
          ) : null}

          {errorType === "product_not_found" && scanMode === "barcode" ? (
            <TouchableOpacity style={styles.photoModeSuggestion} onPress={() => switchToPhotoMode()} activeOpacity={0.85}>
              <Ionicons name="camera-outline" size={rp(18)} color={Colors.backgroundWhite} />
              <Text style={styles.photoModeSuggestionText}>
                {DEFAULT_PHOTO_CAPTURE_STYLE === "instant"
                  ? "Not in our database? Scan the package instead"
                  : "Not in our database? Scan label photos instead"}
              </Text>
              <Ionicons name="chevron-forward" size={rp(16)} color="rgba(255,255,255,0.85)" />
            </TouchableOpacity>
          ) : null}

          {/* Analysis progress */}
          {scanState === "analyzing" && scanMode === "photo" && !isInstantPhoto && (
            <View style={styles.progressContainer}>
              <Text style={styles.progressLabel}>Analysis Progress</Text>
              <Text style={styles.progressLabel}>{analysisStageMessage}</Text>
              <View style={styles.progressBar}>
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.max(0, Math.min(100, analysisProgress))}%`,
                    },
                  ]}
                />
              </View>
              <Text style={styles.progressText}>{analysisProgress}%</Text>
            </View>
          )}
        </View>

        {/* Mode toggle */}
        <View style={[styles.modeSwitch, isSmallScreen ? styles.modeSwitchTight : undefined]}>
          {(
            [
              { id: "barcode", label: "Barcode" },
              { id: "photo", label: "Photo" },
            ] as const
          ).map((mode) => {
            const active = scanMode === mode.id;
            return (
              <TouchableOpacity
                key={mode.id}
                style={[
                  styles.modeButton,
                  isSmallScreen ? styles.modeButtonTight : undefined,
                  active && styles.modeButtonActive,
                ]}
                onPress={() => handleScanModeChange(mode.id)}
                activeOpacity={0.85}
                disabled={isAnalyzing}
              >
                <Text style={[styles.modeButtonText, active && styles.modeButtonTextActive]}>{mode.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {variant === "app" && activeTrip === null ? (
          <TouchableOpacity
            style={styles.tripChip}
            onPress={() => void handleTripChipPress()}
            activeOpacity={0.85}
            disabled={isAnalyzing}
            accessibilityRole="button"
            accessibilityLabel="Start a shopping trip"
          >
            <Ionicons name="basket-outline" size={rp(16)} color={Colors.backgroundWhite} />
            <Text style={styles.tripChipText}>Start shopping trip</Text>
          </TouchableOpacity>
        ) : null}

        {variant === "onboarding" ? (
          <TouchableOpacity
            style={[styles.skipButton, isSmallScreen ? styles.skipButtonTight : undefined]}
            onPress={handleSkipOnboardingScan}
            activeOpacity={0.85}
          >
            <Text style={styles.skipButtonText}>Skip for now</Text>
          </TouchableOpacity>
        ) : null}

        {variant !== "onboarding" ? (
          <TouchableOpacity
            style={[styles.closeButton, { top: insets.top + rs(isSmallScreen ? 8 : 12) }]}
            onPress={() => {
              if (previousTab === "index") {
                router.push("/(tabs)");
              } else {
                router.back();
              }
            }}
          >
            <View style={styles.closeButtonBackground}>
              <Ionicons name="close" size={rp(24)} color={Colors.backgroundWhite} />
            </View>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Center scanning frame */}
      <View
        style={[
          styles.centerOverlay,
          scanMode === "barcode" ? styles.centerOverlayBarcode : styles.centerOverlayPhoto,
          scanMode === "barcode" ? { marginTop: frameMetrics.barcodeOffset } : { marginTop: frameMetrics.photoOffset },
        ]}
      >
        <Animated.View
          style={[
            scanMode === "barcode" ? styles.barcodeScanFrame : styles.scanFrame,
            isInstantPhoto && lockedPackage ? styles.frameHidden : undefined,
            scanMode === "barcode"
              ? { width: frameMetrics.barcodeWidth, height: frameMetrics.barcodeHeight }
              : { width: photoFrameDimensions.width, height: photoFrameDimensions.height },
          ]}
        >
          {(scanMode === "barcode" && isActivelyScanning && !showResult && !scanned && !isAnalyzing) ||
          (isInstantPhoto && !showResult && isAnalyzing) ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.scanLine,
                isInstantPhoto && isAnalyzing ? styles.scanLineLocked : undefined,
                { transform: [{ translateY: scanLineTranslate }] },
              ]}
            />
          ) : null}

          {/* Premium animated corners */}
          <Animated.View
            style={[
              styles.cornerOutline,
              styles.topLeftCorner,
              isInstantPhoto && isAnalyzing && styles.cornerLocked,
              scanState === "detecting" && {
                transform: [{ scale: detectionPulse }],
                borderColor:
                  detectionQuality > 0.7 ? Colors.success : detectionQuality > 0.4 ? Colors.warning : Colors.error,
                borderWidth: 4,
              },
            ]}
          />
          <Animated.View
            style={[
              styles.cornerOutline,
              styles.topRightCorner,
              isInstantPhoto && isAnalyzing && styles.cornerLocked,
              scanState === "detecting" && {
                transform: [{ scale: detectionPulse }],
                borderColor:
                  detectionQuality > 0.7 ? Colors.success : detectionQuality > 0.4 ? Colors.warning : Colors.error,
                borderWidth: 4,
              },
            ]}
          />
          <Animated.View
            style={[
              styles.cornerOutline,
              styles.bottomLeftCorner,
              isInstantPhoto && isAnalyzing && styles.cornerLocked,
              scanState === "detecting" && {
                transform: [{ scale: detectionPulse }],
                borderColor:
                  detectionQuality > 0.7 ? Colors.success : detectionQuality > 0.4 ? Colors.warning : Colors.error,
                borderWidth: 4,
              },
            ]}
          />
          <Animated.View
            style={[
              styles.cornerOutline,
              styles.bottomRightCorner,
              isInstantPhoto && isAnalyzing && styles.cornerLocked,
              scanState === "detecting" && {
                transform: [{ scale: detectionPulse }],
                borderColor:
                  detectionQuality > 0.7 ? Colors.success : detectionQuality > 0.4 ? Colors.warning : Colors.error,
                borderWidth: 4,
              },
            ]}
          />
        </Animated.View>

        {scanMode === "barcode" && (
          <View>
            <Text style={[styles.scanInstruction, isSmallScreen ? styles.scanInstructionTight : undefined]}>
              {scanGuidance || "Position barcode within the frame"}
            </Text>
            {isAnalyzing && (
              <View style={styles.lookupFeedbackCard}>
                <Text style={styles.lookupFeedbackText}>
                  {lookupPhase === "searching" && "Looking up product..."}
                  {lookupPhase === "off" && "Checking Open Food Facts..."}
                  {lookupPhase === "secondary" && "Trying other databases..."}
                  {lookupPhase === "notfound" && "Product not found"}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {isInstantPhoto && lockedPackage && !showResult ? <PackageLockBrackets box={lockedPackage} /> : null}

      {/* Instant photo mode — no shutter, just what the camera is doing */}
      {isInstantPhoto && !showResult ? (
        <View
          style={[
            styles.instantStatusArea,
            { paddingBottom: Math.max(insets.bottom, rs(16)) + rs(isSmallScreen ? 12 : 24) + cartBarLift },
          ]}
          pointerEvents="box-none"
        >
          {instantStatus === "paused" ? (
            <TouchableOpacity
              style={styles.instantPill}
              onPress={resumeInstantScan}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <Ionicons name="play" size={rf(16)} color={Colors.backgroundWhite} />
              <Text style={styles.instantPillText}>Scanning paused · Tap to resume</Text>
            </TouchableOpacity>
          ) : isAnalyzing ? (
            <View style={[styles.instantPill, styles.instantPillLocked]}>
              <Ionicons name="checkmark-circle" size={rf(16)} color={Colors.backgroundWhite} />
              <Text style={styles.instantPillText} numberOfLines={1}>
                {scanGuidance || "Product found"} · {analysisStageMessage}
              </Text>
            </View>
          ) : instantStatus === "no_match" && instantNoMatch ? (
            <TouchableOpacity
              style={styles.instantPill}
              onPress={() => handleScanModeChange("barcode")}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityHint="Switches to barcode scanning"
            >
              <Ionicons name="barcode-outline" size={rf(16)} color={Colors.backgroundWhite} />
              <Text style={styles.instantPillText} numberOfLines={2}>
                {instantNoMatch.reason === "search_failed"
                  ? "Couldn't search right now. Tap to scan the barcode instead."
                  : `Couldn't find ${instantNoMatch.name}. Tap to scan its barcode.`}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.instantPill}>
              <View style={styles.instantLiveDot} />
              <Text style={styles.instantPillText}>Point at the front of a package</Text>
            </View>
          )}
        </View>
      ) : null}

      {/* Photo wizard context — anchored above the capture button so tall frames never overlap it */}
      {scanMode === "photo" && !isInstantPhoto && !isAnalyzing && !photoReviewUri ? (
        <View
          style={[
            styles.photoWizardOverlay,
            isSmallScreen && styles.photoWizardOverlayTight,
            cartBarLift > 0 && { bottom: rs(isSmallScreen ? 116 : 132) + cartBarLift },
          ]}
        >
          <ProductPhotoWizard
            currentStep={photoStep}
            captures={photoCaptures}
            reviewUri={photoReviewUri}
            onSelectStep={handlePhotoStepSelect}
            onRetake={handlePhotoRetake}
            onBack={handlePhotoBack}
            onContinue={() => {
              void handlePhotoContinue();
            }}
          />
        </View>
      ) : null}

      {scanMode === "photo" && !isInstantPhoto && !photoReviewUri ? (
        <View
          style={[
            styles.captureContainer,
            isSmallScreen ? styles.captureContainerTight : undefined,
            cartBarLift > 0 && { bottom: rs(isSmallScreen ? 28 : 40) + cartBarLift },
          ]}
        >
          <CaptureButton onPress={handleCapturePhoto} disabled={isAnalyzing} />
        </View>
      ) : null}

      {/* Photo review panel — anchored at bottom so confirm button is always reachable */}
      {scanMode === "photo" && !isInstantPhoto && !!photoReviewUri && !isAnalyzing ? (
        <View style={[styles.reviewPanel, { paddingBottom: Math.max(insets.bottom, rs(16)) + rs(8) }]}>
          <Image source={{ uri: photoReviewUri }} style={styles.reviewPanelThumb} resizeMode="cover" />
          <View style={styles.reviewPanelBody}>
            <Text style={styles.reviewPanelHint}>
              {photoStep === 1 ? "Front of package" : photoStep === 2 ? "Ingredients list" : "Nutrition facts"}
            </Text>
            <View style={styles.reviewPanelBtns}>
              <Pressable style={styles.reviewRetakeBtn} onPress={handlePhotoRetake}>
                <Text style={styles.reviewRetakeBtnText}>Retake</Text>
              </Pressable>
              <Pressable
                style={styles.reviewContinueBtn}
                onPress={() => {
                  void handlePhotoContinue();
                }}
              >
                <Text style={styles.reviewContinueBtnText}>{photoStep === 3 ? "Analyze" : "Continue"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* The open trip. The tab bar is hidden here, so the camera draws the cart bar itself;
          the photo review panel needs the same spot. */}
      {shoppingOn && activeTrip && !photoReviewUri ? (
        <View style={[styles.cartBar, { bottom: Math.max(insets.bottom - 6, 14) }]} pointerEvents="box-none">
          <CartBar trip={activeTrip} from="scan" disabled={isAnalyzing} />
        </View>
      ) : null}

      {scanDetailNavCover ? <View style={styles.scanDetailNavCover} pointerEvents="none" /> : null}

      <Modal
        visible={showResult && !!currentScanResult}
        animationType="none"
        transparent
        statusBarTranslucent
        onRequestClose={variant === "onboarding" ? () => {} : handleDismiss}
      >
        <View style={styles.resultModalRoot}>
          <Animated.View style={[styles.resultBackdrop, { opacity: resultBackdropOpacity }]}>
            {variant === "onboarding" ? (
              <View style={StyleSheet.absoluteFill} />
            ) : (
              <Pressable style={StyleSheet.absoluteFill} onPress={handleDismiss} />
            )}
          </Animated.View>

          <Animated.View style={{ transform: [{ translateY: resultSheetTranslateY }] }}>
            {photoMatchOthers.length > 0 && !persistError ? (
              <TouchableOpacity
                style={styles.notThisProductButton}
                onPress={handleNotThisProduct}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityHint="Shows other products that match the photo"
              >
                <Ionicons name="swap-horizontal" size={rp(16)} color="#FFFFFF" />
                <Text style={styles.notThisProductText}>Not this product?</Text>
              </TouchableOpacity>
            ) : null}
            {persistError ? (
              <TouchableOpacity
                style={styles.persistErrorBanner}
                onPress={retryPersistScan}
                activeOpacity={persistRetrying ? 1 : 0.85}
                disabled={persistRetrying}
              >
                <Ionicons name={persistRetrying ? "sync-outline" : "cloud-offline-outline"} size={rp(18)} color="#FFFFFF" />
                <Text style={styles.persistErrorText}>{persistRetrying ? "Saving scan..." : persistError}</Text>
              </TouchableOpacity>
            ) : null}
            <Animated.View
              style={[
                styles.resultSheetWrap,
                {
                  height: sheetHeightAnim,
                  minHeight: MIN_VISIBLE_SHEET_HEIGHT,
                  borderTopLeftRadius: sheetTopRadius,
                  borderTopRightRadius: sheetTopRadius,
                },
              ]}
            >
              {currentScanResult && (
                <ScanResultSheet
                  variant="sheet"
                  result={currentScanResult}
                  profile={profile}
                  onDismiss={handleDismiss}
                  onContinue={handleContinue}
                  savedScanId={savedScanId}
                  onScanAgain={handleScanAgain}
                  fromOnboarding={variant === "onboarding"}
                  hookIngredient={hookIngredient}
                  savedAlternatives={savedAlternatives}
                  alternativesLoading={savedAlternatives === null || (alternativesLoading && savedAlternatives.length === 0)}
                  footerOverlayHeight={tripBarOverlayHeight}
                  peekHeight={collapsedSheetHeight}
                  sheetHeightAnim={sheetHeightAnim}
                  initialFullScreen={sheetInitialFullScreenRef.current}
                  onSheetStateChange={handleSheetStateChange}
                  onSheetDragStart={handleSheetDragStart}
                  onSheetDragEnd={handleSheetDragEnd}
                  onOpenRecall={handleOpenRecallFromSheet}
                  onOpenAdditive={handleOpenAdditiveFromSheet}
                  onOpenIngredient={handleOpenIngredientFromSheet}
                  alternativeSwap={alternativeSwap}
                  onWillNavigateToAlternative={() => {
                    if (!currentScanResult) return;
                    // Alternatives are deep in the expanded result: come back to
                    // the full page, not the small peek sheet.
                    resumeResultAfterAlternativeRef.current = {
                      result: currentScanResult,
                      alternatives: savedAlternatives,
                      savedScanId,
                      restoreFullScreen: true,
                    };
                  }}
                />
              )}
            </Animated.View>
          </Animated.View>

          {shoppingOn && activeTrip && currentScanResult ? (
            <TripDecisionBar
              cartCount={gotItems(activeTrip).length}
              bottomInset={insets.bottom}
              disabled={tripDeciding}
              onGot={() => void handleTripDecision("got")}
              onSkip={() => void handleTripDecision("skipped")}
              swapped={
                tripSwap
                  ? {
                      message: tripSwap.message,
                      onUndo: tripSwap.canUndo ? () => void handleTripSwapUndo() : undefined,
                      onNext: handleDismiss,
                    }
                  : undefined
              }
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  scanDetailNavCover: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: Colors.background,
    zIndex: 1000,
  },
  loadingContainer: {
    backgroundColor: "#000000", // Black background to match camera view
    justifyContent: "center",
    alignItems: "center",
  },
  fullCamera: {
    flex: 1,
  },
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: rs(20),
    alignItems: "center",
    zIndex: 5,
  },
  topOverlayCompact: {
    paddingHorizontal: rs(16),
  },
  topOverlayTight: {
    paddingHorizontal: rs(12),
  },
  titleContainer: {
    alignItems: "center",
    marginBottom: rs(16),
    paddingHorizontal: rs(56),
    alignSelf: "stretch",
  },
  titleContainerTight: {
    marginBottom: rs(12),
    paddingHorizontal: rs(52),
  },
  titleContainerPhoto: {
    marginTop: rs(4),
  },
  mainTitle: {
    fontSize: rf(24),
    fontWeight: "600",
    color: Colors.backgroundWhite,
    textAlign: "center",
  },
  mainTitleTight: {
    fontSize: rf(21),
    lineHeight: rf(26),
  },
  mainSubtitle: {
    fontSize: rf(14),
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    marginTop: rs(4),
  },
  mainSubtitleTight: {
    fontSize: rf(13),
    lineHeight: rf(18),
  },
  mainSubtitlePhoto: {
    marginTop: rs(6),
    lineHeight: rf(20),
    maxWidth: rs(280),
  },
  errorHintText: {
    marginTop: rs(6),
    fontSize: rf(12),
    color: "#FFD6D6",
    textAlign: "center",
    paddingHorizontal: rs(8),
  },
  photoModeSuggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    marginTop: rs(12),
    paddingVertical: rs(10),
    paddingHorizontal: rs(14),
    borderRadius: rs(14),
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    alignSelf: "stretch",
  },
  photoModeSuggestionText: {
    flex: 1,
    fontSize: rf(13),
    fontWeight: "600",
    color: Colors.backgroundWhite,
    lineHeight: rf(18),
  },
  modeSwitch: {
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.3)",
    padding: rp(3),
    borderRadius: rs(22),
  },
  modeSwitchTight: {
    padding: rp(2),
  },
  tripChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(6),
    marginTop: rs(10),
    paddingHorizontal: rs(14),
    paddingVertical: rs(8),
    borderRadius: rp(999),
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  tripChipText: {
    fontFamily: "Manrope_700Bold",
    fontSize: rf(13),
    color: Colors.backgroundWhite,
  },
  modeButton: {
    minWidth: rs(92),
    paddingVertical: rs(10),
    paddingHorizontal: rs(16),
    borderRadius: rs(18),
    alignItems: "center",
    justifyContent: "center",
  },
  modeButtonTight: {
    minWidth: rs(78),
    paddingVertical: rs(8),
    paddingHorizontal: rs(12),
  },
  modeButtonActive: {
    backgroundColor: Colors.backgroundWhite,
  },
  modeButtonText: {
    fontSize: rf(14),
    fontWeight: "600",
    color: "rgba(255,255,255,0.8)",
  },
  modeButtonTextActive: {
    color: Colors.text,
  },
  skipButton: {
    marginTop: rs(12),
    paddingHorizontal: rs(18),
    paddingVertical: rs(8),
    borderRadius: rs(18),
    backgroundColor: "rgba(0, 0, 0, 0.25)",
    alignSelf: "center",
  },
  skipButtonTight: {
    marginTop: rs(8),
    paddingHorizontal: rs(14),
    paddingVertical: rs(6),
  },
  skipButtonText: {
    fontSize: rf(14),
    fontWeight: "600",
    color: Colors.backgroundWhite,
  },
  closeButton: {
    position: "absolute",
    right: rs(20),
    padding: rs(8),
  },
  closeButtonBackground: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  centerOverlay: {
    position: "absolute",
    top: "50%",
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  centerOverlayPhoto: {},
  centerOverlayBarcode: {},
  scanFrame: {
    position: "relative",
    borderRadius: rs(16),
  },
  barcodeScanFrame: {
    position: "relative",
    borderRadius: rs(16),
  },
  scanLine: {
    position: "absolute",
    left: "5%",
    right: "5%",
    height: rp(2),
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    shadowColor: "#FFFFFF",
    shadowOpacity: 0.8,
    shadowRadius: rp(8),
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  scanLineLocked: {
    backgroundColor: Colors.success,
    shadowColor: Colors.success,
  },
  frameHidden: {
    opacity: 0,
  },
  cornerLocked: {
    borderColor: Colors.success,
    borderWidth: 4,
  },
  cornerOutline: {
    position: "absolute",
    width: rs(24),
    height: rs(24),
    borderColor: "rgba(255, 255, 255, 0.9)",
    borderWidth: 3,
  },
  topLeftCorner: {
    top: rp(-1),
    left: rp(-1),
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: rp(12),
  },
  topRightCorner: {
    top: rp(-1),
    right: rp(-1),
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: rp(12),
  },
  bottomLeftCorner: {
    bottom: rp(-1),
    left: rp(-1),
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: rp(12),
  },
  bottomRightCorner: {
    bottom: rp(-1),
    right: rp(-1),
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: rp(12),
  },
  scanInstruction: {
    fontSize: rf(16),
    color: Colors.backgroundWhite,
    marginTop: rs(24),
    textAlign: "center",
  },
  scanInstructionTight: {
    fontSize: rf(14),
    marginTop: rs(16),
    paddingHorizontal: rs(16),
  },
  // Premium UI styles
  qualityIndicatorContainer: {
    marginTop: rp(12),
    alignItems: "center",
  },
  qualityLabel: {
    fontSize: rf(12),
    color: "rgba(255,255,255,0.8)",
    marginBottom: rs(4),
    textTransform: "uppercase",
    letterSpacing: rp(1),
  },
  qualityBar: {
    width: rs(200),
    height: rp(4),
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: rp(2),
    overflow: "hidden",
  },
  qualityFill: {
    height: "100%",
    borderRadius: rp(2),
  },
  progressContainer: {
    marginTop: rp(12),
    alignItems: "center",
  },
  progressLabel: {
    fontSize: rf(12),
    color: "rgba(255,255,255,0.8)",
    marginBottom: rs(4),
    textTransform: "uppercase",
    letterSpacing: rp(1),
  },
  progressBar: {
    width: rs(200),
    height: rp(6),
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: rp(3),
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: Colors.success,
    borderRadius: rp(3),
  },
  progressText: {
    fontSize: rf(12),
    color: Colors.backgroundWhite,
    marginTop: rs(4),
    fontWeight: "600",
  },
  photoGuidanceCard: {
    marginTop: rs(16),
    backgroundColor: "rgba(0,0,0,0.45)",
    borderColor: "rgba(255,255,255,0.2)",
    borderWidth: 1,
    borderRadius: rs(12),
    paddingHorizontal: rs(14),
    paddingVertical: rs(10),
    maxWidth: rs(320),
    width: "90%",
    alignSelf: "center",
  },
  photoGuidanceCardTight: {
    paddingHorizontal: rs(12),
    paddingVertical: rs(8),
    width: "100%",
  },
  lookupFeedbackCard: {
    marginTop: rp(12),
    backgroundColor: "rgba(0,0,0,0.6)",
    borderColor: "rgba(255,255,255,0.3)",
    borderWidth: 1,
    borderRadius: rp(8),
    paddingHorizontal: rp(12),
    paddingVertical: rp(8),
    alignItems: "center",
  },
  lookupFeedbackText: {
    fontSize: rf(13),
    color: "rgba(255,255,255,0.9)",
    fontWeight: "500",
    textAlign: "center",
  },
  photoGuidanceTitle: {
    color: Colors.backgroundWhite,
    fontSize: rf(12),
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: rp(0.8),
    marginBottom: rs(4),
  },
  photoGuidanceText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: rf(13),
    lineHeight: rf(18),
    textAlign: "center",
  },
  photoGuidanceTextTight: {
    fontSize: rf(12),
    lineHeight: rf(16),
  },
  reviewPanel: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
    paddingHorizontal: rs(20),
    paddingTop: rs(16),
    backgroundColor: "rgba(0,0,0,0.88)",
    borderTopLeftRadius: rs(20),
    borderTopRightRadius: rs(20),
  },
  reviewPanelThumb: {
    width: rs(72),
    height: rs(72),
    borderRadius: rs(10),
    backgroundColor: "rgba(255,255,255,0.1)",
    flexShrink: 0,
  },
  reviewPanelBody: {
    flex: 1,
    gap: rs(10),
  },
  reviewPanelHint: {
    fontSize: rf(13),
    color: "rgba(255,255,255,0.7)",
    fontWeight: "500",
  },
  reviewPanelBtns: {
    flexDirection: "row",
    gap: rs(10),
  },
  reviewRetakeBtn: {
    paddingHorizontal: rs(16),
    paddingVertical: rs(10),
    borderRadius: rs(20),
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  reviewRetakeBtnText: {
    color: Colors.backgroundWhite,
    fontWeight: "600",
    fontSize: rf(14),
  },
  reviewContinueBtn: {
    flex: 1,
    paddingHorizontal: rs(16),
    paddingVertical: rs(10),
    borderRadius: rs(20),
    backgroundColor: Colors.backgroundWhite,
    alignItems: "center",
  },
  reviewContinueBtnText: {
    color: Colors.text,
    fontWeight: "700",
    fontSize: rf(14),
  },
  captureContainer: {
    position: "absolute",
    bottom: rs(40),
    left: 0,
    right: 0,
    alignItems: "center",
  },
  captureContainerTight: {
    bottom: rs(28),
  },
  photoWizardOverlay: {
    position: "absolute",
    // 40px (captureContainer bottom) + 72px (button) + 20px gap
    bottom: rs(132),
    left: 0,
    right: 0,
    alignItems: "center",
  },
  photoWizardOverlayTight: {
    // 28px (tight bottom) + 72px (button) + 16px gap
    bottom: rs(116),
  },
  cartBar: {
    position: "absolute",
    left: rs(16),
    right: rs(16),
    zIndex: 5,
  },
  instantStatusArea: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: rs(20),
    gap: rs(10),
  },
  instantPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    maxWidth: "100%",
    minHeight: rs(44),
    paddingHorizontal: rs(18),
    paddingVertical: rs(10),
    borderRadius: rs(22),
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  instantPillLocked: {
    backgroundColor: Colors.success,
  },
  instantPillText: {
    flexShrink: 1,
    fontSize: rf(14),
    fontWeight: "600",
    color: Colors.backgroundWhite,
    textAlign: "center",
  },
  instantLiveDot: {
    width: rs(8),
    height: rs(8),
    borderRadius: rs(4),
    backgroundColor: Colors.success,
  },
  instantFallbackLink: {
    paddingVertical: rs(6),
    paddingHorizontal: rs(12),
  },
  instantFallbackText: {
    fontSize: rf(13),
    fontWeight: "600",
    color: "rgba(255, 255, 255, 0.9)",
    textDecorationLine: "underline",
  },
  message: {
    fontSize: rf(16),
    color: Colors.text,
    textAlign: "center",
    margin: rs(20),
  },
  loadingMessage: {
    fontSize: rf(16),
    color: "#FFFFFF", // White text for black background
    textAlign: "center",
    margin: rs(20),
  },
  button: {
    backgroundColor: Colors.primary,
    paddingHorizontal: rs(20),
    paddingVertical: rs(12),
    borderRadius: rs(8),
    margin: rs(20),
  },
  buttonText: {
    color: "white",
    fontSize: rf(16),
    fontWeight: "500",
    textAlign: "center",
  },
  resultModalRoot: {
    flex: 1,
    justifyContent: "flex-end",
  },
  resultBackdrop: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  resultSheetWrap: {
    overflow: "hidden",
    backgroundColor: Colors.background,
  },
  mealConfirmationWrap: {
    height: "88%",
    maxHeight: "88%",
  },
  sheetDragHandleZone: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: rs(14),
    paddingBottom: rs(12),
    minHeight: rs(38),
    backgroundColor: Colors.background,
  },
  sheetDragHandle: {
    width: rs(52),
    height: rp(6),
    borderRadius: rp(999),
    backgroundColor: Colors.border,
  },
  notThisProductButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: rs(6),
    marginBottom: rs(8),
    paddingVertical: rs(8),
    paddingHorizontal: rs(14),
    borderRadius: rs(999),
    backgroundColor: "rgba(20, 20, 20, 0.78)",
  },
  notThisProductText: {
    color: "#FFFFFF",
    fontSize: rf(13),
    fontWeight: "600",
  },
  persistErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    marginHorizontal: rs(16),
    marginBottom: rs(8),
    paddingVertical: rs(10),
    paddingHorizontal: rs(14),
    borderRadius: rs(12),
    backgroundColor: "rgba(180, 50, 40, 0.92)",
  },
  persistErrorText: {
    color: "#FFFFFF",
    fontSize: rf(13),
    fontWeight: "600",
  },
});

export default function ScanScreen() {
  const { previousTab, barcode } = useLocalSearchParams<{ previousTab?: string; barcode?: string }>();
  return <ScanScreenContent variant="app" previousTab={previousTab ?? "index"} barcode={barcode} />;
}
