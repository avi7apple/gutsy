import { BorderRadius, Colors, Fonts, Spacing } from "@/constants/theme";
import { rf, rp } from "@/lib/hooks/use-responsive";
import React from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

/** Covers the sign-in screen from the moment sign-in succeeds until the next screen opens. */
export function FinishingSignIn({
  title,
  needsRetry,
  onRetry,
}: {
  title: string;
  needsRetry: boolean;
  onRetry: () => void;
}) {
  return (
    <View style={styles.container} accessibilityViewIsModal>
      <Image
        source={require("@/assets/images/logo1.png")}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Gutsy logo"
      />
      <Text style={styles.title} accessibilityLiveRegion="polite">
        {needsRetry ? "This is taking longer than usual" : title}
      </Text>
      <Text style={styles.body}>
        {needsRetry
          ? "You're signed in. Check your connection, then try again."
          : "This only takes a moment."}
      </Text>
      {needsRetry ? (
        <TouchableOpacity
          style={styles.retry}
          onPress={onRetry}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      ) : (
        <ActivityIndicator
          size="large"
          color={Colors.primary}
          style={styles.spinner}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: rp(Spacing.xxl),
    backgroundColor: Colors.background,
  },
  logo: {
    width: rp(140),
    height: rp(140),
    marginBottom: rp(Spacing.xxl),
  },
  title: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(24),
    color: Colors.text,
    textAlign: "center",
    marginBottom: rp(Spacing.sm),
  },
  body: {
    fontFamily: Fonts.body,
    fontSize: rf(16),
    lineHeight: rf(24),
    color: Colors.textSecondary,
    textAlign: "center",
  },
  spinner: {
    marginTop: rp(Spacing.xxl),
  },
  retry: {
    marginTop: rp(Spacing.xxl),
    paddingVertical: rp(Spacing.lg),
    paddingHorizontal: rp(40),
    borderRadius: rp(BorderRadius.lg),
    backgroundColor: Colors.primary,
  },
  retryText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(17),
    color: "#FFF",
  },
});
