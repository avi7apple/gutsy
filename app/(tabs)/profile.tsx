import { useCartBarSpace } from "@/components/trip/CartBar";
import { FadeIn, ProfileSkeleton, Shimmer, ShimmerCircle } from "@/components/SkeletonCard";
import { flushAnalytics, track } from "@/lib/analytics";
import { AnimatedNumber, SmoothScale } from "@/components/SmoothUpdate";
import { ALLERGIES, DIETS, SENSITIVITIES } from "@/components/onboarding/question-options";
import { DeleteAccountSheet } from "@/components/profile/DeleteAccountSheet";
import { SignOutSheet } from "@/components/profile/SignOutSheet";
import {
    BorderRadius,
    Colors,
    Fonts,
    Shadows,
    Spacing,
} from "@/constants/theme";
import { useAuthUserQuery } from "@/lib/hooks/use-auth-user-query";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { useRestorePurchases } from "@/lib/hooks/use-restore-purchases";
import { toDraft } from "@/lib/gut-profile-edit";
import { shouldRetryQuery } from "@/lib/network-errors";
import { clearOnboardingProfile, getOnboardingProfile, type OnboardingProfile } from "@/lib/onboarding-storage";
import { clearOnboardingProgress } from "@/lib/onboarding-progress";
import {
  clearDeviceSignedInFlag,
  clearLocalPaywallFunnelStep,
} from "@/lib/paywall-funnel-storage";
import { logOutRevenueCatUser } from "@/lib/revenuecat";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useState } from "react";
import {
    Alert,
    Linking,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface UserProfile {
  subscription_tier: string | null;
  total_scans: number | null;
  current_streak: number | null;
  longest_streak: number | null;
  scan_stats: any | null;
}

async function fetchProfile(userId: string) {
  if (!userId) {
    return null;
  }

  const { data, error } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error && error.code !== "PGRST116") {
    console.warn("Profile fetch error:", error);
  }

  return data || null;
}

async function fetchUserData(
  user: ReturnType<typeof useAuthUserQuery>["user"],
  profile: ReturnType<typeof useAuthUserQuery>["profile"]
) {
  if (!user) {
    return {
      email: null,
      userName: null,
      memberSince: null,
    };
  }

  return {
    email: user.email ?? null,
    userName: profile.firstName || null,
    memberSince: profile.memberSince,
  };
}

