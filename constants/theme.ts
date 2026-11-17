/**
 * Gutsy Design System
 * Based on the product spec: clean, wellness-focused, accessible
 */

import { rf, rp, rs } from "@/lib/hooks/use-responsive";

// Layout breakpoints live in @/lib/design/breakpoints — import there for conditional component logic.

export const Colors = {
  primary: "#325C3A",
  primaryLight: "#3D6E46",
  primaryDark: "#274A2E",
  accent: "#8EB66D",
  accentLight: "#A5C98A",
  text: "#2E2E2E",
  textSecondary: "#6B7280",
  textMuted: "#9CA3AF",
  background: "#F8F9F6",
  backgroundWhite: "#FFFFFF",
  surface: "#FFFFFF",
  border: "#E5E7EB",
  borderLight: "#F0F1ED",
  success: "#34D399",
  warning: "#FBBF24",
  error: "#EF4444",
  scoreGreen: "#34D399",
  scoreYellow: "#FBBF24",
  scoreRed: "#EF4444",
};

/** Scan result screen palette (product health UI) */
export const ScanResultColors = {
  primary: "#325C3A",
  accent: "#8EB66D",
  background: "#F8F9F6",
  card: "#FFFFFF",
  border: "#E8EDEA",
  divider: "#EEF2EF",
  textPrimary: "#1A1A1A",
  textSecondary: "#6B7A6D",
  textMuted: "#8A9A8D",
  textItalic: "#9AA89D",
  textBody: "#3D4D40",
  chevron: "#B0BDB3",
  imageBg: "#EAF3DE",
  imageBorder: "#D4E8C2",
  riskRed: "#E24B4A",
  riskRedBg: "#FCEBEB",
  riskRedText: "#791F1F",
  riskAmber: "#EF9F27",
  riskAmberBg: "#FAEEDA",
  riskAmberText: "#633806",
  riskGreen: "#639922",
  riskGreenBg: "#EAF3DE",
  riskGreenText: "#27500A",
  riskGreenDark: "#3B6D11",
  neutralBg: "#F4F7F4",
  heart: "#E24B4A",
  dashedAccent: "#8EB66D",
} as const;

/** Accent color per bucket for Gut Health Score screen */
export const ScoreBucketColors = {
  needs_attention: "#EF4444",
  imbalanced: "#F59E0B",
  good_foundation: Colors.primary,
  thriving: Colors.primaryLight,
} as const;

export type ScoreBucketId = keyof typeof ScoreBucketColors;

/**
 * Font weights by element type (Manrope).
 * 800 = Extra Bold, 700 = Bold, 600 = Semi Bold, 500 = Medium.
 */
export const Fonts = {
  /** Page Titles (e.g. "Dashboard", "History") — 800 */
  pageTitle: "Manrope_800ExtraBold",
  /** Section Headers (e.g. "HEALTH METRICS") — 700 */
  sectionHeader: "Manrope_700Bold",
  /** Card Titles (e.g. "Gut Health Score", "This Week") — 700 */
  cardTitle: "Manrope_700Bold",
  /** Score Numbers (all numerical scores) — 800 */
  scoreNumber: "Manrope_800ExtraBold",
  /** Product/Item Names — 600 */
  productName: "Manrope_600SemiBold",
  /** Button Text — 700 */
  button: "Manrope_700Bold",
  /** Body Text / Descriptions — 500 */
  body: "Manrope_500Medium",
  /** Tab Bar Labels — 600 */
  tabBarLabel: "Manrope_600SemiBold",
  /** Timestamps / Metadata — 500 */
  timestamp: "Manrope_500Medium",
  /** Small Labels (e.g. "/100", "day streak", day letters) — 600 */
  smallLabel: "Manrope_600SemiBold",
  /** Status Bar — 600 */
  statusBar: "Manrope_600SemiBold",
  /** User Name (Profile) — 800 */
  userName: "Manrope_800ExtraBold",
  /** Subtitles (e.g. "5 of 7 days tracked") — 500 */
  subtitle: "Manrope_500Medium",
  /** Badge Text (e.g. "Pro", "On") — 700 */
  badge: "Manrope_700Bold",
  /** Goal Labels — 600 */
  goalLabel: "Manrope_600SemiBold",
  /** Stats Grid Values — 800 */
  statsGridValue: "Manrope_800ExtraBold",
  /** Stats Grid Labels — 600 */
  statsGridLabel: "Manrope_600SemiBold",
  /** Legacy aliases */
  headingBold: "Manrope_700Bold",
  headingBlack: "Manrope_800ExtraBold",
  bodyMedium: "Manrope_500Medium",
} as const;

