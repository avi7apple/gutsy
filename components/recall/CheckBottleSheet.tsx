import { DesignIcon } from "@/components/scan-result/DesignIcons";
import { track } from "@/lib/analytics";
import { Fonts, ScanResultColors } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { RecallDetails } from "@/lib/product-recalls";
import { checkLot, normalizeCode, parseLots, splitProducts, type LotCheck } from "@/lib/recall-detail-model";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useState } from "react";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useAnimatedKeyboard, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import {
  Pressable,
  useWindowDimensions,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SECONDARY = "#5F6E62";
const OTHER = "__other__";

type Outcome = "match" | "not-listed" | "not-part" | "unknown";

interface Props {
  visible: boolean;
  details: RecallDetails;
  onClose: () => void;
  onOpenOfficial: () => void;
}

/**
 * The answer to "is the one I own affected?". It only ever says a code matches or is not on the
 * FDA's list; it never says a product is safe, because the list can be incomplete.
 */
export function CheckBottleSheet({ visible, details, onClose, onOpenOfficial }: Props) {
  const insets = useSafeAreaInsets();
  // Lifts the sheet above the keyboard (KeyboardAvoidingView mis-measures inside this page).
  const keyboard = useAnimatedKeyboard();
  const typing = useSharedValue(0);
  const liftStyle = useAnimatedStyle(() => ({ paddingBottom: keyboard.height.value * typing.value }));
  // A fixed cap in points: a percentage max-height against an auto-height parent collapses the sheet.
  const { height: windowHeight } = useWindowDimensions();
  const products = useMemo(() => splitProducts(details.productDescription), [details.productDescription]);
  const parsed = useMemo(() => parseLots(details.codeInfo), [details.codeInfo]);

  const [selected, setSelected] = useState<string | null>(null);
  const [lot, setLot] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Whether people actually check their package, and how often it matches.
  useEffect(() => {
    if (outcome) track("recall_lot_checked", { outcome, recall_number: details.recallNumber || null });
  }, [outcome, details.recallNumber]);
  const [hint, setHint] = useState<string | null>(null);

  // Start fresh for every recall, so an answer about one is never shown under another.
  useEffect(() => {
    setSelected(null);
    setLot("");
    setOutcome(null);
    setHint(null);
  }, [details.recallNumber, details.codeInfo]);

  useEffect(() => {
    if (!visible) {
      setSelected(null);
      setLot("");
      setOutcome(null);
      setHint(null);
    }
  }, [visible]);

  const matchedLot = useMemo(() => {
    const typed = normalizeCode(lot);
    return parsed.lots.find((l) => normalizeCode(l.code) === typed || (typed.length >= 5 && normalizeCode(l.code).includes(typed)));
  }, [lot, parsed.lots]);

  const run = () => {
    setHint(null);
    if (products.length >= 2 && !selected) {
      setHint("Pick which product you have first.");
      return;
    }
    if (selected === OTHER) {
      setOutcome("not-part");
      return;
    }
    if (!parsed.reliable) {
      setOutcome("unknown");
      return;
    }
    const result: LotCheck = checkLot(lot, details.codeInfo);
    if (result === "too-short") {
      setHint("Enter the full lot code from the package.");
      return;
    }
    setOutcome(result === "match" ? "match" : result === "no-match" ? "not-listed" : "unknown");
    void Haptics.notificationAsync(
      result === "match" ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success,
    ).catch(() => undefined);
  };

  const reset = () => {
    setOutcome(null);
    setLot("");
    setHint(null);
  };

  if (!visible) return null;

  return (
    // An overlay inside the page, not a native Modal: this page is itself a presented sheet, and a
    // second native modal on top of it mis-sizes.
    <View style={styles.root} pointerEvents="box-none">
      <Animated.View style={styles.scrim} entering={FadeIn.duration(300)} exiting={FadeOut.duration(220)}>
        <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View style={liftStyle} pointerEvents="box-none">
        <Animated.View
          entering={SlideInDown.duration(380).easing(Easing.bezier(0.22, 1, 0.36, 1))}
          exiting={SlideOutDown.duration(240).easing(Easing.bezier(0.4, 0, 0.6, 1))}
          style={[styles.sheet, { maxHeight: windowHeight * 0.86, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
        >
            <View style={styles.grabber} />
            <View style={styles.headerRow}>
              <Text style={styles.title}>Check my product</Text>
              <Pressable onPress={onClose} hitSlop={10} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
                <DesignIcon name="x" color="#1A1A1A" size={rp(16)} />
              </Pressable>
            </View>

            <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
              {outcome ? (
                <Result
                  outcome={outcome}
                  lotText={matchedLot?.code ?? lot.trim()}
                  note={matchedLot?.note}
                  onAgain={reset}
                  onOfficial={onOpenOfficial}
                />
              ) : (
                <>
                  {products.length >= 2 ? (
                    <View style={styles.group}>
                      <Text style={styles.eyebrow}>1 · Which product?</Text>
                      <View style={styles.chips}>
                        {[...products, "Something else"].map((p) => {
                          const value = p === "Something else" ? OTHER : p;
                          const on = selected === value;
                          return (
                            <Pressable
                              key={p}
                              onPress={() => setSelected(value)}
                              style={[styles.chip, on && styles.chipOn]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: on }}
                            >
                              <Text style={[styles.chipText, on && styles.chipTextOn]}>{p}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {selected !== OTHER && parsed.reliable ? (
                    <View style={styles.group}>
                      <Text style={styles.eyebrow}>{products.length >= 2 ? "2 · Lot code" : "Lot code"}</Text>
                      <TextInput
                        value={lot}
                        onChangeText={(v) => {
                          setLot(v);
                          setHint(null);
                        }}
                        placeholder={parsed.lots[0]?.code ?? "Lot code"}
                        placeholderTextColor="#9AA79D"
                        autoCapitalize="characters"
                        autoCorrect={false}
                        returnKeyType="done"
                        onSubmitEditing={run}
                        onFocus={() => (typing.value = 1)}
                        onBlur={() => (typing.value = 0)}
                        style={styles.input}
                        accessibilityLabel="Lot code"
                      />
                      <Text style={styles.help}>Printed on the package, usually next to the best-by date.</Text>
                    </View>
                  ) : null}

                  {selected !== OTHER && !parsed.reliable ? (
                    <Text style={styles.help}>
                      The FDA didn&apos;t list specific lot codes for this recall, so we can&apos;t match one for you.
                      {details.codeInfo.trim() && details.codeInfo.trim().length <= 240
                        ? ` It describes what's affected like this: ${details.codeInfo.trim()}`
                        : ""}
                    </Text>
                  ) : null}

                  {hint ? <Text style={styles.hint}>{hint}</Text> : null}

                  <Pressable style={styles.cta} onPress={run} accessibilityRole="button">
                    <Text style={styles.ctaText}>{parsed.reliable || selected === OTHER ? "Check" : "See what to do"}</Text>
                  </Pressable>
                </>
              )}
            </ScrollView>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function Result({
  outcome,
  lotText,
  note,
  onAgain,
  onOfficial,
}: {
  outcome: Outcome;
  lotText: string;
  note?: string;
  onAgain: () => void;
  onOfficial: () => void;
}) {
  if (outcome === "match") {
    return (
      <View style={[styles.result, { backgroundColor: "#C62F2E" }]}>
        <View style={styles.resultHead}>
          <View style={[styles.resultIcon, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
            <DesignIcon name="alert" color="#FFFFFF" size={rp(20)} strokeWidth={2.4} />
          </View>
          <View style={styles.resultText}>
            <Text style={[styles.resultTitle, { color: "#FFFFFF" }]}>Yes, this product is recalled</Text>
            <Text style={[styles.resultSub, { color: "#FFE3E2" }]}>
              Lot {lotText.toUpperCase()}
              {note ? ` · ${note}` : ""}
            </Text>
          </View>
        </View>
        <View style={styles.resultLines}>
          <View style={styles.line}>
            <DesignIcon name="x" color="#FFFFFF" size={rp(16)} strokeWidth={2.4} />
            <Text style={[styles.lineText, { color: "#FFFFFF" }]}>Don&apos;t eat it</Text>
          </View>
          <View style={styles.line}>
            <DesignIcon name="refund" color="#FFFFFF" size={rp(16)} />
            <Text style={[styles.lineText, { color: "#FFFFFF" }]}>Return it to the store, or throw it away</Text>
          </View>
        </View>
        <View style={styles.resultButtons}>
          <Pressable style={[styles.resultBtn, { backgroundColor: "#FFFFFF" }]} onPress={onAgain} accessibilityRole="button">
            <Text style={[styles.resultBtnText, { color: "#C62F2E" }]}>Check another</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const config =
    outcome === "not-listed"
      ? {
          bg: "#EAF3DE",
          icon: "check" as const,
          iconBg: "#3B6D11",
          title: "Not on the recall list",
          body: `Lot ${lotText.toUpperCase()} isn't one of the lot codes the FDA listed for this recall. The FDA's list can be incomplete, so if you're unsure, check the official notice.`,
          ink: "#1F3A26",
          sub: "#27500A",
        }
      : outcome === "not-part"
        ? {
            bg: "#EAF3DE",
            icon: "check" as const,
            iconBg: "#3B6D11",
            title: "Not one of the recalled products",
            body: "Only the products listed on this page are part of this recall.",
            ink: "#1F3A26",
            sub: "#27500A",
          }
        : {
            bg: "#FCF0DC",
            icon: "alert" as const,
            iconBg: "#B26A00",
            title: "We can't check this one for you",
            body: "The FDA didn't list specific lot codes for this recall. Compare your package with the official notice to be sure.",
            ink: "#5A3A05",
            sub: "#7A4A06",
          };

  return (
    <View style={[styles.result, { backgroundColor: config.bg }]}>
      <View style={styles.resultHead}>
        <View style={[styles.resultIcon, { backgroundColor: config.iconBg }]}>
          <DesignIcon name={config.icon} color="#FFFFFF" size={rp(20)} strokeWidth={2.6} />
        </View>
        <View style={styles.resultText}>
          <Text style={[styles.resultTitle, { color: config.ink }]}>{config.title}</Text>
          <Text style={[styles.resultBody, { color: config.sub }]}>{config.body}</Text>
        </View>
      </View>
      <View style={styles.resultButtons}>
        <Pressable style={[styles.resultBtn, { backgroundColor: "#FFFFFF" }]} onPress={onAgain} accessibilityRole="button">
          <Text style={[styles.resultBtnText, { color: ScanResultColors.primary }]}>Check another</Text>
        </Pressable>
        <Pressable style={[styles.resultBtn, { backgroundColor: "rgba(0,0,0,0.06)" }]} onPress={onOfficial} accessibilityRole="link">
          <Text style={[styles.resultBtnText, { color: config.ink }]}>Official notice</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, justifyContent: "flex-end", zIndex: 200 },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,30,22,0.45)" },
  fill: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  sheet: { backgroundColor: ScanResultColors.background, borderTopLeftRadius: rs(28), borderTopRightRadius: rs(28), paddingHorizontal: rs(16), paddingTop: rs(10) },
  grabber: { alignSelf: "center", width: rs(40), height: rp(5), borderRadius: rp(3), backgroundColor: "#D5DCD7" },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: rs(12) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rf(22), letterSpacing: rp(-0.4), color: ScanResultColors.textPrimary },
  close: { width: rs(36), height: rs(36), borderRadius: rs(18), backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E3E8E4", alignItems: "center", justifyContent: "center" },
  body: { gap: rs(16), paddingBottom: rs(8) },
  group: { gap: rs(8) },
  eyebrow: { fontFamily: Fonts.pageTitle, fontSize: rf(11), letterSpacing: rp(1), textTransform: "uppercase", color: SECONDARY },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: rs(6) },
  chip: { minHeight: rp(44), paddingHorizontal: rs(14), borderRadius: rs(22), backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E3E8E4", justifyContent: "center" },
  chipOn: { backgroundColor: ScanResultColors.primary, borderColor: ScanResultColors.primary },
  chipText: { fontFamily: Fonts.scoreNumber, fontSize: rf(13), color: "#1A1A1A" },
  chipTextOn: { color: "#FFFFFF" },
  input: { height: rs(52), paddingHorizontal: rs(14), borderRadius: rs(14), backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: ScanResultColors.primary, fontFamily: Fonts.cardTitle, fontSize: rf(17), letterSpacing: rp(1), color: "#1A1A1A" },
  help: { fontFamily: "Manrope_400Regular", fontSize: rf(12), lineHeight: rf(17), color: SECONDARY },
  hint: { fontFamily: Fonts.cardTitle, fontSize: rf(13), color: "#B26A00" },
  cta: { height: rs(52), borderRadius: rs(14), backgroundColor: ScanResultColors.primary, alignItems: "center", justifyContent: "center" },
  ctaText: { fontFamily: Fonts.scoreNumber, fontSize: rf(15), color: "#FFFFFF" },
  result: { borderRadius: rs(20), padding: rs(16), gap: rs(14) },
  resultHead: { flexDirection: "row", alignItems: "flex-start", gap: rs(12) },
  resultIcon: { width: rs(40), height: rs(40), borderRadius: rs(20), alignItems: "center", justifyContent: "center" },
  resultText: { flex: 1, minWidth: 0 },
  resultTitle: { fontFamily: Fonts.pageTitle, fontSize: rf(17), lineHeight: rf(22) },
  resultSub: { fontFamily: "Manrope_400Regular", fontSize: rf(13), marginTop: rp(2) },
  resultBody: { fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(19), marginTop: rp(3) },
  resultLines: { gap: rs(8) },
  line: { flexDirection: "row", gap: rs(8), alignItems: "flex-start" },
  lineText: { flex: 1, fontFamily: "Manrope_400Regular", fontSize: rf(13), lineHeight: rf(18) },
  resultButtons: { flexDirection: "row", gap: rs(8) },
  resultBtn: { flex: 1, height: rs(44), borderRadius: rs(12), alignItems: "center", justifyContent: "center" },
  resultBtnText: { fontFamily: Fonts.scoreNumber, fontSize: rf(14) },
});
