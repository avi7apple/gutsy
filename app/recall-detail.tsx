import { HomeBrandReportCard } from "@/components/home/HomeBrandReportCard";
import { CheckBottleSheet } from "@/components/recall/CheckBottleSheet";
import { LotCheckCard } from "@/components/recall/LotCheckCard";
import { RecallHero } from "@/components/recall/RecallHero";
import {
  DifferentProductNote,
  RecallTimeline,
  SeverityCard,
  StatsRow,
  WhatToDoCard,
  WhereSoldCard,
} from "@/components/recall/RecallSections";
import { DesignIcon } from "@/components/scan-result/DesignIcons";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { rf, rs } from "@/lib/hooks/use-responsive";
import {
  FDA_RECALLS_PAGE,
  fetchBrandReportHistoryByFirmTerms,
  fetchRecallByNumber,
  type BrandReport,
  type RecallDetails,
} from "@/lib/product-recalls";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
import { compareProduct, plainHeadline, sameFirm, sentenceCase } from "@/lib/recall-detail-model";
import { findRecallPhotoForDetails } from "@/lib/recall-photos";
import { useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { openBrowserAsync, WebBrowserPresentationStyle } from "expo-web-browser";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

function parseDetailsParam(raw: string | string[] | undefined): RecallDetails | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as RecallDetails;
    // A just-reported recall can have no recall number yet; its details are still complete.
    return parsed && (parsed.recallNumber || parsed.reason || parsed.productDescription) ? parsed : null;
  } catch {
    return null;
  }
}