export const Typography = {
  h1: { fontFamily: Fonts.pageTitle, fontSize: rp(28), lineHeight: rp(36), letterSpacing: rp(-0.5) },
  h2: { fontFamily: Fonts.sectionHeader, fontSize: rp(24), lineHeight: rp(32), letterSpacing: rp(-0.3) },
  h3: { fontFamily: Fonts.cardTitle, fontSize: rp(20), lineHeight: rp(28) },
  body: { fontFamily: Fonts.body, fontSize: rp(16), lineHeight: rp(24) },
  bodySmall: { fontFamily: Fonts.body, fontSize: rp(14), lineHeight: rp(20) },
  button: { fontFamily: Fonts.button, fontSize: rp(17), lineHeight: rp(22) },
  caption: { fontFamily: Fonts.subtitle, fontSize: rp(12), lineHeight: rp(16) },
  score: { fontFamily: Fonts.scoreNumber, fontSize: rp(48), lineHeight: rp(56) },
};

export const Spacing = {
  xs: rp(4),
  sm: rp(8),
  md: rp(12),
  lg: rp(16),
  xl: rp(20),
  xxl: rp(24),
  xxxl: rp(32),
  huge: rp(40),
  massive: rp(48),
};

export const BorderRadius = {
  sm: rp(8),
  md: rp(12),
  lg: rp(16),
  xl: rp(20),
  xxl: rp(24),
  full: 9999,
};

export const Shadows = {
  sm: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  lg: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 5,
  },
};

export const HitSlop = { top: 10, bottom: 10, left: 10, right: 10 };

/** Total steps across the full onboarding flow (goal → … → skin-type). */
export const ONBOARDING_TOTAL_STEPS = 18;

/** Fixed position for primary CTA across onboarding (Get Started / Continue) */
export const OnboardingButtonBar = {
  paddingTop: Spacing.lg,
  paddingBottom: Spacing.xxl,
  paddingHorizontal: Spacing.xxl,
};

/**
 * Responsive Design Tokens
 * These automatically scale based on screen size while preserving
 * the exact design on the iPhone 17 Pro (402pt width).
 */
export const RSpacing = {
  xs: rs(4),
  sm: rs(8),
  md: rs(12),
  lg: rs(16),
  xl: rs(20),
  xxl: rs(24),
  xxxl: rs(32),
  huge: rs(40),
  massive: rs(48),
};

export const RTypography = {
  h1: { fontFamily: Fonts.pageTitle, fontSize: rf(28), lineHeight: rf(36), letterSpacing: -0.5 },
  h2: { fontFamily: Fonts.sectionHeader, fontSize: rf(24), lineHeight: rf(32), letterSpacing: -0.3 },
  h3: { fontFamily: Fonts.cardTitle, fontSize: rf(20), lineHeight: rf(28) },
  body: { fontFamily: Fonts.body, fontSize: rf(16), lineHeight: rf(24) },
  bodySmall: { fontFamily: Fonts.body, fontSize: rf(14), lineHeight: rf(20) },
  button: { fontFamily: Fonts.button, fontSize: rf(17), lineHeight: rf(22) },
  caption: { fontFamily: Fonts.subtitle, fontSize: rf(12), lineHeight: rf(16) },
  score: { fontFamily: Fonts.scoreNumber, fontSize: rf(48), lineHeight: rf(56) },
};

export const RBorderRadius = {
  sm: rs(8),
  md: rs(12),
  lg: rs(16),
  xl: rs(20),
  xxl: rs(24),
  full: 9999,
};

export const ROnboardingButtonBar = {
  paddingTop: rs(Spacing.lg),
  paddingBottom: rs(Spacing.xxl),
  paddingHorizontal: rs(Spacing.xxl),
};
