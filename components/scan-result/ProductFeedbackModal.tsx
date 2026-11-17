import { ScanResultColors } from "@/constants/theme";
import { submitProductFeedback } from "@/lib/product-feedback";
import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Modal } from "@/components/FramedModal";
import { rp } from "@/lib/hooks/use-responsive";

export interface ProductFeedbackContext {
  scanId?: string | null;
  barcode?: string | null;
  productName?: string | null;
  brandName?: string | null;
  gutsyScore?: number | null;
}

interface ProductFeedbackModalProps {
  visible: boolean;
  onClose: () => void;
  context: ProductFeedbackContext;
}

export function ProductFeedbackModal({ visible, onClose, context }: ProductFeedbackModalProps) {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleClose = () => {
    if (submitting) return;
    setMessage("");
    setError(null);
    setSubmitted(false);
    onClose();
  };

  const handleSubmit = async () => {
    if (submitting || !message.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitProductFeedback({ ...context, message });
      setSubmitted(true);
      setTimeout(handleClose, 1400);
    } catch (err) {
      console.error("[ProductFeedbackModal] Failed to submit feedback:", err);
      setError(
        err instanceof Error ? err.message : "Something went wrong sending your feedback. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.backdropTap} onPress={handleClose} />
        <View style={styles.card} onStartShouldSetResponder={() => true}>
          {submitted ? (
            <View style={styles.successWrap}>
              <Text style={styles.successText}>Thanks — we&apos;ll take a look.</Text>
            </View>
          ) : (
            <>
              <Text style={styles.title}>Report an issue</Text>
              <Text style={styles.subtitle}>
                {context.productName
                  ? `Let us know what's wrong with ${context.productName}.`
                  : "Let us know what's wrong with this product."}
              </Text>
              <TextInput
                style={styles.input}
                placeholder="What did we get wrong?"
                placeholderTextColor={ScanResultColors.textMuted}
                multiline
                numberOfLines={4}
                value={message}
                onChangeText={setMessage}
                editable={!submitting}
              />
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
              <View style={styles.actions}>
                <Pressable style={styles.cancelBtn} onPress={handleClose} disabled={submitting}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.submitBtn, (!message.trim() || submitting) && styles.submitBtnDisabled]}
                  onPress={handleSubmit}
                  disabled={!message.trim() || submitting}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitText}>Send</Text>
                  )}
                </Pressable>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: rp(24),
  },
  backdropTap: {
    ...StyleSheet.absoluteFill,
  },
  card: {
    width: "100%",
    backgroundColor: ScanResultColors.card,
    borderRadius: rp(20),
    padding: rp(20),
  },
  title: {
    fontSize: rp(18),
    fontFamily: "Manrope_700Bold",
    color: ScanResultColors.textPrimary,
    marginBottom: rp(6),
  },
  subtitle: {
    fontSize: rp(14),
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textSecondary,
    marginBottom: rp(14),
    lineHeight: rp(19),
  },
  input: {
    minHeight: rp(96),
    borderRadius: rp(12),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: rp(12),
    fontSize: rp(15),
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textPrimary,
    textAlignVertical: "top",
  },
  errorText: {
    color: ScanResultColors.riskRedText,
    fontSize: rp(13),
    fontFamily: "Manrope_400Regular",
    marginTop: rp(8),
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: rp(10),
    marginTop: rp(16),
  },
  cancelBtn: {
    paddingVertical: rp(12),
    paddingHorizontal: rp(16),
    borderRadius: rp(12),
  },
  cancelText: {
    fontSize: rp(15),
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.textSecondary,
  },
  submitBtn: {
    minWidth: rp(84),
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: rp(12),
    paddingHorizontal: rp(20),
    borderRadius: rp(12),
    backgroundColor: ScanResultColors.primary,
  },
  submitBtnDisabled: {
    opacity: 0.5,
  },
  submitText: {
    fontSize: rp(15),
    fontFamily: "Manrope_600SemiBold",
    color: "#FFFFFF",
  },
  successWrap: {
    paddingVertical: rp(12),
    alignItems: "center",
  },
  successText: {
    fontSize: rp(15),
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.primary,
  },
});
