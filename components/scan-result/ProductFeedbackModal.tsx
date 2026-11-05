import { ScanResultColors } from "@/constants/theme";
import { submitProductFeedback } from "@/lib/product-feedback";
import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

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
    paddingHorizontal: 24,
  },
  backdropTap: {
    ...StyleSheet.absoluteFill,
  },
  card: {
    width: "100%",
    backgroundColor: ScanResultColors.card,
    borderRadius: 20,
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontFamily: "Manrope_700Bold",
    color: ScanResultColors.textPrimary,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textSecondary,
    marginBottom: 14,
    lineHeight: 19,
  },
  input: {
    minHeight: 96,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: 12,
    fontSize: 15,
    fontFamily: "Manrope_400Regular",
    color: ScanResultColors.textPrimary,
    textAlignVertical: "top",
  },
  errorText: {
    color: ScanResultColors.riskRedText,
    fontSize: 13,
    fontFamily: "Manrope_400Regular",
    marginTop: 8,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  cancelText: {
    fontSize: 15,
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.textSecondary,
  },
  submitBtn: {
    minWidth: 84,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: ScanResultColors.primary,
  },
  submitBtnDisabled: {
    opacity: 0.5,
  },
  submitText: {
    fontSize: 15,
    fontFamily: "Manrope_600SemiBold",
    color: "#FFFFFF",
  },
  successWrap: {
    paddingVertical: 12,
    alignItems: "center",
  },
  successText: {
    fontSize: 15,
    fontFamily: "Manrope_600SemiBold",
    color: ScanResultColors.primary,
  },
});
