import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { rp } from "@/lib/hooks/use-responsive";

/** Height of the bar above the safe-area inset, so content behind it can pad. */
export const TRIP_DECISION_BAR_HEIGHT = rp(112);

interface TripDecisionBarProps {
  cartCount: number;
  bottomInset: number;
  disabled?: boolean;
  onGot?: () => void;
  onSkip?: () => void;
  /** After a swap from the alternatives dropdown: confirmation, Undo, Scan next. */
  swapped?: { message: string; onUndo?: () => void; onNext: () => void };
  /** On an alternative's page: keep the scanned product, or swap it for this one. */
  swapOffer?: { originalShortName: string; onKeep: () => void; onSwap: () => void };
}

export function TripDecisionBar({ cartCount, bottomInset, disabled, onGot, onSkip, swapped, swapOffer }: TripDecisionBarProps) {
  if (swapped) {
    return (
      <View style={[styles.bar, { paddingBottom: bottomInset + 12 }]}>
        <View style={styles.swappedRow}>
          <Ionicons name="swap-horizontal" size={rp(16)} color={ScanResultColors.riskGreenDark} />
          <Text style={styles.swappedText} numberOfLines={2}>
            {swapped.message}
          </Text>
          {swapped.onUndo ? (
            <Pressable onPress={swapped.onUndo} style={styles.undoBtn} accessibilityRole="button" accessibilityLabel="Undo swap" hitSlop={6}>
              <Text style={styles.undoText}>Undo</Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable
          style={[styles.btn, styles.gotBtn, styles.fullBtn]}
          onPress={swapped.onNext}
          accessibilityRole="button"
          accessibilityLabel="Scan next item"
        >
          <Ionicons name="scan" size={rp(20)} color="#FFFFFF" />
          <Text style={styles.gotText}>Scan next item</Text>
        </Pressable>
      </View>
    );
  }

  if (swapOffer) {
    return (
      <View style={[styles.bar, { paddingBottom: bottomInset + 12 }]}>
        <View style={styles.labelRow}>
          <Ionicons name="basket-outline" size={rp(14)} color={ScanResultColors.textSecondary} />
          <Text style={styles.label}>
            Shopping trip · {cartCount} in your cart
          </Text>
        </View>
        <View style={styles.buttons}>
          <Pressable
            style={[styles.btn, styles.skipBtn, disabled && styles.disabled]}
            onPress={swapOffer.onKeep}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`Keep ${swapOffer.originalShortName}`}
          >
            <Text style={styles.skipText} numberOfLines={1}>Keep {swapOffer.originalShortName}</Text>
          </Pressable>
          <Pressable
            style={[styles.btn, styles.gotBtn, disabled && styles.disabled]}
            onPress={swapOffer.onSwap}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`Swap ${swapOffer.originalShortName} for this`}
          >
            <Ionicons name="swap-horizontal" size={rp(20)} color="#FFFFFF" />
            <Text style={styles.gotText} numberOfLines={1}>Swap {swapOffer.originalShortName} for this</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.bar, { paddingBottom: bottomInset + 12 }]}>
      <View style={styles.labelRow}>
        <Ionicons name="basket-outline" size={rp(14)} color={ScanResultColors.textSecondary} />
        <Text style={styles.label}>
          Shopping trip · {cartCount} in your cart
        </Text>
      </View>
      <View style={styles.buttons}>
        <Pressable
          style={[styles.btn, styles.skipBtn, disabled && styles.disabled]}
          onPress={onSkip}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Skip this product"
        >
          <Ionicons name="close" size={rp(20)} color={Colors.primary} />
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
        <Pressable
          style={[styles.btn, styles.gotBtn, disabled && styles.disabled]}
          onPress={onGot}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Got it, add to cart"
        >
          <Ionicons name="checkmark" size={rp(20)} color="#FFFFFF" />
          <Text style={styles.gotText}>Got it</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: ScanResultColors.card,
    borderTopWidth: 1,
    borderTopColor: ScanResultColors.border,
    paddingHorizontal: rp(20),
    paddingTop: rp(10),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: rp(-2) },
    shadowOpacity: 0.06,
    shadowRadius: rp(8),
    elevation: 8,
  },
  labelRow: { flexDirection: "row", alignItems: "center", gap: rp(6), marginBottom: rp(8) },
  label: { fontFamily: Fonts.smallLabel, fontSize: rp(12), color: ScanResultColors.textSecondary },
  buttons: { flexDirection: "row", gap: rp(10) },
  btn: {
    flex: 1,
    height: rp(52),
    borderRadius: rp(14),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(6),
  },
  skipBtn: { backgroundColor: ScanResultColors.card, borderWidth: 1.5, borderColor: Colors.primary },
  gotBtn: { backgroundColor: Colors.primary, flex: 1.4 },
  skipText: { fontFamily: Fonts.button, fontSize: rp(16), color: Colors.primary },
  gotText: { fontFamily: Fonts.button, fontSize: rp(16), color: "#FFFFFF" },
  disabled: { opacity: 0.5 },
  fullBtn: { flex: 0 },
  swappedRow: { flexDirection: "row", alignItems: "center", gap: rp(8), minHeight: rp(32), marginBottom: rp(8) },
  swappedText: { flex: 1, fontFamily: Fonts.body, fontSize: rp(13), lineHeight: rp(17), color: ScanResultColors.textPrimary },
  undoBtn: { minHeight: rp(32), paddingHorizontal: rp(8), justifyContent: "center" },
  undoText: { fontFamily: Fonts.button, fontSize: rp(14), color: Colors.primary },
});
