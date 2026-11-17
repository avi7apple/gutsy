import { markReviewPrompted } from "@/lib/review-prompt";
import { BorderRadius, Colors, Fonts, Shadows, Spacing } from "@/constants/theme";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Modal } from "@/components/FramedModal";
import { rp } from "@/lib/hooks/use-responsive";

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function ReviewPromptModal({ visible, onClose }: Props) {
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          damping: 18,
          stiffness: 260,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.85);
      opacityAnim.setValue(0);
    }
  }, [visible, scaleAnim, opacityAnim]);

  async function handleLoveIt() {
    onClose();
    await markReviewPrompted();
    // expo-store-review requires a native rebuild — skip in dev to avoid crashes.
    if (!__DEV__) {
      try {
        const StoreReview = await import("expo-store-review");
        if (await StoreReview.hasAction()) {
          await StoreReview.requestReview();
        }
      } catch {
        // no-op
      }
    }
  }

  async function handleNotYet() {
    onClose();
    await markReviewPrompted();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleNotYet}
    >
      <Pressable style={styles.backdrop} onPress={handleNotYet}>
        <Animated.View
          style={[
            styles.card,
            { transform: [{ scale: scaleAnim }], opacity: opacityAnim },
          ]}
          // Prevent backdrop tap from closing when tapping the card itself
          onStartShouldSetResponder={() => true}
        >
          <Text style={styles.emoji}>🌿</Text>

          <Text style={styles.headline}>Are you enjoying Gutsy?</Text>
          <Text style={styles.subtext}>
            Your review helps us reach more people on their gut health journey.
          </Text>

          <TouchableOpacity style={styles.primaryBtn} activeOpacity={0.85} onPress={handleLoveIt}>
            <Text style={styles.primaryBtnText}>Yes, I love it! 😍</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.secondaryBtn} activeOpacity={0.7} onPress={handleNotYet}>
            <Text style={styles.secondaryBtnText}>Not yet...</Text>
          </TouchableOpacity>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.xxl,
  },
  card: {
    width: "100%",
    backgroundColor: Colors.backgroundWhite,
    borderRadius: BorderRadius.xxl,
    paddingHorizontal: Spacing.xxl,
    paddingTop: rp(32),
    paddingBottom: rp(28),
    alignItems: "center",
    ...Shadows.lg,
  },
  emoji: {
    fontSize: rp(52),
    marginBottom: Spacing.lg,
  },
  headline: {
    fontFamily: Fonts.cardTitle,
    fontSize: rp(22),
    color: Colors.text,
    textAlign: "center",
    marginBottom: Spacing.sm,
    letterSpacing: rp(-0.3),
  },
  subtext: {
    fontFamily: Fonts.body,
    fontSize: rp(14),
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: rp(20),
    marginBottom: Spacing.xxl,
    paddingHorizontal: Spacing.sm,
  },
  primaryBtn: {
    width: "100%",
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.full,
    paddingVertical: rp(15),
    alignItems: "center",
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  primaryBtnText: {
    fontFamily: Fonts.button,
    fontSize: rp(16),
    color: "#FFFFFF",
  },
  secondaryBtn: {
    width: "100%",
    paddingVertical: rp(13),
    alignItems: "center",
  },
  secondaryBtnText: {
    fontFamily: Fonts.body,
    fontSize: rp(15),
    color: Colors.textMuted,
  },
});
