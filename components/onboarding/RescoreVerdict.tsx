import { Fonts } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { adjustmentAnswerLabel } from "@/lib/onboarding-demo-scan";
import type { UserAdjustment } from "@/lib/scoring-engine";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

interface RescoreVerdictTextProps {
  genericScore: number;
  personalScore: number;
  adjustmentCount: number;
  /** Distinct label ingredients behind the adjustments: one ingredient can hit two answers. */
  ingredientCount: number;
}

/**
 * "For most people 44 / For you, it's a N" — sits beside the shrunk product
 * photo once the sheet rises, over the dark blurred scene (light text on dark).
 */
export function RescoreVerdictText({
  genericScore,
  personalScore,
  adjustmentCount,
  ingredientCount,
}: RescoreVerdictTextProps) {
  const changed = personalScore !== genericScore;
  const detail =
    adjustmentCount === 0
      ? "It's still sugary and processed."
      : ingredientCount === 1
        ? adjustmentCount === 1
          ? "One ingredient hit your list."
          : `One ingredient hit ${adjustmentCount} things on your list.`
        : `${ingredientCount} ingredients hit your list.`;

  return (
    <View style={styles.textBlock}>
      {changed ? (
        <Text style={styles.generic} numberOfLines={1}>
          For most people <Text style={styles.strike}>{genericScore}</Text>
        </Text>
      ) : (
        <Text style={styles.generic} numberOfLines={1}>
          Good news
        </Text>
      )}
      <Text style={styles.personal} numberOfLines={2}>
        {changed
          ? `For you, it's a ${personalScore}`
          : "Nothing here clashes with you"}
      </Text>
      <Text style={styles.detail} numberOfLines={2}>
        {detail}
      </Text>
    </View>
  );
}

interface RescoreVerdictReasonsProps {
  adjustments: UserAdjustment[];
  score: number;
  /** Whether a better pick really follows on the next screen. */
  hasSwap?: boolean;
  /**
   * Real concern-flag count from the bar's generic (non-personal) scan —
   * independent of the user's answers. Shown only when nothing on the
   * user's own list matched, so the "nothing changed" case still surfaces
   * something true and concrete instead of a dead end.
   */
  genericConcernCount?: number;
}

/** The exact label quotes that moved the score, as small translucent chips over the dark scene. */
export function RescoreVerdictReasons({
  adjustments,
  score,
  hasSwap,
  genericConcernCount = 0,
}: RescoreVerdictReasonsProps) {
  if (adjustments.length === 0) {
    return (
      <View style={styles.okChip}>
        <Ionicons
          name={genericConcernCount > 0 ? "flag-outline" : "checkmark-circle"}
          size={rf(16)}
          color="#C0DD97"
        />
        <Text style={styles.okChipText}>
          {genericConcernCount > 0
            ? `It stays a ${score}, with ${genericConcernCount} ${
                genericConcernCount === 1 ? "thing" : "things"
              } flagged for anyone.${hasSwap ? " There's a better pick next." : ""}`
            : "Nothing in it clashes with your answers."}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.reasonsRow}>
      {adjustments.slice(0, 2).map((a) => {
        const isAllergy = a.kind === "allergy";
        return (
          <View key={a.id} style={styles.reasonChip}>
            <View style={styles.reasonHead}>
              <View
                style={[
                  styles.dot,
                  isAllergy ? styles.dotRed : styles.dotAmber,
                ]}
              />
              <Text style={styles.reasonName} numberOfLines={1}>
                {capitalize(adjustmentAnswerLabel(a))}
              </Text>
              <Text
                style={[
                  styles.reasonPts,
                  isAllergy ? styles.ptsRed : styles.ptsAmber,
                ]}
              >
                −{a.gut}
              </Text>
            </View>
            <Text style={styles.reasonDetail} numberOfLines={2}>
              {a.matched ? `${a.matched} · ` : ""}
              {isAllergy ? "your allergy" : "bothers you"}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  textBlock: {
    flex: 1,
    justifyContent: "center",
    gap: rs(4),
  },
  generic: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    fontWeight: "700",
    color: "rgba(255,255,255,0.7)",
  },
  strike: {
    textDecorationLine: "line-through",
    fontWeight: "800",
    color: "rgba(255,255,255,0.85)",
  },
  personal: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(21),
    lineHeight: rf(25),
    color: "#FFFFFF",
    letterSpacing: rp(-0.3),
  },
  detail: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    lineHeight: rf(17),
    color: "rgba(255,255,255,0.78)",
  },
  reasonsRow: {
    flexDirection: "row",
    gap: rs(8),
  },
  reasonChip: {
    flex: 1,
    minWidth: 0,
    gap: rs(3),
    padding: rs(10),
    borderRadius: rs(14),
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  reasonHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(6),
  },
  dot: {
    width: rs(8),
    height: rs(8),
    borderRadius: rs(4),
  },
  dotRed: { backgroundColor: "#E24B4A" },
  dotAmber: { backgroundColor: "#EF9F27" },
  reasonName: {
    flex: 1,
    minWidth: 0,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
    color: "#FFFFFF",
  },
  reasonPts: {
    flexShrink: 0,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(14),
  },
  ptsRed: { color: "#F7C1C1" },
  ptsAmber: { color: "#FAC775" },
  reasonDetail: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    lineHeight: rf(15),
    color: "rgba(255,255,255,0.7)",
  },
  okChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    padding: rs(12),
    borderRadius: rs(14),
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  okChipText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(12),
    lineHeight: rf(16),
    color: "#FFFFFF",
    fontWeight: "600",
  },
});
