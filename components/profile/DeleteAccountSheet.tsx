import { Fonts, ScanResultColors } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Props {
  visible: boolean;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const DELETED_ITEMS = [
  "Your profile and gut goals",
  "All your scans and history",
  "Label photos and shopping trips",
];

export function DeleteAccountSheet({ visible, deleting, onCancel, onConfirm }: Props) {
  const insets = useSafeAreaInsets();
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!visible) setTyped("");
  }, [visible]);

  if (!visible) return null;
  const ready = typed.trim().toUpperCase() === "DELETE";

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
          <Text style={styles.title}>Delete your account?</Text>
          <Text style={styles.subtitle}>This can&apos;t be undone. We&apos;ll permanently remove:</Text>

          <View style={styles.list}>
            {DELETED_ITEMS.map((item, i) => (
              <View key={item} style={[styles.listRow, i > 0 && styles.listRowDivider]}>
                <Ionicons name="close" size={16} color="#B42318" />
                <Text style={styles.listText}>{item}</Text>
              </View>
            ))}
          </View>

          <View style={styles.warning}>
            <Ionicons name="alert-circle-outline" size={18} color="#633806" style={{ marginTop: 1 }} />
            <Text style={styles.warningText}>
              This doesn&apos;t cancel your subscription. Cancel it in iPhone Settings so you aren&apos;t charged again.
            </Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Type DELETE to confirm</Text>
            <TextInput
              value={typed}
              onChangeText={setTyped}
              placeholder="DELETE"
              placeholderTextColor="#8A9A8D"
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.input}
            />
          </View>

          <View style={styles.actions}>
            <Pressable
              style={[styles.confirmButton, (!ready || deleting) && styles.confirmButtonDisabled]}
              onPress={onConfirm}
              disabled={!ready || deleting}
              accessibilityRole="button"
            >
              <Text style={[styles.confirmText, (!ready || deleting) && styles.confirmTextDisabled]}>
                {deleting ? "Deleting…" : "Delete forever"}
              </Text>
            </Pressable>
            <Pressable style={styles.cancelButton} onPress={onCancel} accessibilityRole="button">
              <Text style={styles.cancelText}>Keep my account</Text>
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
  },
  grabber: { alignSelf: "center", width: rs(40), height: 5, borderRadius: 3, backgroundColor: "#DCE2DD" },
  title: { marginTop: rs(22), fontFamily: Fonts.pageTitle, fontSize: rf(22), letterSpacing: -0.3, color: ScanResultColors.textPrimary },
  subtitle: { marginTop: rs(4), fontFamily: "Manrope_500Medium", fontSize: rf(15), lineHeight: rf(21), color: ScanResultColors.textSecondary },
  list: { marginTop: rs(16), backgroundColor: ScanResultColors.background, borderRadius: rs(18), paddingHorizontal: rs(16) },
  listRow: { flexDirection: "row", alignItems: "center", gap: rs(10), minHeight: rs(44) },
  listRowDivider: { borderTopWidth: 1, borderTopColor: "#EEF2EF" },
  listText: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: ScanResultColors.textPrimary },
  warning: { marginTop: rs(12), flexDirection: "row", gap: rs(10), padding: rs(14), borderRadius: rs(16), backgroundColor: "#FAEEDA" },
  warningText: { flex: 1, fontFamily: "Manrope_500Medium", fontSize: rf(13), lineHeight: rf(19), color: "#633806" },
  inputGroup: { marginTop: rs(18), gap: rs(6) },
  inputLabel: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ScanResultColors.textPrimary },
  input: {
    minHeight: rs(50),
    paddingHorizontal: rs(16),
    borderRadius: rs(14),
    borderWidth: 1.5,
    borderColor: "#DCE2DD",
    backgroundColor: "#FFFFFF",
    fontFamily: Fonts.cardTitle,
    fontSize: rf(17),
    letterSpacing: 1,
    color: ScanResultColors.textPrimary,
  },
  actions: { gap: rs(8), marginTop: rs(16) },
  confirmButton: { minHeight: rs(54), borderRadius: 999, backgroundColor: "#B42318", alignItems: "center", justifyContent: "center" },
  confirmButtonDisabled: { backgroundColor: "#F3DAD7" },
  confirmText: { fontFamily: Fonts.scoreNumber, fontSize: rf(17), color: "#FFFFFF" },
  confirmTextDisabled: { color: "#8C2A20" },
  cancelButton: { minHeight: rs(54), borderRadius: 999, backgroundColor: "#F0F4EE", alignItems: "center", justifyContent: "center" },
  cancelText: { fontFamily: Fonts.scoreNumber, fontSize: rf(17), color: ScanResultColors.textPrimary },
});
