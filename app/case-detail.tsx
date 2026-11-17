import { BorderRadius, Colors, Fonts, ScanResultColors, Shadows, Spacing } from "@/constants/theme";
import {
  getCategoryLabel,
  getNotableCaseById,
  type DiscoverNotableCase,
} from "@/lib/discover-notable-cases";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { openBrowserAsync, WebBrowserPresentationStyle } from "expo-web-browser";
import React, { useCallback, useMemo } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

function statusLabel(status: DiscoverNotableCase["status"]): string {
  switch (status) {
    case "ongoing":
      return "Ongoing";
    case "settled":
      return "Settled";
    case "resolved":
      return "Resolved";
  }
}

export default function CaseDetailScreen() {
  const hasPremiumAccess = usePremiumAccessGuard();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { caseId } = useLocalSearchParams<{ caseId?: string }>();

  const notableCase = useMemo(
    () => (caseId ? getNotableCaseById(caseId) : undefined),
    [caseId],
  );

  const openSource = async () => {
    if (!notableCase?.sourceUrl) return;
    await openBrowserAsync(notableCase.sourceUrl, {
      presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
    });
  };

  const handleBack = useCallback(() => {
    router.back();
  }, [router]);

  if (!hasPremiumAccess) return null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
          <Ionicons name="chevron-back" size={rp(22)} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notable Case</Text>
      </View>

      {!notableCase ? (
        <View style={styles.errorWrap}>
          <Ionicons name="alert-circle-outline" size={rp(40)} color={ScanResultColors.textMuted} />
          <Text style={styles.errorTitle}>Case details unavailable</Text>
          <Text style={styles.errorText}>
            We could not load details for this case.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxxl }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.banner}>
            <View style={styles.badgeRow}>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryBadgeText}>
                  {getCategoryLabel(notableCase.category)}
                </Text>
              </View>
              <View style={styles.statusBadge}>
                <Text style={styles.statusBadgeText}>{statusLabel(notableCase.status)}</Text>
              </View>
              <View style={styles.yearBadge}>
                <Text style={styles.yearBadgeText}>{notableCase.year}</Text>
              </View>
            </View>
            <Text style={styles.title}>{notableCase.title}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Summary</Text>
            <Text style={styles.sectionBody}>{notableCase.summary}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>What this means</Text>
            <Text style={styles.sectionBody}>{notableCase.whatItMeans}</Text>
          </View>

          <View style={styles.disclaimerCard}>
            <Text style={styles.disclaimerTitle}>Editorial note</Text>
            <Text style={styles.disclaimerBody}>
              This is a summarized overview for education — not legal advice. Details may have
              changed since publication. Always refer to the primary source for the full record.
            </Text>
          </View>

          <View style={styles.sourceCard}>
            <Text style={styles.sourceTitle}>Primary source</Text>
            <Text style={styles.sourceBody}>
              {notableCase.sourceLabel} — tap below to read the official reporting.
            </Text>
            <Pressable style={styles.sourceButton} onPress={openSource}>
              <Ionicons name="open-outline" size={rp(18)} color="#FFFFFF" />
              <Text style={styles.sourceButtonText}>View {notableCase.sourceLabel}</Text>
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
  errorWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.md,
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
  banner: {
    backgroundColor: ScanResultColors.neutralBg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  categoryBadge: {
    backgroundColor: "#325C3A18",
    paddingHorizontal: Spacing.sm,
    paddingVertical: rp(4),
    borderRadius: BorderRadius.sm,
  },
  categoryBadgeText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: "#325C3A",
    fontWeight: "600",
  },
  statusBadge: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.sm,
    paddingVertical: rp(4),
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  statusBadgeText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: Colors.textSecondary,
    fontWeight: "600",
  },
  yearBadge: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.sm,
    paddingVertical: rp(4),
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  yearBadgeText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: Colors.textMuted,
    fontWeight: "600",
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(20),
    color: Colors.text,
    lineHeight: rf(26),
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
    lineHeight: rf(21),
  },
  disclaimerCard: {
    backgroundColor: "#FFF8ED",
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: "#F0D9B5",
  },
  disclaimerTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#B45309",
    marginBottom: Spacing.sm,
  },
  disclaimerBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    lineHeight: rf(20),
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
