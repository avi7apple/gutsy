import { ScanHistory } from "@/components/history/ScanHistory";
import { ShoppingHistory } from "@/components/history/ShoppingHistory";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { useActiveTrip } from "@/lib/trip/use-active-trip";
import { useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rp } from "@/lib/hooks/use-responsive";

export type HistorySegment = "scans" | "shopping";

const SEGMENTS: { id: HistorySegment; label: string }[] = [
  { id: "scans", label: "Scans" },
  { id: "shopping", label: "Shopping" },
];

function parseSegment(value: string | string[] | undefined): HistorySegment | null {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "scans" || v === "shopping" ? v : null;
}

/**
 * History tab: scan history and shopping history in one place. Shopping mode
 * (start a trip, trip in progress, haul photos) lives in the Shopping half.
 * Open it on a given half with `/(tabs)/history?segment=shopping`; add
 * `filter=saved` to open Scans on the ★ Saved filter.
 */
export default function HistoryTab() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ segment?: string; filter?: string }>();
  const trip = useActiveTrip();
  const [segment, setSegment] = useState<HistorySegment>(() => parseSegment(params.segment) ?? "scans");

  // A link can switch halves while the tab is already mounted.
  useEffect(() => {
    const requested = parseSegment(params.segment);
    if (requested) setSegment(requested);
  }, [params.segment]);

  const header = (
    <View>
      <Text style={styles.title}>History</Text>
      <View style={styles.segmented} accessibilityRole="tablist">
        {SEGMENTS.map(({ id, label }) => {
          const selected = segment === id;
          return (
            <Pressable
              key={id}
              style={[styles.segment, selected && styles.segmentSelected]}
              onPress={() => setSegment(id)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={id === "shopping" && trip ? `${label}, trip in progress` : label}
            >
              <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{label}</Text>
              {id === "shopping" && trip ? <View style={[styles.tripDot, selected && styles.tripDotOnSelected]} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      {/* Both halves stay mounted so switching is instant and keeps each one's
          search, filters and scroll position. */}
      <View style={segment === "scans" ? styles.pane : styles.hidden}>
        <ScanHistory header={header} requestedFilter={params.filter === "saved" ? "favorites" : undefined} />
      </View>
      <View style={segment === "shopping" ? styles.pane : styles.hidden}>
        <ShoppingHistory header={header} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  pane: { flex: 1 },
  hidden: { display: "none" },
  title: { fontFamily: Fonts.pageTitle, fontSize: rp(28), color: Colors.text },
  segmented: {
    flexDirection: "row",
    marginTop: rp(16),
    padding: rp(4),
    borderRadius: rp(14),
    backgroundColor: ScanResultColors.neutralBg,
    borderWidth: 1,
    borderColor: ScanResultColors.border,
  },
  segment: {
    flex: 1,
    minHeight: rp(40),
    borderRadius: rp(10),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(6),
  },
  segmentSelected: { backgroundColor: Colors.primary },
  segmentText: { fontFamily: Fonts.button, fontSize: rp(14), color: Colors.textSecondary },
  segmentTextSelected: { color: "#FFFFFF" },
  tripDot: { width: rp(7), height: rp(7), borderRadius: rp(4), backgroundColor: ScanResultColors.riskGreen },
  tripDotOnSelected: { backgroundColor: "#B7E08F" },
});
