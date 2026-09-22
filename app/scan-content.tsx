import {
  CapturedPhoto,
  getPhotoFrameDimensions,
  ProductPhotoWizard,
} from "@/components/scan/ProductPhotoWizard";
import { CaptureButton } from "@/components/scan/CaptureButton";
import type { AdditiveRouteParams } from "@/components/scan-result/AtAGlanceCard";
import type { IngredientRouteParams } from "@/components/scan-result/IngredientAnalysisCard";
import type { RecallRouteParams } from "@/components/scan-result/ProductInfoCard";
import { Colors } from "@/constants/theme";
import { analyzeScan, ProductNotFoundError } from "@/lib/analyze-scan";
import { rf, rs, useBreakpoint } from "@/lib/hooks/use-responsive";
import { getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { loadAlternativesForScanResult } from "@/lib/alternatives-loader";
import { prefetchBarcodeScan } from "@/lib/discover-scan-prefetch";
import { isNetworkRequestFailure } from "@/lib/network-errors";
import { persistMealScan } from "@/lib/persist-meal-scan";
import type { AlternativeProduct } from "@/lib/product-alternatives";
import { warmUpConnections } from "@/lib/product-lookup";
import { getPendingScanResult, setPendingScanResult } from "@/lib/scan-result-store";
import { supabase } from "@/lib/supabase";
import type { PhotoWizardStep, ScanResult } from "@/types/scan";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, CameraView } from "expo-camera";
import { useFocusEffect } from "expo-router";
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
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScanResultSheet } from "@/components/scan-result/ScanResultSheet";

type ScanMode = "barcode" | "photo";
type ScanState = "idle" | "detecting" | "analyzing" | "processing" | "complete" | "error";
type ErrorType = "camera_permission" | "product_not_found" | "network_error" | "analysis_error" | "barcode_damaged" | "multiple_items";

interface ScanScreenContentProps {
  variant: "app" | "onboarding";
  previousTab?: string;
  barcode?: string;
  /** Ad/marketing hook ingredient to surface first on the scan result. */
  hookIngredient?: string;
}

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
const MIN_VISIBLE_SHEET_HEIGHT = 200;

