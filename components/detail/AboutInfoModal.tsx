import { Modal } from "@/components/FramedModal";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const ABOUT_TEXT =
  "Gutsy does not individually test products or ingredients. Scores and ingredient information are generated from publicly available databases, regulatory sources, and published research — then summarized for you.\n\nThis is general educational information, not medical advice. Always check the physical label and talk to a healthcare professional for personal dietary or allergy decisions.";

/** "How Gutsy gets this" — shared by the ingredient and additive detail pages. */
export function AboutInfoModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <View style={styles.iconWrap}>
              <Ionicons name="information" size={rp(20)} color={ScanResultColors.primary} />
            </View>
            <Text style={styles.title}>About this information</Text>
          </View>
          <Text style={styles.body}>{ABOUT_TEXT}</Text>
          <Pressable style={styles.button} onPress={onClose} accessibilityRole="button">
            <Text style={styles.buttonText}>Got it</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: rp(28),
  },
  card: {
    width: "100%",
    maxWidth: rp(400),
    backgroundColor: "#FFFFFF",
    borderRadius: rp(22),
    padding: rp(20),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(10),
    marginBottom: rp(12),
  },
  iconWrap: {
    width: rp(36),
    height: rp(36),
    borderRadius: rp(18),
    backgroundColor: ScanResultColors.neutralBg,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    fontFamily: Fonts.pageTitle,
    fontSize: rp(16),
    color: "#2E2E2E",
  },
  body: {
    fontFamily: Fonts.body,
    fontSize: rp(13.5),
    lineHeight: rp(21),
    color: "#4A564C",
    marginBottom: rp(18),
  },
  button: {
    backgroundColor: ScanResultColors.primary,
    borderRadius: rp(14),
    paddingVertical: rp(14),
    alignItems: "center",
  },
  buttonText: {
    fontFamily: Fonts.button,
    fontSize: rp(15),
    color: "#FFFFFF",
  },
});