export default function ProfileScreen() {
  const cartBarSpace = useCartBarSpace();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile: authProfile, isLoading: isAuthLoading } = useAuthUserQuery();

  const { data: profile, refetch: refetchProfile, isFetched: isProfileFetched } = useQuery({
    queryKey: ["userProfile", user?.id ?? "anon"],
    queryFn: () => fetchProfile(user!.id),
    enabled: Boolean(user?.id),
    // A missing profile row isn't kept as fresh, so it is asked for again.
    staleTime: (query) => (query.state.data ? 1000 * 60 * 10 : 0),
    gcTime: 1000 * 60 * 60,
    retry: shouldRetryQuery,
    refetchOnWindowFocus: false,
    refetchOnMount: true,
    refetchOnReconnect: true,
    refetchInterval: 1000 * 60 * 5,
  });

  const { data: userData } = useQuery({
    queryKey: ["userData", user?.id ?? "anon"],
    queryFn: () => fetchUserData(user, authProfile),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 60,
    retry: shouldRetryQuery,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: true,
    refetchInterval: 1000 * 60 * 5,
  });

  const [onboardingProfile, setOnboardingProfile] = useState<OnboardingProfile | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [signOutVisible, setSignOutVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const showInitialSkeleton = isAuthLoading && !userData;
  const { restoring, handleRestore } = useRestorePurchases(router);

  // On focus: the answers may have just been edited in Your gut profile.
  useFocusEffect(
    useCallback(() => {
      getOnboardingProfile().then(setOnboardingProfile);
    }, []),
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    await Promise.all([refetchProfile()]);
    setIsRefreshing(false);
  }

  async function confirmDeleteAccount() {
    try {
      setDeleting(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        throw new Error("No user found");
      }

      // Hand off to the `delete-account` Edge Function so it
      // can use the service-role key to actually delete the
      // auth.users row (the anon key cannot). FK cascades
      // wipe user_profiles + meal_scans + everything else.
      const { data, error: fnError } = await supabase.functions.invoke(
        "delete-account",
        { method: "POST" },
      );

      if (fnError || (data && (data as any).error)) {
        const message =
          fnError?.message ??
          (data as any)?.error ??
          "Unknown error";
        throw new Error(message);
      }

      track("account_deleted");
      await flushAnalytics();
      await logOutRevenueCatUser();
      await clearDeviceSignedInFlag();
      await clearLocalPaywallFunnelStep();
      await supabase.auth.signOut();
      // The account is gone: its answers and onboarding flags must not steer the next run.
      await clearOnboardingProfile();
      await clearOnboardingProgress();

      setDeleteVisible(false);
      router.replace("/onboarding/welcome");
    } catch (error) {
      console.error("Error deleting account:", error);
      Alert.alert(
        "Error",
        "We couldn't delete your account. Please contact support for assistance.",
      );
    } finally {
      setDeleting(false);
    }
  }

  async function confirmSignOut() {
    setSignOutVisible(false);
    track("signed_out");
    await flushAnalytics();
    await supabase.auth.signOut();
    await logOutRevenueCatUser();
    // Deliberately keep the "has signed in before" / funnel-step flags —
    // those exist so a returning user goes straight to sign-in instead of
    // replaying the trial funnel. Only wipe per-user profile data so the
    // next person on a shared device doesn't inherit this user's answers.
    await clearOnboardingProfile();
    await clearOnboardingProgress();
    router.replace("/onboarding/welcome");
  }

  function renderNavRow({
    icon,
    label,
    value,
    onPress,
    showChevron = true,
    isFirst = false,
  }: {
    icon: string;
    label: string;
    value?: string;
    onPress?: () => void;
    showChevron?: boolean;
    isFirst?: boolean;
  }) {
    return (
      <TouchableOpacity
        style={[styles.navRow, !isFirst && styles.navRowDivider]}
        onPress={onPress}
        disabled={!onPress}
        activeOpacity={0.6}
      >
        <View style={styles.navIcon}>
          <Ionicons name={icon as any} size={rp(18)} color={Colors.primary} />
        </View>
        <Text style={styles.navLabel}>{label}</Text>
        {value ? <Text style={styles.navValue}>{value}</Text> : null}
        {showChevron && (
          <Ionicons name="chevron-forward" size={rp(16)} color="#9AA89D" />
        )}
      </TouchableOpacity>
    );
  }

  const answers = onboardingProfile ? toDraft(onboardingProfile) : null;
  const labelsFor = (options: { id: string; label: string }[], ids: string[] = []) =>
    options.filter((o) => ids.includes(o.id) && o.id !== "none" && o.id !== "unsure").map((o) => o.label);
  const watched = (
    [
      { label: "ALLERGIES", icon: "warning-outline", values: labelsFor(ALLERGIES, answers?.allergies) },
      {
        label: "SENSITIVITIES",
        icon: "nutrition-outline",
        values: [...labelsFor(SENSITIVITIES, answers?.sensitivities), ...(answers?.oldTrigger ? [answers.oldTrigger] : [])],
      },
      { label: "DIET", icon: "restaurant-outline", values: DIETS.filter((d) => d.id !== "none" && d.label === answers?.diet).map((d) => d.label) },
    ] as const
  ).filter((row) => row.values.length > 0);
  const hasGutProfile = Boolean(answers?.goal || watched.length > 0);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]} >
      <StatusBar style="dark" />
      {showInitialSkeleton ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Spacing.massive + insets.bottom + 68 + cartBarSpace }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Profile</Text>
          </View>
          <ProfileSkeleton />
        </ScrollView>
      ) : (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Spacing.massive + insets.bottom + 68 + cartBarSpace }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Profile</Text>
        </View>

        {/* You card: avatar/name/stats */}
        <View style={styles.youCard}>
          <View style={styles.personalInfoContainer}>
            {userData?.email ? (
              <FadeIn visible={true}>
                <View style={styles.avatarContainer}>
                  <Text style={styles.avatarText}>
                    {userData.email.charAt(0).toUpperCase()}
                  </Text>
                </View>
              </FadeIn>
            ) : (
              <ShimmerCircle size={rs(60)} />
            )}
            <View style={styles.personalInfoText}>
              {userData?.userName ? (
                <FadeIn visible={true}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {userData?.userName}
                  </Text>
                </FadeIn>
              ) : (
                <Shimmer width={rs(150)} height={rs(21)} style={{ marginBottom: rs(6) }} />
              )}
              {userData?.memberSince ? (
                <FadeIn visible={true}>
                  <Text style={styles.membershipInfo}>
                    Member since {userData?.memberSince}
                  </Text>
                </FadeIn>
              ) : (
                <Shimmer width={rs(100)} height={rs(14)} />
              )}
            </View>
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => router.push("/profile/edit-profile")}
              activeOpacity={0.7}
            >
              <Text style={styles.editButtonText}>Edit</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.statsDivider} />

          {profile || isProfileFetched ? (
            <FadeIn visible={true}>
              <View style={styles.statsGrid}>
                <View style={styles.statItem}>
                  <SmoothScale trigger={profile?.total_scans}>
                    <AnimatedNumber value={profile?.total_scans ?? 0} style={styles.statValue} />
                  </SmoothScale>
                  <Text style={styles.statLabel}>Scans</Text>
                </View>
                <View style={[styles.statItem, styles.statItemBordered]}>
                  <SmoothScale trigger={profile?.current_streak}>
                    <AnimatedNumber value={profile?.current_streak ?? 0} style={styles.statValue} />
                  </SmoothScale>
                  <Text style={styles.statLabel}>Streak</Text>
                </View>
                <View style={[styles.statItem, styles.statItemBordered]}>
                  <SmoothScale trigger={(profile?.scan_stats as any)?.average_score}>
                    <Text style={styles.statValue}>
                      {((profile?.scan_stats as any)?.average_score ?? 0).toFixed(1)}
                    </Text>
                  </SmoothScale>
                  <Text style={styles.statLabel}>Avg. score</Text>
                </View>
              </View>
            </FadeIn>
          ) : (
            <View style={styles.statsGrid}>
              {[1, 2, 3].map((index) => (
                <View key={index} style={styles.statItem}>
                  <Shimmer width={rs(48)} height={rs(26)} borderRadius={rs(8)} />
                  <Shimmer width={rs(56)} height={rs(12)} style={{ marginTop: rs(6) }} />
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Your gut profile */}
        <View style={styles.gutProfileCard}>
          <View style={styles.gutProfileHeader}>
            <Text style={styles.sectionTitle}>Your gut profile</Text>
            <TouchableOpacity
              onPress={() => router.push("/profile/gut-profile" as Href)}
              activeOpacity={0.7}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Change your gut profile"
            >
              <Text style={styles.changeLink}>{hasGutProfile ? "Change" : "Set up"}</Text>
            </TouchableOpacity>
          </View>

          {hasGutProfile ? (
            <View style={styles.gutProfileBody}>
              {answers?.goal ? (
                <View style={styles.gutProfileRow}>
                  <View style={styles.gutProfileIconGoal}>
                    <Ionicons name="locate-outline" size={rp(18)} color="#27500A" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gutProfileLabel}>GOAL</Text>
                    <Text style={styles.gutProfileValue}>{answers.goal}</Text>
                  </View>
                </View>
              ) : null}
              {watched.map(({ label, icon, values }) => (
                <View key={label} style={styles.gutProfileRow}>
                  <View style={styles.gutProfileIconTrigger}>
                    <Ionicons name={icon} size={rp(18)} color="#633806" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gutProfileLabel}>{label}</Text>
                    <View style={styles.chipRow}>
                      {values.map((value) => (
                        <Text key={value} style={styles.chip}>
                          {value}
                        </Text>
                      ))}
                    </View>
                  </View>
                </View>
              ))}
              <Text style={styles.gutProfileHint}>Used to personalize your results. Change it anytime.</Text>
            </View>
          ) : (
            <Text style={styles.gutProfileEmptyText}>
              Tell us your allergies, diet and what bothers your gut so we can personalize your results.
            </Text>
          )}
        </View>

        {/* Preferences */}
        <Text style={styles.groupLabel}>PREFERENCES</Text>
        <View style={styles.navCard}>
          {renderNavRow({
            icon: "notifications-outline",
            label: "Notifications",
            onPress: () => router.push("/profile/notifications"),
            isFirst: true,
          })}
          {renderNavRow({
            icon: "person-outline",
            label: "Name and email",
            onPress: () => router.push("/profile/edit-profile"),
          })}
          {renderNavRow({
            icon: "refresh-outline",
            label: "Restore purchases",
            onPress: handleRestore,
            value: restoring ? "Restoring…" : undefined,
            showChevron: false,
          })}
        </View>

        {/* Help and legal */}
        <Text style={styles.groupLabel}>HELP AND LEGAL</Text>
        <View style={styles.navCard}>
          {renderNavRow({
            icon: "mail-outline",
            label: "Contact support",
            onPress: () => Linking.openURL("mailto:gutsyai.app@gmail.com"),
            isFirst: true,
          })}
          {renderNavRow({
            icon: "lock-closed-outline",
            label: "Privacy policy",
            onPress: () => router.push("/profile/privacy"),
          })}
          {renderNavRow({
            icon: "document-text-outline",
            label: "Terms of use",
            onPress: () => router.push("/profile/terms-of-use"),
          })}
        </View>

        <TouchableOpacity
          style={styles.signOutButton}
          onPress={() => setSignOutVisible(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="log-out-outline" size={rp(18)} color="#1A1A1A" />
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>

        <View style={styles.footer}>
          <TouchableOpacity onPress={() => setDeleteVisible(true)} activeOpacity={0.7}>
            <Text style={styles.deleteLink}>Delete account</Text>
          </TouchableOpacity>
          <Text style={styles.versionText}>Gutsy {Constants.expoConfig?.version ?? ""}</Text>
        </View>
      </ScrollView>
      )}

      <SignOutSheet
        visible={signOutVisible}
        onCancel={() => setSignOutVisible(false)}
        onConfirm={confirmSignOut}
      />
      <DeleteAccountSheet
        visible={deleteVisible}
        deleting={deleting}
        onCancel={() => setDeleteVisible(false)}
        onConfirm={confirmDeleteAccount}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xxl,
    paddingBottom: Spacing.massive,
  },
  header: {
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  headerTitle: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(28),
    color: Colors.text,
  },
  youCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xxl,
    padding: Spacing.xl,
    marginTop: rs(4),
    marginBottom: rs(16),
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.sm,
  },
  personalInfoContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
  },
  avatarContainer: {
    width: rs(60),
    height: rs(60),
    borderRadius: rs(30),
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  avatarText: {
    fontSize: rf(24),
    fontWeight: "800",
    color: "#FFFFFF",
    fontFamily: Fonts.body,
  },
  personalInfoText: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(21),
    fontWeight: "800",
    color: "#1A1A1A",
    letterSpacing: rp(-0.3),
    maxWidth: "100%",
  },
  membershipInfo: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    fontWeight: "500",
    color: Colors.textSecondary,
    marginTop: rs(2),
  },
  editButton: {
    minHeight: rs(40),
    paddingHorizontal: rs(14),
    borderRadius: rp(999),
    backgroundColor: "#F0F4EE",
    alignItems: "center",
    justifyContent: "center",
  },
  editButtonText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: Colors.primary,
  },
  statsDivider: {
    height: rp(1),
    backgroundColor: "#EEF2EF",
    marginTop: rs(18),
    marginBottom: rs(4),
  },
  statsGrid: {
    flexDirection: "row",
    paddingTop: rs(14),
  },
  statItem: {
    flex: 1,
    alignItems: "center",
  },
  statItemBordered: {
    borderLeftWidth: 1,
    borderLeftColor: "#EEF2EF",
  },
  statValue: {
    fontFamily: Fonts.statsGridValue,
    fontSize: rf(22),
    color: Colors.text,
    marginBottom: rs(2),
  },
  statLabel: {
    fontFamily: Fonts.statsGridLabel,
    fontSize: rf(12),
    color: Colors.textSecondary,
    textAlign: "center",
  },
  gutProfileCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xxl,
    padding: Spacing.xl,
    marginBottom: rs(16),
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.sm,
  },
  gutProfileHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(17),
    color: Colors.text,
  },
  changeLink: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: Colors.primary,
  },
  gutProfileBody: {
    marginTop: rs(12),
    gap: rs(14),
  },
  gutProfileRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rs(12),
  },
  gutProfileIconGoal: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(12),
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
  },
  gutProfileIconTrigger: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(12),
    backgroundColor: "#FAEEDA",
    alignItems: "center",
    justifyContent: "center",
  },
  gutProfileLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(11),
    letterSpacing: rp(0.3),
    color: Colors.textSecondary,
  },
  gutProfileValue: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: Colors.text,
    marginTop: rs(2),
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: rs(6),
    marginTop: rs(6),
  },
  chip: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    color: Colors.text,
    backgroundColor: "#F4F7F4",
    borderWidth: 1,
    borderColor: "#E8EDEA",
    paddingHorizontal: rs(10),
    paddingVertical: rs(6),
    borderRadius: rp(999),
  },
  gutProfileHint: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(18),
    color: Colors.textSecondary,
  },
  gutProfileEmptyText: {
    marginTop: rs(10),
    fontFamily: Fonts.body,
    fontSize: rf(14),
    lineHeight: rf(20),
    color: Colors.textSecondary,
  },
  groupLabel: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(13),
    letterSpacing: rp(0.4),
    color: Colors.textSecondary,
    marginHorizontal: rs(4),
    marginBottom: rs(8),
  },
  navCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xxl,
    marginBottom: rs(24),
    overflow: "hidden",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
    minHeight: rs(56),
    paddingHorizontal: rs(16),
  },
  navRowDivider: {
    borderTopWidth: 1,
    borderTopColor: "#EEF2EF",
  },
  navIcon: {
    width: rs(32),
    height: rs(32),
    borderRadius: rs(9),
    backgroundColor: "#F0F4EE",
    alignItems: "center",
    justifyContent: "center",
  },
  navLabel: {
    flex: 1,
    fontFamily: Fonts.smallLabel,
    fontSize: rf(16),
    color: Colors.text,
  },
  navValue: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
  },
  signOutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    minHeight: rs(52),
    backgroundColor: Colors.surface,
    borderRadius: rp(999),
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.sm,
  },
  signOutText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(16),
    color: "#1A1A1A",
  },
  footer: {
    alignItems: "center",
    gap: rs(6),
    marginTop: rs(12),
  },
  deleteLink: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(14),
    color: Colors.error,
    minHeight: rp(44),
    textAlignVertical: "center",
    paddingVertical: rs(10),
  },
  versionText: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: Colors.textSecondary,
  },
});
