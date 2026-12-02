import { BorderRadius, Colors, Fonts, ScanResultColors, Shadows, Spacing } from "@/constants/theme";
import {
  getAdditiveProfile,
  getRiskLevelLabel,
  type AdditiveRiskLevel,
} from "@/lib/additive-profiles";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { usePremiumAccessGuard } from "@/lib/hooks/use-premium-access-guard";
import { isOnboardingDetailPreview } from "@/lib/onboarding-preview";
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

function Paragraphs({ text, style }: { text: string; style: object }) {
  const parts = text.split(/\n\n+/).filter(Boolean);
  if (parts.length <= 1) {
    return <Text style={style}>{text}</Text>;
  }
  return (
    <>
      {parts.map((paragraph, index) => (
        <Text key={index} style={[style, index < parts.length - 1 && styles.paragraphSpaced]}>
          {paragraph}
        </Text>
      ))}
    </>
  );
}

function riskBadgeStyles(level: AdditiveRiskLevel) {
  switch (level) {
    case "high":
      return {
        bg: ScanResultColors.riskRedBg,
        border: "#F5C4C4",
        text: ScanResultColors.riskRedText,
        dot: ScanResultColors.riskRed,
      };
    case "moderate":
      return {
        bg: ScanResultColors.riskAmberBg,
        border: "#F5DEB3",
        text: ScanResultColors.riskAmberText,
        dot: ScanResultColors.riskAmber,
      };
    case "low":
      return {
        bg: ScanResultColors.riskGreenBg,
        border: "#C8E6C9",
        text: ScanResultColors.riskGreenText,
        dot: ScanResultColors.riskGreen,
      };
  }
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
    fromScanSheet?: string;
    scanId?: string;
    fromOnboarding?: string;
  }>();

  const name = params.name ?? "Unknown additive";
  const category = params.category ?? "";

  const profile = useMemo(() => getAdditiveProfile(name, category), [name, category]);
  const riskStyles = riskBadgeStyles(profile.riskLevel);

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

  const openSource = async (url: string) => {
    await openBrowserAsync(url, {
      presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
    });
  };

  if (!hasPremiumAccess) return null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
          <Ionicons name="chevron-back" size={rp(22)} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Additive Info
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxxl }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleCard}>
          <View style={styles.titleRow}>
            <View style={styles.flaskIcon}>
              <Ionicons name="flask-outline" size={rp(22)} color={ScanResultColors.primary} />
            </View>
            <View style={styles.titleMeta}>
              <Text style={styles.additiveName}>{profile.name}</Text>
              {category ? (
                <View style={styles.categoryPill}>
                  <Text style={styles.categoryText}>{category}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <View style={[styles.riskBanner, { backgroundColor: riskStyles.bg, borderColor: riskStyles.border }]}>
          <View style={[styles.riskDot, { backgroundColor: riskStyles.dot }]} />
          <View style={styles.riskTextWrap}>
            <Text style={[styles.riskTitle, { color: riskStyles.text }]}>
              Health risk: {getRiskLevelLabel(profile.riskLevel)}
            </Text>
            <Text style={[styles.riskSubtitle, { color: riskStyles.text }]}>
              Based on cancer, metabolic, regulatory, and long-term exposure research
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>What it is</Text>
          <Paragraphs text={profile.whatItIs} style={styles.sectionBody} />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Health effects & risks</Text>
          <Paragraphs text={profile.healthEffects} style={styles.sectionBody} />
        </View>

        {profile.gutHealthNote ? (
          <View style={styles.gutNoteCard}>
            <Ionicons name="leaf-outline" size={rp(18)} color={ScanResultColors.riskGreenDark} />
            <View style={styles.gutNoteTextWrap}>
              <Text style={styles.gutNoteTitle}>Digestion note</Text>
              <Text style={styles.gutNoteBody}>{profile.gutHealthNote}</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Safety & regulation</Text>
          <Paragraphs text={profile.safetyStatus} style={styles.sectionBody} />
        </View>

        {profile.sensitiveTip ? (
          <View style={styles.tipCard}>
            <Ionicons name="bulb-outline" size={rp(20)} color={ScanResultColors.riskAmber} />
            <View style={styles.tipTextWrap}>
              <Text style={styles.tipTitle}>If you&apos;re sensitive</Text>
              <Text style={styles.tipBody}>{profile.sensitiveTip}</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.sourceCard}>
          <Text style={styles.sourceTitle}>Sources</Text>
          <Text style={styles.sourceBody}>
            This information is based on FDA, EFSA, and peer-reviewed research summaries.
            Tap below to read official regulatory guidance.
          </Text>
          {profile.sources.map((source) => (
            <Pressable
              key={source.url}
              style={styles.sourceButton}
              onPress={() => openSource(source.url)}
            >
              <Ionicons name="open-outline" size={rp(18)} color="#FFFFFF" />
              <Text style={styles.sourceButtonText}>{source.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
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
    flex: 1,
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    color: Colors.text,
  },
  content: {
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.lg,
  },
  titleCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
  },
  flaskIcon: {
    width: rs(44),
    height: rs(44),
    borderRadius: BorderRadius.md,
    backgroundColor: ScanResultColors.neutralBg,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  titleMeta: {
    flex: 1,
    gap: Spacing.sm,
  },
  additiveName: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(20),
    color: Colors.text,
    lineHeight: rf(26),
  },
  categoryPill: {
    alignSelf: "flex-start",
    backgroundColor: ScanResultColors.neutralBg,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: rp(20),
    paddingVertical: rp(4),
    paddingHorizontal: rp(10),
  },
  categoryText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    fontWeight: "600",
    color: ScanResultColors.textSecondary,
  },
  riskBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
  },
  riskDot: {
    width: rp(10),
    height: rp(10),
    borderRadius: rp(5),
    marginTop: rp(4),
  },
  riskTextWrap: { flex: 1 },
  riskTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    marginBottom: rp(4),
  },
  riskSubtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(19),
    opacity: 0.85,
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
  paragraphSpaced: {
    marginBottom: Spacing.md,
  },
  gutNoteCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    backgroundColor: ScanResultColors.riskGreenBg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: "#C8E6C9",
  },
  gutNoteTextWrap: { flex: 1 },
  gutNoteTitle: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    fontWeight: "600",
    color: ScanResultColors.riskGreenDark,
    textTransform: "uppercase",
    letterSpacing: rp(0.4),
    marginBottom: rp(4),
  },
  gutNoteBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.riskGreenText,
    lineHeight: rf(20),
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
    marginBottom: rp(4),
  },
  tipBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.riskAmberText,
    lineHeight: rf(20),
    opacity: 0.9,
  },
  sourceCard: {
    backgroundColor: ScanResultColors.neutralBg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  sourceTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(15),
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  sourceBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    lineHeight: rf(20),
    marginBottom: Spacing.sm,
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