export default function RecallDetailScreen() {
  const hasPremiumAccess = usePremiumAccessGuard();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    recallNumber?: string;
    productName?: string;
    brandName?: string;
    productImageKey?: string;
    photoUrl?: string;
    /** The scanned product's own photo (scan result banner). */
    productImageUrl?: string;
    logoKey?: string;
    entityId?: string;
    details?: string;
    fromScanSheet?: string;
    scanId?: string;
    fromOnboarding?: string;
    /** "1" opens the lot check sheet straight away (story viewer's "Check my package"). */
    openCheck?: string;
  }>();

  const recallNumber = params.recallNumber ?? "";
  const productName = params.productName ?? "";
  const brandName = params.brandName ?? "";
  const fallbackDetails = useMemo(() => parseDetailsParam(params.details), [params.details]);

  const [details, setDetails] = useState<RecallDetails | null>(fallbackDetails);
  const [loading, setLoading] = useState(!fallbackDetails && !!recallNumber);
  const [otherRecalls, setOtherRecalls] = useState<BrandReport[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!recallNumber) return;

    let cancelled = false;
    setLoading(!fallbackDetails);

    fetchRecallByNumber(recallNumber).then((fetched) => {
      if (cancelled) return;
      setDetails(fetched ?? fallbackDetails);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [recallNumber, fallbackDetails]);

  useEffect(() => {
    if (!details?.firm) {
      setOtherRecalls([]);
      return;
    }

    let cancelled = false;
    fetchBrandReportHistoryByFirmTerms([details.firm]).then((reports) => {
      if (cancelled) return;
      // The firm search is loose and can return other companies; keep only this company's recalls.
      setOtherRecalls(
        reports
          .filter((r) => r.recallNumber !== recallNumber && sameFirm(r.firmName, details.firm))
          .slice(0, 10),
      );
    });

    return () => {
      cancelled = true;
    };
  }, [details?.firm, recallNumber]);

  const openFdaSource = async () => {
    await openBrowserAsync(details?.sourceUrl ?? FDA_RECALLS_PAGE, {
      presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
    });
  };

  const isActive = (details?.status ?? "").toLowerCase() === "ongoing";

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

  // A different recall (same screen, new params) must not inherit the previous one's open check sheet.
  // …nor show its photo while this one's is looked up.
  useEffect(() => {
    setChecking(false);
    setPhotoUrl(null);
  }, [recallNumber, params.details]);

  const different = useMemo(
    () =>
      details && productName
        ? compareProduct(productName, brandName, details.productDescription, details.firm) === "different"
        : false,
    [details, productName, brandName],
  );

  // Opened via "Check my package": show the lot check once the recall has loaded (active, same product only).
  const autoOpened = useRef(false);
  useEffect(() => {
    if (params.openCheck !== "1" || autoOpened.current || !details || !isActive || different) return;
    autoOpened.current = true;
    // Let the page finish sliding in first, then glide the sheet up: both moving at once feels jumpy.
    const timer = setTimeout(() => setChecking(true), 420);
    return () => {
      clearTimeout(timer);
      autoOpened.current = false;
    };
  }, [params.openCheck, details, isActive, different]);

  // Photo order: one already shown for this recall (story) → the scanned product's own photo
  // (only when it is the recalled product) → the recall-photo lookup (FDA label, OFF by UPC,
  // verified OFF name match), which is cached per recall.
  const scannedPhotoUrl = different ? "" : (params.productImageUrl ?? "");
  useEffect(() => {
    let cancelled = false;
    const known = params.photoUrl || scannedPhotoUrl;
    if (known) {
      setPhotoUrl(known);
      return;
    }
    if (!details) {
      setPhotoUrl(null);
      return;
    }
    void findRecallPhotoForDetails(details, brandName).then((url) => {
      if (!cancelled) setPhotoUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [details, brandName, params.photoUrl, scannedPhotoUrl]);

  const shareRecall = useCallback(async () => {
    if (!details) return;
    const label = (productName || details.productDescription).slice(0, 80);
    try {
      await Share.share({
        message: `Recall alert: ${label}. ${plainHeadline(details.reason)} Details: ${details.sourceUrl ?? FDA_RECALLS_PAGE}`,
      });
    } catch {
      // the user closed the share sheet
    }
  }, [details, productName]);

  if (!hasPremiumAccess) return null;

  const showCheck = Boolean(details) && isActive && !different;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <Pressable onPress={handleBack} style={styles.circle} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}>
          <DesignIcon name="back" color={ScanResultColors.textPrimary} size={20} />
        </Pressable>
        <Text style={styles.headerTitle}>{isActive ? "Recall" : "Past recall"}</Text>
        <Pressable
          onPress={shareRecall}
          style={[styles.circle, !details && styles.hidden]}
          disabled={!details}
          accessibilityRole="button"
          accessibilityLabel="Share this recall"
          hitSlop={8}
        >
          <DesignIcon name="share" color={ScanResultColors.textPrimary} size={19} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={ScanResultColors.primary} />
          <Text style={styles.centerText}>Loading recall details…</Text>
        </View>
      ) : !details ? (
        <View style={styles.centerWrap}>
          <DesignIcon name="alert" color={ScanResultColors.textMuted} size={40} />
          <Text style={styles.errorTitle}>Recall details unavailable</Text>
          <Text style={styles.centerText}>
            We could not load details for recall {recallNumber || "this product"}.
          </Text>
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + (showCheck ? 110 : 40) }]}
            showsVerticalScrollIndicator={false}
          >
            <RecallHero
              details={details}
              isActive={isActive}
              productName={different ? "" : productName}
              brandName={brandName}
              photoUrl={photoUrl}
            />

            {different ? (
              <DifferentProductNote
                productName={productName}
                recallLabel={sentenceCase(details.productDescription.split(/[;,]|\s-\s|net\s*w/i)[0]?.trim().slice(0, 50) || "another product")}
              />
            ) : null}

            {isActive && !different ? <LotCheckCard details={details} /> : null}
            {isActive ? <WhatToDoCard details={details} /> : null}
            {!isActive ? (
              <View style={styles.whatHappened}>
                <Text style={styles.sectionTitle}>What happened</Text>
                <Text style={styles.happenedLine}>{plainHeadline(details.reason)}</Text>
                {details.healthRiskSummary ? <Text style={styles.happenedBody}>{details.healthRiskSummary}</Text> : null}
              </View>
            ) : null}
            <SeverityCard details={details} />
            <WhereSoldCard details={details} />
            <StatsRow details={details} />
            <RecallTimeline details={details} isActive={isActive} />

            {otherRecalls.length > 0 ? (
              <View style={styles.brandSection}>
                <Text style={styles.sectionTitle}>More from {brandName || details.firm}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brandScroll}>
                  {otherRecalls.map((report) => (
                    <HomeBrandReportCard
                      key={report.recallNumber || report.id}
                      report={report}
                      locked={false}
                      onPress={() =>
                        router.push({ pathname: "/recall-detail", params: buildRecallDetailRouteParams(report) })
                      }
                    />
                  ))}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.source}>
              <Text style={styles.sourceText}>
                Source: FDA enforcement report{details.recallNumber ? ` · Recall ${details.recallNumber}` : ""}
              </Text>
              <Pressable onPress={openFdaSource} accessibilityRole="link" hitSlop={8} style={styles.sourceLinkWrap}>
                <Text style={styles.sourceLink}>View on FDA.gov</Text>
              </Pressable>
            </View>
          </ScrollView>

          {showCheck ? (
            <LinearGradient
              colors={["rgba(248,249,246,0)", ScanResultColors.background]}
              locations={[0, 0.4]}
              style={[styles.stickyBar, { paddingBottom: 14 + insets.bottom }]}
              pointerEvents="box-none"
            >
              <Pressable style={styles.stickyMain} onPress={() => setChecking(true)} accessibilityRole="button">
                <DesignIcon name="check" color="#FFFFFF" size={20} strokeWidth={2.4} />
                <Text style={styles.stickyText}>Check my product</Text>
              </Pressable>
              <Pressable style={styles.stickyShare} onPress={shareRecall} accessibilityRole="button" accessibilityLabel="Share this recall">
                <DesignIcon name="share" color={ScanResultColors.textPrimary} size={20} />
              </Pressable>
            </LinearGradient>
          ) : null}

          <CheckBottleSheet visible={checking} details={details} onClose={() => setChecking(false)} onOpenOfficial={openFdaSource} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ScanResultColors.background },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: rs(16), paddingBottom: rs(10), minHeight: 52 },
  headerTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(15), color: ScanResultColors.textPrimary },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E3E8E4", alignItems: "center", justifyContent: "center" },
  hidden: { opacity: 0 },
  centerWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: rs(24), gap: rs(12) },
  centerText: { fontFamily: "Manrope_400Regular", fontSize: rf(14), color: "#5F6E62", textAlign: "center" },
  errorTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(18), color: ScanResultColors.textPrimary, textAlign: "center" },
  content: { paddingHorizontal: rs(16), gap: rs(18), width: "100%", maxWidth: 640, alignSelf: "center" },
  sectionTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(17), letterSpacing: -0.2, color: ScanResultColors.textPrimary },
  whatHappened: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E8EDEA", borderRadius: rs(20), padding: rs(16), gap: rs(10) },
  happenedLine: { fontFamily: Fonts.cardTitle, fontSize: rf(15), lineHeight: rf(21), color: "#1A1A1A" },
  happenedBody: { fontFamily: "Manrope_400Regular", fontSize: rf(14), lineHeight: rf(20), color: "#2B2B2B" },
  brandSection: { gap: rs(10) },
  brandScroll: { gap: rs(12) },
  source: { alignItems: "center", gap: rs(4), paddingTop: rs(4) },
  sourceText: { fontFamily: "Manrope_400Regular", fontSize: rf(12), lineHeight: rf(18), color: "#5F6E62", textAlign: "center" },
  sourceLinkWrap: { minHeight: 44, justifyContent: "center" },
  sourceLink: { fontFamily: Fonts.cardTitle, fontSize: rf(13), color: ScanResultColors.primary, textDecorationLine: "underline" },
  stickyBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: rs(24), paddingHorizontal: rs(16), flexDirection: "row", gap: rs(10) },
  stickyMain: { flex: 1, height: rs(54), borderRadius: rs(27), backgroundColor: ScanResultColors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: rs(8) },
  stickyText: { fontFamily: Fonts.scoreNumber, fontSize: rf(16), color: "#FFFFFF" },
  stickyShare: { width: rs(54), height: rs(54), borderRadius: rs(27), backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E3E8E4", alignItems: "center", justifyContent: "center" },
});
