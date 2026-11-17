import { DiscoverProfileContentSkeleton } from "@/components/discover/profile/DiscoverProfileSkeleton";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { useDiscoverSafetyPagination } from "@/lib/hooks/use-discover-safety-pagination";
import type { DiscoverNotableCase } from "@/lib/discover-notable-cases";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { BrandReport } from "@/lib/product-recalls";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, type MutableRefObject } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { DiscoverCaseRow } from "./DiscoverNotableCasesSection";
import { DiscoverRecallRow } from "./DiscoverRecallSection";
import { discoverSafetyThumbnailInset } from "./DiscoverSafetyThumbnail";

interface DiscoverSafetyTabContentProps {
  activeRecalls: BrandReport[];
  pastRecalls: BrandReport[];
  recallHistory: BrandReport[];
  notableCases: DiscoverNotableCase[];
  isRecallsLoading: boolean;
  /** False when this entity isn't in our FDA-tracking list — an empty result then means "not checked", not "verified clean". */
  isTracked?: boolean;
  /** True when a tracked entity's FDA recall check failed (network/API error) — an empty result then means "couldn't check", not "verified clean". */
  checkFailed?: boolean;
  entityId?: string;
  entityLabel?: string;
  loadMoreRef?: MutableRefObject<(() => void) | null>;
  onRecallPress: (report: BrandReport) => void;
  onCasePress: (notableCase: DiscoverNotableCase) => void;
}

