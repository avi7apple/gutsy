import { Fonts } from "@/constants/theme";
import { rp, rf, rs, screen } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

/** A tile map of the US: one equal square per state, so small states are as easy to see as Texas. */
const GRID: Record<string, [number, number]> = {
  AK: [0, 0], ME: [0, 10],
  VT: [1, 9], NH: [1, 10],
  WA: [2, 0], ID: [2, 1], MT: [2, 2], ND: [2, 3], MN: [2, 4], IL: [2, 5], WI: [2, 6], MI: [2, 7], NY: [2, 8], RI: [2, 9], MA: [2, 10],
  OR: [3, 0], NV: [3, 1], WY: [3, 2], SD: [3, 3], IA: [3, 4], IN: [3, 5], OH: [3, 6], PA: [3, 7], NJ: [3, 8], CT: [3, 9],
  CA: [4, 0], UT: [4, 1], CO: [4, 2], NE: [4, 3], MO: [4, 4], KY: [4, 5], WV: [4, 6], VA: [4, 7], MD: [4, 8], DE: [4, 9],
  AZ: [5, 1], NM: [5, 2], KS: [5, 3], AR: [5, 4], TN: [5, 5], NC: [5, 6], SC: [5, 7], DC: [5, 8],
  OK: [6, 3], LA: [6, 4], MS: [6, 5], AL: [6, 6], GA: [6, 7],
  HI: [7, 0], TX: [7, 3], FL: [7, 8],
};
const COLS = 11;
const ROWS = 8;
const GAP = 3;

export function StatesMap({ affected, everywhere }: { affected: string[]; everywhere?: boolean }) {
  const on = new Set(affected);
  // Card width = screen minus the page margin and card padding on both sides.
  const available = screen.width - rs(16) * 2 - rs(16) * 2;
  const size = Math.floor((available - GAP * (COLS - 1)) / COLS);
  return (
    <View
      style={{ width: size * COLS + GAP * (COLS - 1), height: size * ROWS + GAP * (ROWS - 1), alignSelf: "center" }}
      accessible
      accessibilityLabel={everywhere ? "Sold nationwide" : `Sold in ${affected.length} states`}
    >
      {Object.entries(GRID).map(([code, [row, col]]) => {
        const hit = everywhere || on.has(code);
        return (
          <View
            key={code}
            style={[
              styles.tile,
              { width: size, height: size, left: col * (size + GAP), top: row * (size + GAP), backgroundColor: hit ? "#E24B4A" : "#E9EEEA" },
            ]}
          >
            <Text style={[styles.code, { color: hit ? "#FFFFFF" : "#8A9A8D", fontSize: Math.max(7, Math.min(rf(9), size * 0.38)) }]}>
              {code}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: "absolute", borderRadius: rp(5), alignItems: "center", justifyContent: "center" },
  code: { fontFamily: Fonts.pageTitle },
});
