import { ScanResultColors } from "@/constants/theme";
import { StyleSheet } from "react-native";

export const SECTION_GAP = 22; //22
export const H_PAD = 16;
export const CARD_RADIUS = 18;
export const CARD_PAD = 18;

export const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: ScanResultColors.card,
    borderRadius: CARD_RADIUS,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: CARD_PAD,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: ScanResultColors.textMuted,
    marginBottom: 14,
  },
});