export function ScanScreenContent({ variant, previousTab, barcode, hookIngredient }: ScanScreenContentProps) {
  const queryClient = useQueryClient();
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
  const [lookupPhase, setLookupPhase] = useState<'searching' | 'off' | 'secondary' | 'notfound'>('searching');
  const flashEnabled = false;
  const [showResult, setShowResult] = useState(false);
  const [scanDetailNavCover, setScanDetailNavCover] = useState(false);
  const [currentScanResult, setCurrentScanResult] = useState<ScanResult | null>(null);
  const [profile, setProfile] = useState<OnboardingProfile | null>(null);
  const [savedScanId, setSavedScanId] = useState<string | null>(null);
  const [savedAlternatives, setSavedAlternatives] = useState<AlternativeProduct[] | null>(null);
  const [alternativesLoading, setAlternativesLoading] = useState(false);
  const [persistError, setPersistError] = useState<string | null>(null);
  const [persistRetrying, setPersistRetrying] = useState(false);
  const [photoStep, setPhotoStep] = useState<PhotoWizardStep>(1);
  const [photoCaptures, setPhotoCaptures] = useState<Partial<Record<"front" | "ingredients" | "nutrition", CapturedPhoto>>>({});
  const [photoReviewUri, setPhotoReviewUri] = useState<string | undefined>(undefined);
  const [pendingPhotoCapture, setPendingPhotoCapture] = useState<CapturedPhoto | undefined>(undefined);
  
  const breakpoint = useBreakpoint();
  const isSmallScreen = breakpoint === "small";
  const isCompactScreen = breakpoint === "small" || breakpoint === "medium";

  const cameraRef = useRef<CameraView>(null);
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
  const activePersistRef = useRef<Promise<string | null> | null>(null);
  const pendingPersistRef = useRef<{ result: ScanResult; alternatives?: AlternativeProduct[] } | null>(null);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = Dimensions.get("window");
  const safeWindowHeight = Number.isFinite(windowHeight) && windowHeight > 0 ? windowHeight : FALLBACK_SHEET_HEIGHT;
  const collapsedSheetHeight = Math.max(200, safeWindowHeight * 0.25);
  const fullScreenHeight = Math.max(MIN_VISIBLE_SHEET_HEIGHT, safeWindowHeight);
  const sheetHeightAnim = useRef(new Animated.Value(collapsedSheetHeight)).current;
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

  const animateQualityIndicator = useCallback((quality: number) => {
    Animated.timing(qualityIndicator, {
      toValue: quality,
      duration: 300,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [qualityIndicator]);

  const getFrameCenter = useCallback((mode: ScanMode) => {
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
  }, [frameMetrics.barcodeHeight, frameMetrics.barcodeOffset, frameMetrics.barcodeWidth, frameMetrics.photoOffset, photoFrameDimensions.height, photoFrameDimensions.width]);

  // Helper functions
  const calculateDetectionQuality = useCallback((scanEvent: any): number => {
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
    
    return (sizeQuality * 0.6 + positionQuality * 0.4);
  }, [frameMetrics.barcodeHeight, frameMetrics.barcodeWidth, getFrameCenter]);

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
    setLookupPhase('searching');
    resetPhotoWizard();
    isProcessingScanRef.current = false;
    if (scanningTimeoutRef.current) {
      clearTimeout(scanningTimeoutRef.current);
      scanningTimeoutRef.current = null;
    }
    lastBarcodeCenterRef.current = null;
    lastPrefetchBarcodeRef.current = null;
  }, [resetPhotoWizard]);

  const switchToPhotoMode = useCallback(() => {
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
    setScanMode("photo");
  }, [resetPhotoWizard]);

  const showBarcodeNotFoundPrompt = useCallback(() => {
    setErrorType("product_not_found");
    setScanState("error");
    triggerHapticFeedback("error");
    Alert.alert(
      "Product Not Found",
      "This product isn't in our database yet. Scan the package front, ingredients, and nutrition label in Photo mode instead.",
      [
        { text: "Try Again", style: "cancel", onPress: () => resetScanState() },
        { text: "Use Photo Mode", onPress: () => switchToPhotoMode() },
      ],
    );
  }, [resetScanState, switchToPhotoMode, triggerHapticFeedback]);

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

  const persistScanResult = useCallback(async (
    result: ScanResult,
    alternatives?: AlternativeProduct[],
    options?: { forceCoreColumns?: boolean },
  ): Promise<string | null> => {
    if (activePersistRef.current) {
      if (alternatives !== undefined) {
        pendingPersistRef.current = { result, alternatives };
      }
      return activePersistRef.current;
    }

    const run = (async (): Promise<string | null> => {
      persistInFlightRef.current = true;
      try {
        const outcome = await persistMealScan({
          result,
          alternatives,
          existingScanId: savedScanIdRef.current,
          queryClient,
          forceCoreColumns: options?.forceCoreColumns,
        });

        if (outcome.ok && outcome.scanId) {
          savedScanIdRef.current = outcome.scanId;
          if (isMountedRef.current) {
            setSavedScanId(outcome.scanId);
            setPersistError(null);
            setPersistRetrying(false);
          }
          return outcome.scanId;
        }

        const message =
          outcome.code === "PGRST204" ||
          outcome.error?.includes("Could not find the")
            ? "Scan save failed (database update pending). Tap to retry."
            : outcome.error ?? "Scan couldn't be saved";
        if (isMountedRef.current) setPersistError(message);
        return savedScanIdRef.current;
      } finally {
        persistInFlightRef.current = false;
        if (isMountedRef.current) setPersistRetrying(false);
        const pending = pendingPersistRef.current;
        pendingPersistRef.current = null;
        if (pending) {
          void persistScanResult(pending.result, pending.alternatives);
        }
      }
    })();

    activePersistRef.current = run;
    try {
      return await run;
    } finally {
      if (activePersistRef.current === run) {
        activePersistRef.current = null;
      }
    }
  }, [queryClient]);

  const retryPersistScan = useCallback(() => {
    const result = currentScanResultRef.current;
    if (!result || persistRetrying || persistInFlightRef.current) return;
    setPersistRetrying(true);
    void persistScanResult(result, savedAlternatives ?? undefined, {
      forceCoreColumns: true,
    });
  }, [persistScanResult, persistRetrying, savedAlternatives]);

  const loadAlternativesForResult = useCallback(async (result: ScanResult) => {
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

      if (sheetEntrySettledRef.current) {
        setSavedAlternatives(filtered);
        if (filtered.length > 0) {
          void persistScanResult(result, filtered);
        }
      } else {
        pendingAlternativesRef.current = filtered;
        if (filtered.length > 0) {
          void persistScanResult(result, filtered);
        }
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
  }, [flushPendingAlternatives, persistScanResult, profile]);

  const presentScanResult = useCallback((result: ScanResult) => {
    sheetEntrySettledRef.current = false;
    pendingAlternativesRef.current = null;
    pendingAlternativesLoadingRef.current = false;
    setCurrentScanResult(result);
    sheetFullScreenRef.current = false;
    sheetHeightAnim.setValue(collapsedSheetHeight);
    setShowResult(false);
    requestAnimationFrame(() => {
      setShowResult(true);
      requestAnimationFrame(() => {
        animateResultSheetIn();
      });
    });
  }, [animateResultSheetIn, collapsedSheetHeight, sheetHeightAnim]);

  // Ref write only — a state update here re-renders the whole camera screen
  // mid-drag and causes a visible hitch in the sheet spring animation.
  const handleSheetStateChange = useCallback((fullScreen: boolean) => {
    sheetFullScreenRef.current = fullScreen;
  }, []);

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
    const shouldAnimateScanLine = scanMode === "barcode" && isActivelyScanning && !scanned && !isAnalyzing && !showResult;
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
      ])
    );

    loopAnimation.start();

    return () => {
      loopAnimation.stop();
    };
  }, [scanMode, showResult, scanned, isAnalyzing, isActivelyScanning, scanLineProgress]);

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
      const total = points.reduce(
        (acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }),
        { x: 0, y: 0 }
      );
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
          ? (Number.isFinite(fullScreenHeight) && fullScreenHeight > 0 ? fullScreenHeight : FALLBACK_SHEET_HEIGHT)
          : collapsedSheetHeight;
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
        sheetFullScreenRef.current = true;
        const targetHeight = Number.isFinite(fullScreenHeight) && fullScreenHeight > 0 ? fullScreenHeight : FALLBACK_SHEET_HEIGHT;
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
  }, [fullScreenHeight, sheetHeightAnim]);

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

    const run = async () => {
      try {
        // Switch to barcode mode and immediately analyze the provided barcode.
        setScanMode("barcode");
        setScanned(true);
        setIsActivelyScanning(false);
        setIsAnalyzing(true);
        setScanState("analyzing");
        setAnalysisProgress(25);
        setLookupPhase("searching");

        prefetchBarcodeScan(barcode);

        const result = await analyzeScan(
          { scan_type: "barcode", barcode },
          profile,
          (quickResult) => {
            if (!isMountedRef.current) return;
            setAnalysisProgress(100);
            setLookupPhase("searching");
            setCurrentScanResult(quickResult);
          },
        );

        if (!isMountedRef.current) return;
        setAnalysisProgress(100);
        setScanState("complete");
        presentScanResult(result);
        void loadAlternativesForResult(result);
        await persistScanResult(result);
      } catch (err) {
        if (!isMountedRef.current) return;
        console.warn("[scan-auto] Barcode analysis failed:", err);
        if (err instanceof ProductNotFoundError) {
          showBarcodeNotFoundPrompt();
        } else if (isNetworkRequestFailure(err)) {
          setErrorType("network_error");
          setScanState("error");
          Alert.alert(
            "Connection Issue",
            "We couldn't reach the lookup service. Check your connection and try again.",
            [{ text: "OK", onPress: () => resetScanState() }],
          );
        } else {
          Alert.alert("Scan Error", "Unable to process this barcode. Please try again.");
        }
      } finally {
        if (isMountedRef.current) setIsAnalyzing(false);
      }
    };

    void run();
  }, [barcode, profile, analyzeScan, presentScanResult, loadAlternativesForResult, persistScanResult, showBarcodeNotFoundPrompt]);

  const handleBarCodeScanned = async (scanEvent: {
    type: string;
    data: string;
    bounds?: {
      origin?: { x: number; y: number };
      size?: { width: number; height: number };
    };
    cornerPoints?: { x: number; y: number }[];
  }) => {
    if (scanMode !== "barcode" || scanned || isAnalyzing || isProcessingScanRef.current) return;

    const barcodeData = scanEvent.data;
    if (lastPrefetchBarcodeRef.current !== barcodeData) {
      lastPrefetchBarcodeRef.current = barcodeData;
      prefetchBarcodeScan(barcodeData);
    }

    const beginBarcodeAnalysis = async (barcodeData: string) => {
      isProcessingScanRef.current = true;
      setIsActivelyScanning(false);
      setScanState("analyzing");
      triggerHapticFeedback("heavy");
      
      setScanned(true);
      setIsAnalyzing(true);
      setAnalysisProgress(25);
      setLookupPhase('searching'); // Immediate feedback

      prefetchBarcodeScan(barcodeData);
      
      try {
        const result = await analyzeScan(
          {
            scan_type: "barcode",
            barcode: barcodeData,
          },
          profile,
          (quickResult) => {
            if (!isMountedRef.current) return;
            setAnalysisProgress(100);
            setLookupPhase('searching');
            // Only update current result, don't present yet - wait for full analysis
            setCurrentScanResult(quickResult);
          }
        );

        if (!isMountedRef.current) return;
        setAnalysisProgress(100);
        setScanState("complete");
        triggerHapticFeedback("success");
        presentScanResult(result);
        void loadAlternativesForResult(result);
        await persistScanResult(result);
      } catch (error) {
        if (!isMountedRef.current) return;
        setLookupPhase('notfound');
        if (error instanceof ProductNotFoundError) {
          showBarcodeNotFoundPrompt();
        } else if (isNetworkRequestFailure(error)) {
          setErrorType("network_error");
          setScanState("error");
          triggerHapticFeedback("error");
          Alert.alert(
            "Connection Issue",
            "We couldn't reach the lookup service. Check your connection and try again.",
            [{ text: "OK", onPress: () => resetScanState() }]
          );
        } else {
          setErrorType("analysis_error");
          setScanState("error");
          triggerHapticFeedback("error");
          Alert.alert(
            "Scan Error",
            "Unable to process the scan. Please check the barcode and try again.",
            [{ text: "OK", onPress: () => resetScanState() }]
          );
        }
        setScanned(false);
        setIsActivelyScanning(false);
      } finally {
        if (isMountedRef.current) setIsAnalyzing(false);
        isProcessingScanRef.current = false;
      }
    };

    // Calculate detection quality based on barcode size and position
    const baseQuality = calculateDetectionQuality(scanEvent);

    const center = getScanCenterPoint(scanEvent);
    let movementAdjustedQuality = baseQuality;
    if (center && lastBarcodeCenterRef.current) {
      const dx = center.x - lastBarcodeCenterRef.current.x;
      const dy = center.y - lastBarcodeCenterRef.current.y;
      const movement = Math.sqrt(dx * dx + dy * dy);
      const movementFactor = movement <= BARCODE_MOVEMENT_TOLERANCE
        ? 1
        : Math.max(0.65, 1 - (movement - BARCODE_MOVEMENT_TOLERANCE) / 220);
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
      await beginBarcodeAnalysis(barcodeData);
    }
  };

  const handleCapturePhoto = async () => {
    if (scanMode !== "photo" || isAnalyzing || isProcessingScanRef.current || photoReviewUri) return;

    try {
      isProcessingScanRef.current = true;

      const photo = await cameraRef.current?.takePictureAsync({
        base64: true,
        quality: 0.65,
        exif: false,
      });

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

  const handlePhotoStepSelect = useCallback((step: PhotoWizardStep) => {
    if (step > photoStep || isAnalyzing) return;
    setPhotoStep(step);
    setPhotoReviewUri(undefined);
    setPendingPhotoCapture(undefined);
  }, [isAnalyzing, photoStep]);

  const uploadProductPhotoSet = useCallback(
    async (captures: Partial<Record<"front" | "ingredients" | "nutrition", CapturedPhoto>>) => {
      const [frontResult, ingredientsResult, nutritionResult] = await Promise.all([
        captures.front?.uri ? uploadCapturedPhotoToStorage(captures.front.uri, "front") : Promise.resolve(null),
        captures.ingredients?.uri ? uploadCapturedPhotoToStorage(captures.ingredients.uri, "ingredients") : Promise.resolve(null),
        captures.nutrition?.uri ? uploadCapturedPhotoToStorage(captures.nutrition.uri, "nutrition") : Promise.resolve(null),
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
      setErrorType(photoError.type);
      setScanState("error");
      Alert.alert(photoError.title, photoError.body, [{ text: "OK", onPress: () => resetScanState() }]);
      setScanned(false);
    } finally {
      setIsAnalyzing(false);
      isProcessingScanRef.current = false;
    }
  }, [
    pendingPhotoCapture,
    photoCaptures,
    photoReviewUri,
    photoStep,
    resetScanState,
    runPhotoAnalysis,
  ]);

  const handleScanModeChange = (mode: ScanMode) => {
    if (isAnalyzing || mode === scanMode) return;
    setScanMode(mode);
    setScanned(false);
    setIsActivelyScanning(false);
    lastBarcodeCenterRef.current = null;
    resetPhotoWizard();
    setScanGuidance(
      mode === "photo"
        ? "No barcode? Scan the package in 3 quick photos."
        : ""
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
          sheetFullScreenRef.current = true;
          const targetHeight = Number.isFinite(fullScreenHeight) && fullScreenHeight > 0 ? fullScreenHeight : FALLBACK_SHEET_HEIGHT;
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
    }, [presentScanResult, resetScanState, fullScreenHeight, sheetHeightAnim, resultBackdropOpacity, resultSheetTranslateY]),
  );

  const resetScanAfterDismiss = useCallback(() => {
    setShowResult(false);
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
    sheetFullScreenRef.current = false;
    sheetInitialFullScreenRef.current = false;
    resetPhotoWizard();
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
    sheetHeightAnim.setValue(collapsedSheetHeight);
    resultBackdropOpacity.setValue(0);
    resultSheetTranslateY.setValue(64);
  }, [collapsedSheetHeight, resetPhotoWizard, resultBackdropOpacity, resultSheetTranslateY, sheetHeightAnim]);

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
    router.push({ pathname: "/onboarding/personalize-intro", params: { scanned: "1" } });
  }, [router]);

  const handleSkipOnboardingScan = useCallback(() => {
    if (variant !== "onboarding") return;
    router.push({ pathname: "/onboarding/personalize-intro", params: { scanned: "0" } });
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

  const handleScanAgain = () => {
    handleDismiss();
  };

  
  if (hasPermission === null) {
    return (
      <View style={[styles.container, styles.loadingContainer, { paddingTop: insets.top }]}>
        <Text style={styles.loadingMessage}>Loading camera...</Text>
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <View style={[styles.container, styles.loadingContainer, { paddingTop: insets.top }]}>
        <Text style={styles.loadingMessage}>No access to camera</Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => Linking.openSettings()}
        >
          <Text style={styles.buttonText}>Go to Settings</Text>
        </TouchableOpacity>
      </View>
    );
  }

  
  return (
    <View style={styles.container}>
      {/* Full screen camera */}
      <CameraView
        ref={cameraRef}
        style={styles.fullCamera}
        barcodeScannerSettings={{
          barcodeTypes: ["qr", "ean13", "ean8", "upc_a", "upc_e", "code128", "code39"],
        }}
        onBarcodeScanned={
          scanned || isAnalyzing || showResult || scanMode !== "barcode"
            ? undefined
            : handleBarCodeScanned
        }
        enableTorch={flashEnabled}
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
                  : "No barcode? Scan the package in 3 quick photos"
            }
          </Text>
          {errorType && scanState === "error" ? (
            <Text style={styles.errorHintText}>
              {errorType === "network_error"
                ? "Network issue detected. Retry when connected."
                : errorType === "product_not_found"
                  ? "Product not found in our database."
                  : "Scan failed. Please retake once."}
            </Text>
          ) : null}

          {errorType === "product_not_found" && scanMode === "barcode" ? (
            <TouchableOpacity
              style={styles.photoModeSuggestion}
              onPress={switchToPhotoMode}
              activeOpacity={0.85}
            >
              <Ionicons name="camera-outline" size={18} color={Colors.backgroundWhite} />
              <Text style={styles.photoModeSuggestionText}>
                Not in our database? Scan label photos instead
              </Text>
              <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.85)" />
            </TouchableOpacity>
          ) : null}
          
          {/* Analysis progress */}
          {scanState === "analyzing" && scanMode === "photo" && (
            <View style={styles.progressContainer}>
              <Text style={styles.progressLabel}>Analysis Progress</Text>
              <Text style={styles.progressLabel}>{analysisStageMessage}</Text>
              <View style={styles.progressBar}>
                <Animated.View 
                  style={[
                    styles.progressFill, 
                    { 
                      width: `${Math.max(0, Math.min(100, analysisProgress))}%`
                    }
                  ]} 
                />
              </View>
              <Text style={styles.progressText}>{analysisProgress}%</Text>
            </View>
          )}
        </View>
        
        {/* Mode toggle */}
        <View style={[styles.modeSwitch, isSmallScreen ? styles.modeSwitchTight : undefined]}>
          {([
            { id: "barcode", label: "Barcode" },
            { id: "photo", label: "Photo" },
          ] as const).map((mode) => {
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
          <TouchableOpacity style={[styles.closeButton, { top: insets.top + rs(isSmallScreen ? 8 : 12) }]} onPress={() => {
            if (previousTab === "index") {
              router.push("/(tabs)");
            } else {
              router.back();
            }
          }}>
            <View style={styles.closeButtonBackground}>
              <Ionicons name="close" size={24} color={Colors.backgroundWhite} />
            </View>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Center scanning frame */}
      <View
        style={[
          styles.centerOverlay,
          scanMode === "barcode" ? styles.centerOverlayBarcode : styles.centerOverlayPhoto,
          scanMode === "barcode"
            ? { marginTop: frameMetrics.barcodeOffset }
            : { marginTop: frameMetrics.photoOffset },
        ]}
      >
        <Animated.View
          style={[
            scanMode === "barcode" ? styles.barcodeScanFrame : styles.scanFrame,
            scanMode === "barcode"
              ? { width: frameMetrics.barcodeWidth, height: frameMetrics.barcodeHeight }
              : { width: photoFrameDimensions.width, height: photoFrameDimensions.height },
          ]}
        >
          {scanMode === "barcode" && isActivelyScanning && !showResult && !scanned && !isAnalyzing ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.scanLine,
                { transform: [{ translateY: scanLineTranslate }] },
              ]}
            />
          ) : null}
          
          {/* Premium animated corners */}
          <Animated.View 
            style={[
              styles.cornerOutline, 
              styles.topLeftCorner,
              scanState === "detecting" && {
                transform: [{ scale: detectionPulse }],
                borderColor: detectionQuality > 0.7 ? Colors.success : 
                             detectionQuality > 0.4 ? Colors.warning : Colors.error,
                borderWidth: 4,
              }
            ]} 
          />
          <Animated.View 
            style={[
              styles.cornerOutline, 
              styles.topRightCorner,
              scanState === "detecting" && {
                transform: [{ scale: detectionPulse }],
                borderColor: detectionQuality > 0.7 ? Colors.success : 
                             detectionQuality > 0.4 ? Colors.warning : Colors.error,
                borderWidth: 4,
              }
            ]} 
          />
          <Animated.View 
            style={[
              styles.cornerOutline, 
              styles.bottomLeftCorner,
              scanState === "detecting" && {
                transform: [{ scale: detectionPulse }],
                borderColor: detectionQuality > 0.7 ? Colors.success : 
                             detectionQuality > 0.4 ? Colors.warning : Colors.error,
                borderWidth: 4,
              }
            ]} 
          />
          <Animated.View 
            style={[
              styles.cornerOutline, 
              styles.bottomRightCorner,
              scanState === "detecting" && {
                transform: [{ scale: detectionPulse }],
                borderColor: detectionQuality > 0.7 ? Colors.success : 
                             detectionQuality > 0.4 ? Colors.warning : Colors.error,
                borderWidth: 4,
              }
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
                  {lookupPhase === 'searching' && "Looking up product..."}
                  {lookupPhase === 'off' && "Checking Open Food Facts..."}
                  {lookupPhase === 'secondary' && "Trying other databases..."}
                  {lookupPhase === 'notfound' && "Product not found"}
                </Text>
              </View>
            )}
          </View>
        )}

      </View>

      {/* Photo wizard context — anchored above the capture button so tall frames never overlap it */}
      {scanMode === "photo" && !isAnalyzing && !photoReviewUri ? (
        <View style={[styles.photoWizardOverlay, isSmallScreen && styles.photoWizardOverlayTight]}>
          <ProductPhotoWizard
            currentStep={photoStep}
            captures={photoCaptures}
            reviewUri={photoReviewUri}
            onSelectStep={handlePhotoStepSelect}
            onRetake={handlePhotoRetake}
            onBack={handlePhotoBack}
            onContinue={() => { void handlePhotoContinue(); }}
          />
        </View>
      ) : null}

      {scanMode === "photo" && !photoReviewUri ? (
        <View style={[styles.captureContainer, isSmallScreen ? styles.captureContainerTight : undefined]}>
          <CaptureButton onPress={handleCapturePhoto} disabled={isAnalyzing} />
        </View>
      ) : null}

      {/* Photo review panel — anchored at bottom so confirm button is always reachable */}
      {scanMode === "photo" && !!photoReviewUri && !isAnalyzing ? (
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
                onPress={() => { void handlePhotoContinue(); }}
              >
                <Text style={styles.reviewContinueBtnText}>
                  {photoStep === 3 ? "Analyze" : "Continue"}
                </Text>
              </Pressable>
            </View>
          </View>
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
            {persistError ? (
              <TouchableOpacity
                style={styles.persistErrorBanner}
                onPress={retryPersistScan}
                activeOpacity={persistRetrying ? 1 : 0.85}
                disabled={persistRetrying}
              >
                <Ionicons
                  name={persistRetrying ? "sync-outline" : "cloud-offline-outline"}
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={styles.persistErrorText}>
                  {persistRetrying
                    ? "Saving scan..."
                    : persistError}
                </Text>
              </TouchableOpacity>
            ) : null}
            <Animated.View
              style={[styles.resultSheetWrap, { height: sheetHeightAnim, minHeight: MIN_VISIBLE_SHEET_HEIGHT }]}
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
                  alternativesLoading={alternativesLoading || savedAlternatives === null}
                  sheetHeightAnim={sheetHeightAnim}
                  initialFullScreen={sheetInitialFullScreenRef.current}
                  onSheetStateChange={handleSheetStateChange}
                  onSheetDragStart={handleSheetDragStart}
                  onSheetDragEnd={handleSheetDragEnd}
                  onOpenRecall={handleOpenRecallFromSheet}
                  onOpenAdditive={handleOpenAdditiveFromSheet}
                  onOpenIngredient={handleOpenIngredientFromSheet}
                  onWillNavigateToAlternative={() => {
                    if (!currentScanResult) return;
                    resumeResultAfterAlternativeRef.current = {
                      result: currentScanResult,
                      alternatives: savedAlternatives,
                      savedScanId,
                    };
                  }}
                />
              )}
            </Animated.View>
          </Animated.View>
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
    position: 'absolute',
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
    padding: 3,
    borderRadius: rs(22),
  },
  modeSwitchTight: {
    padding: 2,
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
  centerOverlayPhoto: {
  },
  centerOverlayBarcode: {
  },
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
    height: 2,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    shadowColor: "#FFFFFF",
    shadowOpacity: 0.8,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  cornerOutline: {
    position: "absolute",
    width: rs(24),
    height: rs(24),
    borderColor: "rgba(255, 255, 255, 0.9)",
    borderWidth: 3,
  },
  topLeftCorner: {
    top: -1,
    left: -1,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: 12,
  },
  topRightCorner: {
    top: -1,
    right: -1,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: 12,
  },
  bottomLeftCorner: {
    bottom: -1,
    left: -1,
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: 12,
  },
  bottomRightCorner: {
    bottom: -1,
    right: -1,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: 12,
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
    marginTop: 12,
    alignItems: "center",
  },
  qualityLabel: {
    fontSize: rf(12),
    color: "rgba(255,255,255,0.8)",
    marginBottom: rs(4),
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  qualityBar: {
    width: rs(200),
    height: 4,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 2,
    overflow: "hidden",
  },
  qualityFill: {
    height: "100%",
    borderRadius: 2,
  },
  progressContainer: {
    marginTop: 12,
    alignItems: "center",
  },
  progressLabel: {
    fontSize: rf(12),
    color: "rgba(255,255,255,0.8)",
    marginBottom: rs(4),
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  progressBar: {
    width: rs(200),
    height: 6,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: Colors.success,
    borderRadius: 3,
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
    marginTop: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderColor: "rgba(255,255,255,0.3)",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
    letterSpacing: 0.8,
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
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  resultSheetWrap: {
    borderTopLeftRadius: rs(28),
    borderTopRightRadius: rs(28),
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
    height: 6,
    borderRadius: 999,
    backgroundColor: Colors.border,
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
  return (
    <ScanScreenContent
      variant="app"
      previousTab={previousTab ?? "index"}
      barcode={barcode}
    />
  );
}
