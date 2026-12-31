import { BorderRadius, Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const LAST_UPDATED = "December 31, 2026";

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "1. Who We Are",
    body: [
      "Gutsy is operated by Abhilokeet Sherchan.",
      "If you have privacy questions or requests, contact: gutsyai.app@gmail.com.",
    ],
  },
  {
    title: "2. Scope",
    body: [
      "This Privacy Policy explains how we collect, use, store, and share information when you use the Gutsy app, including scan and profile features.",
      "By using Gutsy, you agree to this policy.",
    ],
  },
  {
    title: "3. Information We Collect",
    body: [
      "Account data: your email, name, country, and account details.",
      "Health and diet answers: the goal, bloating, allergy, sensitivity, and diet answers you give in onboarding or change later in your gut profile.",
      "Scan and shopping data: food and product names, barcodes, analysis results, scores, saved products, shopping trips, and timestamps.",
      "Photos: photos you take of products or groceries are sent for analysis when needed. Product label photos may also be stored with your account to support scan results and history.",
      "Usage data: screens you open, features you use, products you scan, searches you type, and purchase steps.",
      "Approximate location: a rough location, such as your city or region, estimated from your internet address. We do not use GPS or your precise location.",
      "Feedback: messages you send us in the app, along with the product they are about.",
      "Diagnostics: crash reports, errors, performance data, and basic device details such as model, system version, and region.",
      "Subscription data: your plan, trial, and purchase status. Apple or Google handles your payment; we never receive your card number.",
    ],
  },
  {
    title: "4. How We Use Information",
    body: [
      "To provide app functionality (scan analysis, history, profile, and account features).",
      "To personalize scores, swaps, and suggestions using your goal, allergy, sensitivity, and diet answers.",
      "To understand how the app is used, including how use differs by goal, diet, or allergy, so we can improve it.",
      "To read your feedback and correct product details or scores.",
      "To maintain security, troubleshoot issues, and fix crashes.",
      "To communicate essential account or service updates.",
      "We do not use your information for advertising or to track you across other companies’ apps and websites.",
    ],
  },
  {
    title: "5. Legal Bases (EU/EEA/UK Users)",
    body: [
      "Where required, we process personal data under one or more legal bases: performance of a contract, legitimate interests, legal obligations, and consent.",
      "You can request details about the legal basis for specific processing by contacting us.",
    ],
  },
  {
    title: "6. How We Share Information",
    body: [
      "We share data only with the service providers needed to run Gutsy:",
      "Supabase: stores your account, answers, scans, feedback, and any stored photos.",
      "PostHog: product analytics. It receives usage data and approximate location linked to your account ID, along with your goal, bloating, allergy, sensitivity, and diet answers.",
      "Sentry: crash reports and diagnostics.",
      "AI providers (such as Microsoft Azure OpenAI or Groq): analyze product details and photos. Requests may include your goal, allergy, sensitivity, bloating, and diet answers, but not your name or email.",
      "RevenueCat, Apple, and Google: run subscriptions and purchases.",
      "Open Food Facts, USDA, and other food databases: receive the barcodes and search words needed to look up a product.",
      "We do not sell your personal information.",
    ],
  },
  {
    title: "7. Storage, Security, and Retention",
    body: [
      "We use technical and organizational safeguards designed to protect data, but no system is 100% secure.",
      "We retain information for as long as needed to provide the service and meet legal, accounting, and security obligations.",
      "When data is no longer needed, we delete or de-identify it where practical.",
    ],
  },
  {
    title: "8. Your Rights and Choices",
    body: [
      "In-app controls let you change your gut profile answers and manage or delete scan records.",
      "You can delete your account in the app. This deletes your account, answers, scans, and stored photos from our database.",
      "Analytics, crash, and purchase records held by our providers are not removed automatically. Email gutsyai.app@gmail.com to ask us to delete them.",
      "You may also request access, correction, deletion, portability, or restriction/objection rights by emailing gutsyai.app@gmail.com.",
      "For California users, we do not sell personal information.",
    ],
  },
  {
    title: "9. Children’s Privacy",
    body: [
      "Gutsy is intended for users age 13 and older.",
      "If you believe data from a child under 13 was provided, contact us and we will review and remove it as appropriate.",
    ],
  },
  {
    title: "10. International Data Transfers",
    body: [
      "Gutsy serves users in the United States and may serve users in the EU/EEA/UK.",
      "Your information may be processed in countries other than your own, with appropriate safeguards where required by law.",
    ],
  },
  {
    title: "11. Health Disclaimer",
    body: [
      "Gutsy provides wellness and nutrition insights for informational purposes only and is not medical advice.",
      "Always seek professional medical guidance for diagnosis or treatment decisions.",
    ],
  },
  {
    title: "12. Changes to This Policy",
    body: [
      "We may update this policy from time to time.",
      "If we make material changes, we will update the Last Updated date and provide notice where required.",
    ],
  },
  {
    title: "13. Contact",
    body: [
      "Privacy contact: gutsyai.app@gmail.com",
      "Owner: Abhilokeet Sherchan",
    ],
  },
];

export default function PrivacyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}> 
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={rp(22)} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Privacy Policy</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.introCard}>
          <Text style={styles.introTitle}>Your Privacy Matters</Text>
          <Text style={styles.introText}>
            This policy explains how Gutsy collects, uses, and protects your information.
          </Text>
          <Text style={styles.lastUpdated}>Last updated: {LAST_UPDATED}</Text>
        </View>

        {SECTIONS.map((section) => (
          <View key={section.title} style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {section.body.map((paragraph, index) => (
              <Text key={`${section.title}-${index}`} style={styles.sectionBody}>
                {paragraph}
              </Text>
            ))}
          </View>
        ))}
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
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    color: Colors.text,
  },
  content: {
    paddingHorizontal: Spacing.xxl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
  },
  introCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.sm,
  },
  introTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(20),
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  introText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    lineHeight: rf(21),
    marginBottom: Spacing.md,
  },
  lastUpdated: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    color: Colors.textMuted,
  },
  sectionCard: {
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
    marginBottom: Spacing.sm,
  },
});
