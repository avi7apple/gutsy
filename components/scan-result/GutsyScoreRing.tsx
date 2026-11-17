import { ScanResultColors } from "@/constants/theme";
import { getScoreRiskColor } from "@/lib/scan-result/risk-colors";
import React from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { rp } from "@/lib/hooks/use-responsive";

const BASE_SIZE = 72;
const BASE_STROKE = 5;
const BASE_RADIUS = 29;

interface GutsyScoreRingProps {
  score: number;
  size?: number;
  /** Label under the ring. Defaults to "Overall health". */
  caption?: string;
}

export function GutsyScoreRing({ score, size = BASE_SIZE, caption = "Overall health" }: GutsyScoreRingProps) {
  const color = getScoreRiskColor(score);
  const progress = Math.min(100, Math.max(0, score)) / 100;
  const scale = size / BASE_SIZE;
  const stroke = BASE_STROKE * scale;
  const radius = BASE_RADIUS * scale;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - progress * circumference;
  const center = size / 2;
  const scoreFontSize = 22 * scale;
  const outOfFontSize = 10 * scale;

  return (
    <View style={[styles.wrap, { width: size, minWidth: size }]}>
      <View style={[styles.ring, { width: size, height: size }]}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeOpacity={0.15}
            strokeWidth={stroke}
            fill="none"
          />
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={offset}
            strokeLinecap="round"
            rotation="-90"
            origin={`${center}, ${center}`}
          />
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <Text
            style={[
              styles.score,
              {
                color,
                fontSize: scoreFontSize,
                lineHeight: scoreFontSize + 2,
              },
            ]}
            {...({ includeFontPadding: false } as object)}
          >
            {Math.round(score)}
          </Text>
          <Text
            style={[styles.outOf, { fontSize: outOfFontSize, lineHeight: outOfFontSize + 2 }]}
            {...({ includeFontPadding: false } as object)}
          >
            /100
          </Text>
        </View>
      </View>
      <Text style={[styles.subtitle, { fontSize: 9 * scale }]}>{caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexShrink: 0,
    alignItems: "center",
  },
  ring: {
    position: "relative",
    flexShrink: 0,
  },
  subtitle: {
    fontWeight: "600",
    color: ScanResultColors.textMuted,
    textAlign: "center",
    marginTop: rp(2),
    letterSpacing: rp(0.2),
  },
  center: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  score: {
    fontWeight: "700",
    textAlign: "center",
  },
  outOf: {
    color: ScanResultColors.textMuted,
    textAlign: "center",
    marginTop: Platform.OS === "android" ? 0 : -1,
  },
});
