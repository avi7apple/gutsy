import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, ShareCard } from "@/components/haul/ShareCards";
import { track } from "@/lib/analytics";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import {
  availableShareStyles,
  buildShareModel,
  shareScreenTagline,
  type ShareStyle,
} from "@/lib/haul/share-model";
import type { Haul } from "@/lib/haul/types";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Sharing from "expo-sharing";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ViewShot, { type ViewShotRef } from "react-native-view-shot";
import { rp } from "@/lib/hooks/use-responsive";

const STYLE_LABEL: Record<ShareStyle, string> = { receipt: "Receipt", forest: "Forest", swap: "Swap" };
const STYLE_SWATCH: Record<ShareStyle, string> = { receipt: "#EFE6D2", forest: "#1F3A26", swap: "#E24B4A" };
const PAGE_GAP = rp(16);
/** Share anyway if product photos haven't loaded by then (slow Open Food Facts CDN). */
const PHOTO_WAIT_MS = 8000;

interface Props {
  haul: Haul;
  /** All saved hauls, newest first — for trip number, trend and personal best. */
  hauls: Haul[];
  onClose: () => void;
  onDelete: () => void;
}

/** "Share your cart": swipe between story cards, then share the chosen one as a 9:16 PNG. */
export function HaulShareView({ haul, hauls, onClose, onDelete }: Props) {
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const model = useMemo(() => buildShareModel(haul, hauls), [haul, hauls]);
  const styles_ = useMemo(() => availableShareStyles(model), [model]);
  const [index, setIndex] = useState(() => Math.max(styles_.indexOf(model.defaultStyle), 0));
  const [showItemScores, setShowItemScores] = useState(true);
  const [sharing, setSharing] = useState(false);
  const pagerRef = useRef<ScrollView>(null);
  // Chip taps scroll the pager themselves; their scroll-end must not re-pick a page.
  const programmaticScroll = useRef(false);
  const shotRef = useRef<ViewShotRef>(null);
  const style = styles_[Math.min(index, styles_.length - 1)];

  // The Swap card's photos load from the network; capturing before they draw
  // would share placeholders. Count loads on the offscreen copy being captured.
  const [photosLoaded, setPhotosLoaded] = useState(0);
  const [photoWaitOver, setPhotoWaitOver] = useState(false);
  useEffect(() => {
    setPhotosLoaded(0);
    setPhotoWaitOver(false);
    if (style !== "swap") return;
    const timer = setTimeout(() => setPhotoWaitOver(true), PHOTO_WAIT_MS);
    return () => clearTimeout(timer);
  }, [style]);
  const cardReady = style !== "swap" || photosLoaded >= 2 || photoWaitOver;

  // Card preview fills what's left after header, chips, toggle and button.
  const scale = Math.min(0.72, (winH - insets.top - insets.bottom - 330) / SHARE_CARD_HEIGHT);
  const pageW = SHARE_CARD_WIDTH * scale;
  const sidePad = (winW - pageW) / 2;

  // Starting page, captured once: a contentOffset prop that changes with the
  // selection gets re-applied mid-animation on iOS and lands on the wrong card.
  const initialOffset = useRef({ x: index * (pageW + PAGE_GAP), y: 0 }).current;

  const goTo = (i: number) => {
    if (i === index) return;
    setIndex(i);
    programmaticScroll.current = true;
    pagerRef.current?.scrollTo({ x: i * (pageW + PAGE_GAP), animated: true });
    void Haptics.selectionAsync();
  };

  const onPagerEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (programmaticScroll.current) {
      programmaticScroll.current = false;
      return;
    }
    const i = Math.round(e.nativeEvent.contentOffset.x / (pageW + PAGE_GAP));
    if (i !== index) {
      setIndex(Math.min(Math.max(i, 0), styles_.length - 1));
      void Haptics.selectionAsync();
    }
  };

  const handleShare = async () => {
    if (sharing || !cardReady) return;
    setSharing(true);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert("Sharing unavailable", "Sharing isn't supported on this device.");
        return;
      }
      const capture = shotRef.current?.capture;
      if (!capture) throw new Error("Card is not ready to capture");
      const uri = await capture();
      track("share_tapped", { what: "cart" });
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Share your cart", UTI: "public.png" });
    } catch (error) {
      console.error("[haul] share failed:", error);
      Alert.alert("Couldn't share", "Something went wrong generating the image. Please try again.");
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={12} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={rp(26)} color={Colors.text} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>Share your cart</Text>
          <Text style={styles.tagline} numberOfLines={1}>
            {shareScreenTagline(model)}
          </Text>
        </View>
        <Pressable onPress={onDelete} hitSlop={12} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Delete this trip">
          <Ionicons name="trash-outline" size={rp(21)} color={Colors.textMuted} />
        </Pressable>
      </View>

      <View style={styles.middle}>
      <ScrollView
        ref={pagerRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={pageW + PAGE_GAP}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: sidePad, gap: PAGE_GAP, paddingVertical: rp(14) }}
        contentOffset={initialOffset}
        onMomentumScrollEnd={onPagerEnd}
        onScrollBeginDrag={() => {
          programmaticScroll.current = false;
        }}
        style={styles.pager}
      >
        {styles_.map((s, i) => (
          <Pressable
            key={s}
            onPress={() => goTo(i)}
            style={[styles.page, { width: pageW, height: SHARE_CARD_HEIGHT * scale }, i !== index && styles.pageDim]}
            accessibilityRole="button"
            accessibilityLabel={`${STYLE_LABEL[s]} card`}
            accessibilityState={{ selected: i === index }}
          >
            <View
              style={{
                position: "absolute",
                width: SHARE_CARD_WIDTH,
                height: SHARE_CARD_HEIGHT,
                transform: [{ scale }],
                left: -(SHARE_CARD_WIDTH * (1 - scale)) / 2,
                top: -(SHARE_CARD_HEIGHT * (1 - scale)) / 2,
              }}
            >
              <ShareCard style={s} model={model} showItemScores={showItemScores} />
            </View>
          </Pressable>
        ))}
      </ScrollView>

      {styles_.length > 1 ? (
        <View style={styles.dots} accessibilityElementsHidden>
          {styles_.map((s, i) => (
            <View key={s} style={[styles.dot, i === index && styles.dotOn]} />
          ))}
        </View>
      ) : null}

      <View style={styles.chips}>
        {styles_.map((s, i) => (
          <Pressable
            key={s}
            onPress={() => goTo(i)}
            style={[styles.chip, i === index && styles.chipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
          >
            <View style={[styles.swatch, { backgroundColor: STYLE_SWATCH[s] }, i === index && styles.swatchOn]} />
            <Text style={[styles.chipText, i === index && styles.chipTextOn]}>{STYLE_LABEL[s]}</Text>
          </Pressable>
        ))}
      </View>

      {style !== "swap" && model.lines.length > 0 ? (
        <View style={styles.toggle}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>Show item scores</Text>
            <Text style={styles.toggleSub}>Hide them to share just your total</Text>
          </View>
          <Switch
            value={showItemScores}
            onValueChange={setShowItemScores}
            trackColor={{ true: Colors.primary, false: "#D8DED9" }}
            accessibilityLabel="Show item scores"
          />
        </View>
      ) : null}

      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          style={[styles.primaryBtn, (sharing || !cardReady) && { opacity: 0.6 }]}
          onPress={handleShare}
          disabled={sharing || !cardReady}
          accessibilityRole="button"
          accessibilityHint="Opens the share sheet: Instagram Stories, Messages, Save Image and more"
        >
          {sharing || !cardReady ? (
            <>
              <ActivityIndicator size="small" color="#FFFFFF" />
              {!cardReady ? <Text style={styles.primaryBtnText}>Preparing your card…</Text> : null}
            </>
          ) : (
            <>
              <Ionicons name="logo-instagram" size={rp(20)} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Share to Stories</Text>
            </>
          )}
        </Pressable>
        <Text style={styles.trust}>Only product names and scores are shared. Never your name.</Text>
      </View>

      {/* Full-size copy, invisible but laid out, so the PNG is always 360x640. */}
      <View style={styles.offscreen} pointerEvents="none" collapsable={false}>
        <ViewShot key={style} ref={shotRef} options={{ format: "png", quality: 1 }}>
          <ShareCard
            style={style}
            model={model}
            showItemScores={showItemScores}
            onImageLoad={() => setPhotosLoaded((n) => n + 1)}
          />
        </ViewShot>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F6F3EC" },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: rp(12), paddingTop: rp(8) },
  headerBtn: { width: rp(44), height: rp(44), alignItems: "center", justifyContent: "center" },
  headerText: { flex: 1, alignItems: "center" },
  title: { fontFamily: Fonts.pageTitle, fontSize: rp(17), color: Colors.text },
  tagline: { fontFamily: Fonts.body, fontSize: rp(12), color: Colors.textSecondary, marginTop: rp(1) },
  middle: { flex: 1, justifyContent: "center" },
  pager: { flexGrow: 0 },
  page: {
    borderRadius: rp(18),
    overflow: "hidden",
    shadowColor: "#1F3A26",
    shadowOpacity: 0.22,
    shadowRadius: rp(18),
    shadowOffset: { width: 0, height: rp(12) },
    backgroundColor: "#FFFFFF",
  },
  pageDim: { opacity: 0.55 },
  dots: { flexDirection: "row", justifyContent: "center", gap: rp(6) },
  dot: { width: rp(6), height: rp(6), borderRadius: rp(3), backgroundColor: "#CFCAB8" },
  dotOn: { width: rp(18), backgroundColor: "#1F3A26" },
  chips: { flexDirection: "row", justifyContent: "center", gap: rp(8), marginTop: rp(12) },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(6),
    height: rp(36),
    paddingHorizontal: rp(14),
    borderRadius: rp(999),
    borderWidth: 1,
    borderColor: "#E2DED2",
    backgroundColor: "#FFFFFF",
  },
  chipOn: { backgroundColor: "#1F3A26", borderColor: "#1F3A26" },
  swatch: { width: rp(12), height: rp(12), borderRadius: rp(6), borderWidth: 1, borderColor: "rgba(0,0,0,0.12)" },
  swatchOn: { borderColor: "rgba(255,255,255,0.7)" },
  chipText: { fontFamily: Fonts.button, fontSize: rp(13), color: "#3D4D40" },
  chipTextOn: { color: "#FFFFFF" },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    marginHorizontal: rp(20),
    marginTop: rp(12),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    borderRadius: rp(14),
    paddingHorizontal: rp(14),
    paddingVertical: rp(10),
  },
  toggleTitle: { fontFamily: Fonts.button, fontSize: rp(14), color: Colors.text },
  toggleSub: { fontFamily: Fonts.body, fontSize: rp(12), color: Colors.textSecondary, marginTop: rp(1) },
  footer: { paddingHorizontal: rp(20), paddingTop: rp(12), gap: rp(8) },
  primaryBtn: {
    height: rp(56),
    borderRadius: rp(18),
    backgroundColor: Colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rp(10),
  },
  primaryBtnText: { fontFamily: Fonts.button, fontSize: rp(16), color: "#FFFFFF" },
  trust: { fontFamily: Fonts.body, fontSize: rp(11), color: ScanResultColors.textMuted, textAlign: "center" },
  offscreen: { position: "absolute", opacity: 0, zIndex: -1, left: 0, top: 0 },
});
