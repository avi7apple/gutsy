import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated";
import {
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { Modal } from "@/components/FramedModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Props {
  visible: boolean;
  deleting: boolean;
  /** Apple's own sign-in sheet comes up next; without a word about it, it looks like a mistake. */
  usesApple: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const DELETED_ITEMS = [
  { icon: "person-outline" as const, label: "Your profile and gut goals" },
  { icon: "time-outline" as const, label: "All your scans and history" },
  { icon: "images-outline" as const, label: "Label photos and shopping trips" },
];

/** The sheet shrinks to what matters while the keyboard is up, so the title never rides under the status bar. */
function useKeyboardOpen(active: boolean) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!active) {
      setOpen(false);
      return;
    }
    const ios = Platform.OS === "ios";
    const set = (value: boolean) => () => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setOpen(value);
    };
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", set(true));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", set(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [active]);

  return open;
}

export function DeleteAccountSheet({ visible, deleting, usesApple, onCancel, onConfirm }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [typed, setTyped] = useState("");
  const compact = useKeyboardOpen(visible);

  useEffect(() => {
    if (!visible) setTyped("");
  }, [visible]);

  if (!visible) return null;
  const ready = typed.trim().toUpperCase() === "DELETE";
  const disabled = !ready || deleting;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={styles.scrim} entering={FadeIn.duration(300)} exiting={FadeOut.duration(220)}>
          <Pressable style={styles.fill} onPress={() => (compact ? Keyboard.dismiss() : onCancel())} accessibilityLabel="Close" />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.kav}
          pointerEvents="box-none"
        >
          <Animated.View
            entering={SlideInDown.duration(380).easing(Easing.bezier(0.22, 1, 0.36, 1))}
            exiting={SlideOutDown.duration(240).easing(Easing.bezier(0.4, 0, 0.6, 1))}
            style={[
              styles.sheet,
              { maxHeight: height - insets.top - rs(16), paddingBottom: Math.max(insets.bottom, 16) + 12 },
            ]}
          >
            <View style={styles.grabber} />
            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
            >
              <View style={styles.header}>
                <View style={styles.iconCircle}>
                  <Ionicons name="trash-outline" size={rs(22)} color="#B42318" />
                </View>
                <View style={styles.headerText}>
                  <Text style={styles.title}>Delete your account?</Text>
                  <Text style={styles.subtitle}>This can&apos;t be undone.</Text>
                </View>
              </View>

              {compact ? (
                <Text style={styles.summary}>
                  Permanently removes your profile, scans, history, photos and trips.
                </Text>
              ) : (
                <View style={styles.list}>
                  {DELETED_ITEMS.map((item, i) => (
                    <View key={item.label} style={[styles.listRow, i > 0 && styles.listRowDivider]}>
                      <View style={styles.listIcon}>
                        <Ionicons name={item.icon} size={rs(16)} color="#B42318" />
                      </View>
                      <Text style={styles.listText}>{item.label}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.warning}>
                <Ionicons name="alert-circle-outline" size={rp(18)} color="#633806" style={{ marginTop: rp(1) }} />
                <Text style={styles.warningText}>
                  This doesn&apos;t cancel your subscription. Cancel it in iPhone Settings so you aren&apos;t charged again.
                </Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Type <Text style={styles.inputLabelStrong}>DELETE</Text> to confirm
                </Text>
                <View style={[styles.inputWrap, ready && styles.inputWrapReady]}>
                  <TextInput
                    value={typed}
                    onChangeText={setTyped}
                    placeholder="DELETE"
                    placeholderTextColor="#B5C0B8"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={() => Keyboard.dismiss()}
                    style={styles.input}
                  />
                  {ready ? <Ionicons name="checkmark-circle" size={rs(22)} color="#B42318" /> : null}
                </View>
              </View>

              {usesApple ? (
                <Text style={styles.summary}>
                  Next, Apple will ask you to sign in one last time. That removes Gutsy from your Apple Account.
                </Text>
              ) : null}

              <View style={styles.actions}>
                <Pressable
                  style={[styles.confirmButton, disabled && styles.confirmButtonDisabled]}
                  onPress={onConfirm}
                  disabled={disabled}
                  accessibilityRole="button"
                >
                  <Text style={[styles.confirmText, disabled && styles.confirmTextDisabled]}>
                    {deleting ? "Deleting…" : "Delete forever"}
                  </Text>
                </Pressable>
                <Pressable style={styles.cancelButton} onPress={onCancel} accessibilityRole="button">
                  <Text style={styles.cancelText}>Keep my account</Text>
                </Pressable>
              </View>
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,28,22,0.38)" },
  fill: { flex: 1 },
  kav: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    flexShrink: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: rs(32),
    marginHorizontal: rs(8),
    marginBottom: rs(8),
    paddingHorizontal: rs(20),
    paddingTop: rs(10),
  },
  grabber: { alignSelf: "center", width: rs(40), height: rp(5), borderRadius: rp(3), backgroundColor: "#DCE2DD", marginBottom: rs(14) },
  content: { gap: rs(12) },
  header: { flexDirection: "row", alignItems: "center", gap: rs(12) },
  iconCircle: {
    width: rs(46),
    height: rs(46),
    borderRadius: rs(23),
    backgroundColor: "#FDECEA",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: { flex: 1, minWidth: 0 },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(22), letterSpacing: rp(-0.3), color: ScanResultColors.textPrimary },
  subtitle: { marginTop: rs(1), fontFamily: "Manrope_500Medium", fontSize: rf(14), color: ScanResultColors.textSecondary },
  summary: {
    fontFamily: "Manrope_500Medium",
    fontSize: rf(14),
    lineHeight: rf(20),
    color: ScanResultColors.textSecondary,
  },
  list: { backgroundColor: ScanResultColors.background, borderRadius: rs(18), paddingHorizontal: rs(14) },
  listRow: { flexDirection: "row", alignItems: "center", gap: rs(12), minHeight: rs(48) },
  listRowDivider: { borderTopWidth: 1, borderTopColor: "#EEF2EF" },
  listIcon: {
    width: rs(28),
    height: rs(28),
    borderRadius: rs(14),
    backgroundColor: "#FDECEA",
    alignItems: "center",
    justifyContent: "center",
  },
  listText: { flex: 1, fontFamily: Fonts.cardTitle, fontSize: rf(15), color: ScanResultColors.textPrimary },
  warning: { flexDirection: "row", gap: rs(10), padding: rs(14), borderRadius: rs(16), backgroundColor: "#FAEEDA" },
  warningText: { flex: 1, fontFamily: "Manrope_500Medium", fontSize: rf(13), lineHeight: rf(19), color: "#633806" },
  inputGroup: { gap: rs(8), marginTop: rs(4) },
  inputLabel: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ScanResultColors.textSecondary },
  inputLabelStrong: { fontFamily: Fonts.pageTitle, color: ScanResultColors.textPrimary, letterSpacing: rp(0.6) },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: rs(54),
    paddingHorizontal: rs(16),
    borderRadius: rs(16),
    borderWidth: 1.5,
    borderColor: "#DCE2DD",
    backgroundColor: "#F8F9F6",
  },
  inputWrapReady: { borderColor: "#B42318", backgroundColor: "#FFFFFF" },
  input: {
    flex: 1,
    paddingVertical: rs(12),
    fontFamily: Fonts.pageTitle,
    fontSize: rf(18),
    letterSpacing: rp(2),
    color: "#B42318",
  },
  actions: { gap: rs(8), marginTop: rs(4) },
  confirmButton: { minHeight: rs(54), borderRadius: rp(999), backgroundColor: "#B42318", alignItems: "center", justifyContent: "center" },
  confirmButtonDisabled: { backgroundColor: "#F3DAD7" },
  confirmText: { fontFamily: Fonts.scoreNumber, fontSize: rf(17), color: "#FFFFFF" },
  confirmTextDisabled: { color: "#8C2A20" },
  cancelButton: { minHeight: rs(54), borderRadius: rp(999), backgroundColor: "#F0F4EE", alignItems: "center", justifyContent: "center" },
  cancelText: { fontFamily: Fonts.scoreNumber, fontSize: rf(17), color: ScanResultColors.textPrimary },
});
