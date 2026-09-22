import { BorderRadius, Colors, Fonts, ScanResultColors, Shadows, Spacing } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { HomeBrandReportCard } from "@/components/home/HomeBrandReportCard";
import {
  FDA_RECALLS_PAGE,
  fetchBrandReportHistoryByFirmTerms,
  fetchRecallByNumber,
  type BrandReport,
  type RecallDetails,
} from "@/lib/product-recalls";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

function parseDetailsParam(raw: string | string[] | undefined): RecallDetails | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as RecallDetails;
    return parsed?.recallNumber ? parsed : null;
  } catch {
    return null;
  }
}

function DetailRow({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null;
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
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
    logoKey?: string;
    entityId?: string;
    details?: string;
    fromScanSheet?: string;
    scanId?: string;
    fromOnboarding?: string;
  }>();

  const recallNumber = params.recallNumber ?? "";
  const productName = params.productName ?? "";
  const brandName = params.brandName ?? "";
  const fallbackDetails = useMemo(() => parseDetailsParam(params.details), [params.details]);

  const [details, setDetails] = useState<RecallDetails | null>(fallbackDetails);
  const [loading, setLoading] = useState(!fallbackDetails && !!recallNumber);
  const [otherRecalls, setOtherRecalls] = useState<BrandReport[]>([]);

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
      setOtherRecalls(
        reports.filter((r) => r.recallNumber !== recallNumber).slice(0, 10),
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

  if (!hasPremiumAccess) return null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
          <Ionicons name="chevron-back" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isActive ? "Active Recall" : "Past Recall"}</Text>
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={ScanResultColors.primary} />
          <Text style={styles.loadingText}>Loading recall details…</Text>
        </View>
      ) : !details ? (
        <View style={styles.loadingWrap}>
          <Ionicons name="alert-circle-outline" size={40} color={ScanResultColors.textMuted} />
          <Text style={styles.errorTitle}>Recall details unavailable</Text>
          <Text style={styles.errorText}>
            We could not load details for recall {recallNumber || "this product"}.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxxl }]}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.alertBanner,
              !isActive && styles.alertBannerResolved,
            ]}
          >
            <Ionicons
              name={isActive ? "warning" : "shield-checkmark"}
              size={22}
              color={isActive ? ScanResultColors.riskRed : ScanResultColors.riskGreenDark}
            />
            <View style={styles.alertTextWrap}>
              <Text style={[styles.alertTitle, !isActive && styles.alertTitleResolved]}>
                {isActive ? "FDA recall in effect" : "Recall resolved — no longer active"}
              </Text>
              <View style={styles.badgeRow}>
                {details.classification ? (
                  <View style={styles.classBadge}>
                    <Text style={styles.classBadgeText}>{details.classification}</Text>
                  </View>
                ) : null}
                {details.status ? (
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusBadgeText}>{details.status}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          <View style={styles.card}>
            {productName ? (
              <Text style={styles.productName}>{productName}</Text>
            ) : null}
            {brandName ? <Text style={styles.brandName}>{brandName}</Text> : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Why it was recalled</Text>
            <Text style={styles.sectionBody}>{details.reason}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Health risk</Text>
            <Text style={styles.sectionBody}>{details.healthRiskSummary}</Text>
            <View style={styles.divider} />
            <Text style={styles.sectionSubtitle}>FDA classification</Text>
            <Text style={styles.sectionBody}>{details.classificationSummary}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Recall details</Text>
            <DetailRow label="Recall number" value={details.recallNumber} />
            <DetailRow label="Initiated" value={details.date} />
            <DetailRow label="Reported to FDA" value={details.reportDate} />
            <DetailRow label="Recalling firm" value={details.firm} />
            <DetailRow label="Distribution" value={details.distributionPattern} />
            <DetailRow label="Affected lots / codes" value={details.codeInfo} />
            <DetailRow label="Quantity recalled" value={details.productQuantity} />
            <DetailRow label="Type" value={details.voluntaryMandated} />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>What you should do</Text>
            <Text style={styles.sectionBody}>
              Do not consume this product if it matches the recalled lots or codes above. Check
              your package against the affected lot information, then discard it or return it to the
              place of purchase. If you have already consumed this product and feel unwell, contact
              a healthcare provider.
            </Text>
          </View>

          {otherRecalls.length > 0 ? (
            <View style={styles.brandSection}>
              <Text style={styles.sectionTitle}>More from {brandName || details.firm}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.brandScrollContent}
              >
                {otherRecalls.map((report) => (
                  <HomeBrandReportCard
                    key={report.recallNumber || report.id}
                    report={report}
                    locked={false}
                    onPress={() =>
                      router.push({
                        pathname: "/recall-detail",
                        params: buildRecallDetailRouteParams(report),
                      })
                    }
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}

          <View style={styles.sourceCard}>
            <Text style={styles.sourceTitle}>Official source</Text>
            <Text style={styles.sourceBody}>
              This information comes from the FDA Enforcement Report via openFDA. Search recall{" "}
              <Text style={styles.sourceRecallNumber}>{details.recallNumber}</Text> on FDA.gov for
              the official notice.
            </Text>
            <Pressable style={styles.sourceButton} onPress={openFdaSource}>
              <Ionicons name="open-outline" size={18} color="#FFFFFF" />
              <Text style={styles.sourceButtonText}>View official FDA recalls</Text>
            </Pressable>
          </View>
        </ScrollView>
      )}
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
  backButton: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(18),
    backgroundColor: Colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerTitle: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    color: Colors.text,
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.md,
  },
  loadingText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
  },
  errorTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(18),
    color: Colors.text,
    textAlign: "center",
  },
  errorText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: rf(21),
  },
  content: {
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.lg,
  },
  alertBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    backgroundColor: ScanResultColors.riskRedBg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: "#F5C4C4",
  },
  alertBannerResolved: {
    backgroundColor: ScanResultColors.riskGreenBg,
    borderColor: ScanResultColors.riskGreenDark,
  },
  alertTextWrap: { flex: 1 },
  alertTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: ScanResultColors.riskRedText,
    marginBottom: Spacing.sm,
  },
  alertTitleResolved: {
    color: ScanResultColors.riskGreenText,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  classBadge: {
    backgroundColor: ScanResultColors.riskRed,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  classBadgeText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: "#FFFFFF",
    fontWeight: "700",
  },
  statusBadge: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: "#F5C4C4",
  },
  statusBadgeText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: ScanResultColors.riskRedText,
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
  productName: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(17),
    color: Colors.text,
    lineHeight: rf(22),
  },
  brandName: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    marginTop: 4,
  },
  sectionTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(16),
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  sectionSubtitle: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    color: Colors.textMuted,
    marginBottom: Spacing.xs,
  },
  sectionBody: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(21),
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: Spacing.md,
  },
  detailRow: {
    marginBottom: Spacing.md,
  },
  detailLabel: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: Colors.textMuted,
    marginBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  detailValue: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.text,
    lineHeight: rf(20),
  },
  brandSection: {
    gap: Spacing.sm,
  },
  brandScrollContent: {
    gap: rs(12),
    paddingRight: Spacing.xxl,
  },
  sourceCard: {
    backgroundColor: ScanResultColors.neutralBg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginTop: Spacing.sm,
  },
  sourceTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(15),
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  sourceBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    lineHeight: rf(20),
    marginBottom: Spacing.lg,
  },
  sourceRecallNumber: {
    fontFamily: Fonts.smallLabel,
    fontWeight: "700",
    color: Colors.text,
  },
  sourceButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    backgroundColor: ScanResultColors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
  },
  sourceButtonText: {
    fontFamily: Fonts.button,
    fontSize: rf(15),
    color: "#FFFFFF",
  },
});
