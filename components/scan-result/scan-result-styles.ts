import { ScanResultColors } from "@/constants/theme";
import { StyleSheet } from "react-native";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";

export const SECTION_GAP = rs(22);
export const H_PAD = rs(16);
export const CARD_RADIUS = rs(18);
export const CARD_PAD = rs(18);

export const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: ScanResultColors.card,
    borderRadius: CARD_RADIUS,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: CARD_PAD,
  },
  sectionLabel: {
    fontSize: rf(12),
    fontWeight: "600",
    letterSpacing: rp(0.7),
    textTransform: "uppercase",
    color: ScanResultColors.textMuted,
    marginBottom: rs(14),
  },
});