function SectionHeader({
  title,
  count,
  shown,
  subtitle,
}: {
  title: string;
  count?: number;
  shown?: number;
  subtitle?: string;
}) {
  const countLabel =
    count != null && shown != null && shown < count
      ? `${shown} of ${count}`
      : count != null
        ? String(count)
        : undefined;

  return (
    <View style={styles.sectionHeaderBlock}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {countLabel != null ? <Text style={styles.countText}>{countLabel}</Text> : null}
      </View>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

function RecallList({
  recalls,
  entityId,
  onRecallPress,
}: {
  recalls: BrandReport[];
  entityId?: string;
  onRecallPress: (report: BrandReport) => void;
}) {
  return (
    <View style={styles.listCard}>
      {recalls.map((report, index) => (
        <View key={report.recallNumber || `${report.id}-${report.initiatedDate}`}>
          <DiscoverRecallRow
            report={report}
            entityId={entityId}
            onPress={() => onRecallPress(report)}
          />
          {index < recalls.length - 1 ? <View style={styles.divider} /> : null}
        </View>
      ))}
    </View>
  );
}

export function DiscoverSafetyTabContent({
  activeRecalls,
  pastRecalls,
  recallHistory,
  notableCases,
  isRecallsLoading,
  isTracked = true,
  checkFailed = false,
  entityId,
  entityLabel = "this store",
  loadMoreRef,
  onRecallPress,
  onCasePress,
}: DiscoverSafetyTabContentProps) {
  const {
    visibleActiveRecalls,
    visiblePastRecalls,
    visibleCases,
    hasMore,
    hasMoreActive,
    hasMorePast,
    hasMoreCases,
    loadMore,
    activeTotal,
    pastTotal,
    casesTotal,
  } = useDiscoverSafetyPagination({ activeRecalls, pastRecalls, notableCases });

  useEffect(() => {
    if (!loadMoreRef) return;
    loadMoreRef.current = loadMore;
    return () => {
      loadMoreRef.current = null;
    };
  }, [loadMore, loadMoreRef]);

  const hasAnySafetyData = recallHistory.length > 0 || notableCases.length > 0;

  return (
    <View style={styles.wrap}>
      <View style={styles.introCard}>
        <Ionicons name="shield-outline" size={rp(18)} color="#325C3A" />
        <Text style={styles.introText}>
          Full safety history for {entityLabel} — active FDA recalls, past recalls, and notable
          cases. Packaged-food FDA data only; not in-store kitchen items or USDA meat recalls.
        </Text>
      </View>

      <SectionHeader
        title="Active FDA recalls"
        count={isRecallsLoading ? undefined : activeTotal}
        shown={isRecallsLoading ? undefined : visibleActiveRecalls.length}
        subtitle="Ongoing recalls published in the FDA Enforcement Report."
      />

      {isRecallsLoading ? (
        <View style={styles.listCard}>
          <DiscoverProfileContentSkeleton variant="safety" rows={3} />
        </View>
      ) : activeTotal === 0 && !isTracked ? (
        <View style={styles.empty}>
          <Ionicons name="help-circle-outline" size={rp(22)} color={ScanResultColors.textMuted} />
          <Text style={styles.emptyTitle}>Not yet tracked</Text>
          <Text style={styles.emptyBody}>
            We don&apos;t have FDA recall tracking set up for {entityLabel} yet — this isn&apos;t a
            clean bill of health, just not checked.
          </Text>
        </View>
      ) : activeTotal === 0 && checkFailed ? (
        <View style={styles.empty}>
          <Ionicons name="warning-outline" size={rp(22)} color={ScanResultColors.textMuted} />
          <Text style={styles.emptyTitle}>Couldn&apos;t check for recalls</Text>
          <Text style={styles.emptyBody}>
            We weren&apos;t able to reach the FDA recall database for {entityLabel} right now —
            this isn&apos;t a clean bill of health, just an unsuccessful check. Pull to refresh
            to try again.
          </Text>
        </View>
      ) : activeTotal === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="shield-checkmark-outline" size={rp(22)} color={ScanResultColors.textMuted} />
          <Text style={styles.emptyTitle}>No active recalls</Text>
          <Text style={styles.emptyBody}>
            No ongoing FDA recalls matched {entityLabel} right now.
            {pastTotal > 0 ? " See past recalls below for historical context." : ""}
          </Text>
        </View>
      ) : (
        <RecallList
          recalls={visibleActiveRecalls}
          entityId={entityId}
          onRecallPress={onRecallPress}
        />
      )}

      {!isRecallsLoading && pastTotal > 0 ? (
        <>
          <SectionHeader
            title="Past FDA recalls"
            count={pastTotal}
            shown={visiblePastRecalls.length}
            subtitle="Terminated recalls — useful for spotting recurring issues."
          />
          <RecallList
            recalls={visiblePastRecalls}
            entityId={entityId}
            onRecallPress={onRecallPress}
          />
        </>
      ) : null}

      {!isRecallsLoading && recallHistory.length > 0 ? (
        <Text style={styles.attribution}>
          FDA recall history: {recallHistory.length} record
          {recallHistory.length === 1 ? "" : "s"} via openFDA
        </Text>
      ) : null}

      {casesTotal > 0 ? (
        <>
          <SectionHeader
            title="Notable cases"
            count={casesTotal}
            shown={visibleCases.length}
            subtitle="Outbreaks, settlements, and regulatory actions — curated summaries."
          />
          <View style={styles.listCard}>
            {visibleCases.map((notableCase, index) => (
              <View key={notableCase.id}>
                <DiscoverCaseRow
                  notableCase={notableCase}
                  onPress={() => onCasePress(notableCase)}
                />
                {index < visibleCases.length - 1 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </View>
          <Text style={styles.attribution}>
            Summaries for education. See source links for full details.
          </Text>
        </>
      ) : null}

      {!isRecallsLoading && !hasAnySafetyData ? (
        <Text style={styles.attribution}>
          No FDA recall history or notable cases on file for {entityLabel} yet.
        </Text>
      ) : null}

      {!isRecallsLoading && hasMore ? (
        <View style={styles.loadMoreHint}>
          <ActivityIndicator size="small" color="#325C3A" />
          <Text style={styles.loadMoreText}>
            {hasMoreActive
              ? "Scroll for more active recalls"
              : hasMorePast
                ? "Scroll for more past recalls"
                : hasMoreCases
                  ? "Scroll for more notable cases"
                  : "Scroll for more"}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: rs(2),
  },
  introCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: rs(10),
    backgroundColor: "#F3F7F4",
    borderRadius: rs(12),
    padding: rs(12),
    marginBottom: rs(8),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#DDE8E0",
  },
  introText: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textSecondary,
    lineHeight: rf(17),
  },
  sectionHeaderBlock: {
    marginTop: rs(8),
    marginBottom: rs(10),
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
    letterSpacing: rp(0.5),
    textTransform: "uppercase",
  },
  sectionSubtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    color: ScanResultColors.textMuted,
    lineHeight: rf(15),
    marginTop: rs(4),
  },
  countText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
  },
  listCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: rs(12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E8E4DD",
    paddingHorizontal: rs(14),
    overflow: "hidden",
  },
  empty: {
    paddingVertical: rs(28),
    alignItems: "center",
    gap: rs(6),
  },
  emptyTitle: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: "#1A1A1A",
  },
  emptyBody: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: ScanResultColors.textMuted,
    lineHeight: rf(18),
    textAlign: "center",
    paddingHorizontal: rs(20),
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#ECEAE4",
    marginLeft: discoverSafetyThumbnailInset,
  },
  attribution: {
    fontFamily: Fonts.body,
    fontSize: rf(11),
    color: ScanResultColors.textMuted,
    lineHeight: rf(15),
    marginTop: rs(8),
    marginBottom: rs(4),
  },
  loadMoreHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    paddingVertical: rs(16),
  },
  loadMoreText: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: ScanResultColors.textMuted,
  },
});
