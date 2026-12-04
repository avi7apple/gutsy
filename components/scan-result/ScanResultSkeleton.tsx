import { Shimmer } from "@/components/SkeletonCard";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs, screen } from "@/lib/hooks/use-responsive";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DesignIcon } from "./DesignIcons";
import { ScanResultCTAs } from "./ScanResultCTAs";
import { H_PAD, SECTION_GAP, cardStyles } from "./scan-result-styles";

const SECONDARY = "#5F6E62";
const IMPACT_LABELS = ["Bloating", "Skin", "Digestion", "Energy"];
const METER_LABELS = ["Poor", "Okay", "Good", "Great"];

/** One line of text: the bar sits inside the real line height, so the block keeps its real size. */
function TextLine({
  width,
  barHeight,
  lineHeight,
  style,
}: {
  width: number | string;
  barHeight: number;
  lineHeight: number;
  style?: object;
}) {
  return (
    <View style={[styles.line, { height: lineHeight }, style]}>
      <Shimmer width={width} height={barHeight} borderRadius={rs(4)} />
    </View>
  );
}

/** What the page already knows from the row that was tapped: shown while the rest loads. */
export type ScanResultPreview = { name: string; brand?: string | null; imageUrl?: string | null };

function ProductCardSkeleton({ preview }: { preview?: ScanResultPreview }) {
  const twoPerRow = screen.width < 360;
  return (
    <View style={[cardStyles.card, styles.productCard]}>
      <View style={styles.topRow}>
        {preview?.imageUrl ? (
          <View style={styles.previewPhoto}>
            <Image
              source={{ uri: preview.imageUrl }}
              style={styles.previewImage}
              contentFit="contain"
              cachePolicy="memory-disk"
              priority="high"
              transition={120}
            />
          </View>
        ) : (
          <Shimmer width={rs(104)} height={rs(104)} borderRadius={rs(18)} />
        )}
        <View style={styles.meta}>
          {preview ? (
            <>
              <Text style={styles.previewName} numberOfLines={3}>
                {preview.name}
              </Text>
              {preview.brand ? (
                <Text style={styles.previewBrand} numberOfLines={1}>
                  {preview.brand}
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <TextLine width="94%" barHeight={rf(19)} lineHeight={rf(29)} />
              <TextLine width="62%" barHeight={rf(19)} lineHeight={rf(29)} />
              <TextLine width="46%" barHeight={rf(11)} lineHeight={rf(19)} style={styles.brand} />
            </>
          )}
          <View style={styles.scoreRow}>
            <Shimmer width={rs(50)} height={rf(36)} borderRadius={rs(8)} />
            <View>
              <Shimmer width={rs(62)} height={rs(26)} borderRadius={rs(13)} />
              <Text style={styles.scoreCaption}>Gut score</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.meter}>
        <View style={styles.meterBar}>
          {METER_LABELS.map((label) => (
            <View key={label} style={styles.meterSegment}>
              <Shimmer height={rs(8)} borderRadius={rs(4)} />
            </View>
          ))}
        </View>
        <View style={styles.meterLabels}>
          {METER_LABELS.map((label) => (
            <Text key={label} style={styles.meterLabel}>
              {label}
            </Text>
          ))}
        </View>
      </View>

      <View>
        <TextLine width="100%" barHeight={rf(12)} lineHeight={rf(22)} />
        <TextLine width="72%" barHeight={rf(12)} lineHeight={rf(22)} />
      </View>

      <View style={styles.recall}>
        <Shimmer width={rs(20)} height={rs(20)} borderRadius={rs(10)} />
        <View style={styles.flex}>
          <TextLine width="48%" barHeight={rf(12)} lineHeight={rf(18)} />
          <TextLine width="74%" barHeight={rf(10)} lineHeight={rf(16)} />
        </View>
      </View>

      <View style={styles.impact}>
        <Text style={styles.impactEyebrow}>For your gut</Text>
        <View style={[styles.impactRow, twoPerRow && styles.impactRowWrap]}>
          {IMPACT_LABELS.map((label) => (
            <View key={label} style={[styles.impactChip, twoPerRow && styles.impactChipHalf]}>
              <Text style={styles.impactLabel} numberOfLines={1}>
                {label}
              </Text>
              <Shimmer width={rs(50)} height={rs(22)} borderRadius={rs(11)} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function FlagCardSkeleton() {
  return (
    <View style={[cardStyles.card, styles.flagCard]}>
      <View style={styles.flagHeader}>
        <TextLine width={rs(130)} barHeight={rf(14)} lineHeight={rf(22)} />
        <Shimmer width={rs(12)} height={rf(12)} borderRadius={rs(4)} />
      </View>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.flagRow, i < 2 && styles.flagRowBorder]}>
          <Shimmer width={rs(36)} height={rs(36)} borderRadius={rs(12)} />
          <View style={styles.flex}>
            <TextLine width="62%" barHeight={rf(13)} lineHeight={rf(19)} />
            <TextLine width="94%" barHeight={rf(9)} lineHeight={rf(16)} style={styles.flagDetail} />
            <TextLine width="70%" barHeight={rf(9)} lineHeight={rf(16)} />
          </View>
          <Shimmer width={rs(48)} height={rs(24)} borderRadius={rs(12)} />
          <DesignIcon name="chevron" size={rp(16)} color="#D5DBD6" />
        </View>
      ))}
    </View>
  );
}

/** Also shown by BestSwapCard while alternatives load, so the card keeps one shape throughout. */
export function BestSwapSkeleton() {
  return (
    <View style={[cardStyles.card, styles.swapCard]}>
      <View style={styles.swapHeader}>
        <View style={styles.flex}>
          <TextLine width="46%" barHeight={rf(14)} lineHeight={rf(22)} />
          <TextLine width="78%" barHeight={rf(10)} lineHeight={rf(16)} style={styles.swapSubtitle} />
        </View>
        <Shimmer width={rs(78)} height={rs(24)} borderRadius={rs(12)} />
      </View>
      <View style={styles.swapRow}>
        {[0, 1].map((i) => (
          <React.Fragment key={i}>
            {i === 1 ? (
              <Shimmer width={rs(36)} height={rs(36)} borderRadius={rs(18)} style={styles.swapArrow} />
            ) : null}
            <View style={styles.swapHalf}>
              <Shimmer height={rs(108)} borderRadius={rs(14)} />
              <View style={styles.swapName}>
                <Shimmer width={rs(46)} height={rs(24)} borderRadius={rs(12)} />
                <View style={styles.flex}>
                  <Shimmer width="86%" height={rf(11)} borderRadius={rs(4)} />
                </View>
              </View>
            </View>
          </React.Fragment>
        ))}
      </View>
      <Shimmer height={rs(48)} borderRadius={rs(14)} />
    </View>
  );
}

function CollapsedCardSkeleton({ titleWidth, subtitleWidth }: { titleWidth: number; subtitleWidth: number }) {
  return (
    <View style={[cardStyles.card, styles.collapsedCard]}>
      <View style={styles.collapsedRow}>
        <View style={styles.flex}>
          <TextLine width={titleWidth} barHeight={rf(13)} lineHeight={rf(20)} />
          <TextLine width={subtitleWidth} barHeight={rf(10)} lineHeight={rf(16)} style={styles.swapSubtitle} />
        </View>
        <DesignIcon name="down" size={rp(18)} color="#D5DBD6" />
      </View>
    </View>
  );
}

/**
 * The results page before its data arrives. It copies ProductScanResultScreen
 * section for section, with the words that never change already in place, so
 * loading only fills in the blanks. Change the two together.
 */
/** The skeleton's cards alone, for a screen that already shows its own header. */
export function ScanResultSkeletonSections({ preview }: { preview?: ScanResultPreview }) {
  return (
    <View accessible accessibilityLabel="Loading scan result" style={styles.sections}>
      <ProductCardSkeleton preview={preview} />
      <FlagCardSkeleton />
      <BestSwapSkeleton />
      <CollapsedCardSkeleton titleWidth={rs(88)} subtitleWidth={rs(150)} />
      <CollapsedCardSkeleton titleWidth={rs(112)} subtitleWidth={rs(130)} />
    </View>
  );
}

export function ScanResultSkeleton({
  onBack,
  onScanAgain,
  preview,
}: {
  onBack: () => void;
  onScanAgain?: () => void;
  preview?: ScanResultPreview;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { paddingTop: insets.top || 8 }]}>
      <View style={styles.header}>
        <Pressable
          style={styles.iconBtn}
          onPress={onBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <DesignIcon name="back" color={ScanResultColors.textPrimary} size={rp(20)} />
        </Pressable>
        <View style={styles.headerActions}>
          <View style={styles.iconBtn}>
            <DesignIcon name="bookmark" color={ScanResultColors.textPrimary} size={rp(19)} />
          </View>
          <View style={styles.iconBtn}>
            <DesignIcon name="share" color={ScanResultColors.textPrimary} size={rp(19)} />
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={false}
      >
        <ScanResultSkeletonSections preview={preview} />
      </ScrollView>

      {onScanAgain ? (
        <LinearGradient
          colors={["rgba(248,249,246,0)", ScanResultColors.background]}
          locations={[0, 0.35]}
          style={[styles.stickyBar, { paddingBottom: 14 + insets.bottom }]}
          pointerEvents="box-none"
        >
          <ScanResultCTAs onScanAgain={onScanAgain} />
        </LinearGradient>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ScanResultColors.background },
  flex: { flex: 1, minWidth: rs(0) },
  line: { justifyContent: "center" },
  header: {
    width: "100%",
    maxWidth: rp(640),
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: H_PAD,
    paddingBottom: rs(8),
    minHeight: rs(52),
  },
  iconBtn: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    backgroundColor: ScanResultColors.card,
    borderWidth: 1,
    borderColor: "#E3E8E4",
    alignItems: "center",
    justifyContent: "center",
  },
  headerActions: { flex: 1, flexDirection: "row", justifyContent: "flex-end", gap: rs(8) },
  scroll: { flex: 1 },
  scrollContent: {
    width: "100%",
    maxWidth: rp(640),
    alignSelf: "center",
    paddingHorizontal: H_PAD,
    paddingTop: rs(8),
  },
  sections: { gap: SECTION_GAP - 6 },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: rs(24),
    paddingHorizontal: H_PAD,
    alignItems: "center",
  },

  productCard: { borderRadius: rs(20), borderColor: "#E8EDEA", gap: rs(16) },
  topRow: { flexDirection: "row", alignItems: "center", gap: rs(14) },
  previewPhoto: {
    width: rs(104),
    height: rs(104),
    borderRadius: rs(18),
    backgroundColor: ScanResultColors.neutralBg,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  previewImage: { width: rs(104), height: rs(104) },
  previewName: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(24),
    lineHeight: rf(29),
    letterSpacing: rp(-0.4),
    color: ScanResultColors.textPrimary,
  },
  previewBrand: { fontFamily: "Manrope_400Regular", fontSize: rf(14), color: SECONDARY, marginTop: rs(2) },
  meta: { flex: 1, minWidth: rs(0) },
  brand: { marginTop: rs(2) },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: rs(8), marginTop: rs(8) },
  scoreCaption: { fontFamily: "Manrope_400Regular", fontSize: rf(11), color: SECONDARY, marginTop: rs(3) },
  meter: { gap: rs(6) },
  meterBar: { flexDirection: "row", gap: rs(4), height: rs(8) },
  meterSegment: { flex: 1 },
  meterLabels: { flexDirection: "row" },
  meterLabel: { flex: 1, textAlign: "center", fontFamily: Fonts.button, fontSize: rf(11), color: SECONDARY },
  recall: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    padding: rs(12),
    borderRadius: rs(14),
    minHeight: rs(48),
    backgroundColor: ScanResultColors.neutralBg,
  },
  impact: { gap: rs(8) },
  impactEyebrow: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(11),
    letterSpacing: rp(1),
    textTransform: "uppercase",
    color: SECONDARY,
  },
  impactRow: { flexDirection: "row", gap: rs(6) },
  impactRowWrap: { flexWrap: "wrap" },
  impactChip: {
    flex: 1,
    minWidth: rs(0),
    gap: rs(5),
    paddingVertical: rs(10),
    paddingHorizontal: rs(8),
    borderRadius: rs(14),
    backgroundColor: ScanResultColors.neutralBg,
    minHeight: rs(44),
  },
  impactChipHalf: { flexBasis: "48%" },
  impactLabel: { fontFamily: Fonts.button, fontSize: rf(11), color: SECONDARY },

  flagCard: { borderRadius: rs(20), paddingVertical: rs(6), paddingHorizontal: rs(16) },
  flagHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: rs(12),
    paddingBottom: rs(4),
  },
  flagRow: { flexDirection: "row", alignItems: "center", gap: rs(12), paddingVertical: rs(12) },
  flagRowBorder: { borderBottomWidth: 1, borderBottomColor: ScanResultColors.divider },
  flagDetail: { marginTop: rs(2) },

  swapCard: { borderRadius: rs(20), padding: rs(16), gap: rs(14) },
  swapHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: rs(10) },
  swapSubtitle: { marginTop: rs(2) },
  swapRow: { flexDirection: "row", alignItems: "flex-start", gap: rs(10) },
  swapHalf: { flex: 1, minWidth: rs(0), gap: rs(8) },
  swapArrow: { marginTop: rs(36) },
  swapName: { flexDirection: "row", alignItems: "center", gap: rs(6) },

  collapsedCard: { borderRadius: rs(20), paddingVertical: rs(4), paddingHorizontal: rs(16) },
  collapsedRow: { flexDirection: "row", alignItems: "center", gap: rs(12), minHeight: rs(64), paddingVertical: rs(10) },
});
