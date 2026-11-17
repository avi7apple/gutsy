import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Modal } from "@/components/FramedModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Props {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SignOutSheet({ visible, onCancel, onConfirm }: Props) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.root} pointerEvents="box-none">
        <Animated.View style={styles.scrim} entering={FadeIn.duration(300)} exiting={FadeOut.duration(220)}>
          <Pressable style={styles.fill} onPress={onCancel} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View
          entering={SlideInDown.duration(380).easing(Easing.bezier(0.22, 1, 0.36, 1))}
          exiting={SlideOutDown.duration(240).easing(Easing.bezier(0.4, 0, 0.6, 1))}
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}
        >
          <View style={styles.grabber} />
          <View style={styles.icon}>
            <Ionicons name="log-out-outline" size={rp(26)} color={ScanResultColors.primary} />
          </View>
          <Text style={styles.title}>Sign out of Gutsy?</Text>
          <Text style={styles.subtitle}>
            Your scans stay saved to your account. Sign back in anytime to pick up where you left off.
          </Text>
          <View style={styles.actions}>
            <Pressable style={styles.confirmButton} onPress={onConfirm} accessibilityRole="button">
              <Text style={styles.confirmText}>Sign out</Text>
            </Pressable>
            <Pressable style={styles.cancelButton} onPress={onCancel} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, justifyContent: "flex-end", zIndex: 200 },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,28,22,0.38)" },
  fill: { flex: 1 },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(36),
    marginHorizontal: rs(8),
    marginBottom: rs(8),
    paddingHorizontal: rs(20),
    paddingTop: rs(10),
    alignItems: "center",
  },
  grabber: { width: rs(40), height: rp(5), borderRadius: rp(3), backgroundColor: "#DCE2DD" },
  icon: {
    marginTop: rs(22),
    width: rs(56),
    height: rs(56),
    borderRadius: rs(28),
    backgroundColor: "#F0F4EE",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { marginTop: rs(16), fontFamily: Fonts.pageTitle, fontSize: rf(22), letterSpacing: rp(-0.3), color: ScanResultColors.textPrimary },
  subtitle: {
    marginTop: rs(6),
    marginHorizontal: rs(12),
    textAlign: "center",
    fontFamily: "Manrope_500Medium",
    fontSize: rf(15),
    lineHeight: rf(21),
    color: ScanResultColors.textSecondary,
  },
  actions: { width: "100%", gap: rs(8), marginTop: rs(24) },
  confirmButton: { minHeight: rs(54), borderRadius: rp(999), backgroundColor: "#1A1A1A", alignItems: "center", justifyContent: "center" },
  confirmText: { fontFamily: Fonts.scoreNumber, fontSize: rf(17), color: "#FFFFFF" },
  cancelButton: { minHeight: rs(54), borderRadius: rp(999), backgroundColor: "#F0F4EE", alignItems: "center", justifyContent: "center" },
  cancelText: { fontFamily: Fonts.scoreNumber, fontSize: rf(17), color: ScanResultColors.textPrimary },
});
