import { HaulShareView } from "@/components/haul/HaulShareView";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { computeCartScore, displayName, scoredItems } from "@/lib/haul/haul-stats";
import { deleteHaul, listHauls, saveHaul } from "@/lib/haul/haul-store";
import { readHaulPhoto } from "@/lib/haul/read-haul";
import { scoreHaulItems } from "@/lib/haul/score-haul";
import type { Haul, HaulItem } from "@/lib/haul/types";
import { getOnboardingProfile } from "@/lib/onboarding-storage";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rp } from "@/lib/hooks/use-responsive";

type Step = "capture" | "reading" | "review" | "card";

export default function HaulScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id: viewId } = useLocalSearchParams<{ id?: string }>();

  const [step, setStep] = useState<Step>(viewId ? "card" : "capture");
  const [items, setItems] = useState<HaulItem[]>([]);
  const [haul, setHaul] = useState<Haul | null>(null);
  const [allHauls, setAllHauls] = useState<Haul[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const [permission, requestPermission] = useCameraPermissions();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Viewing a saved haul from the Groceries tab.
  useEffect(() => {
    if (!viewId) return;
    let cancelled = false;
    (async () => {
      const all = await listHauls();
      const index = all.findIndex((h) => h.id === viewId);
      if (cancelled) return;
      if (index === -1) {
        router.back();
        return;
      }
      setHaul(all[index]);
      setAllHauls(all);
    })();
    return () => {
      cancelled = true;
    };
  }, [viewId, router]);

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/history?segment=shopping" as never);
  }, [router]);

  const handleCapture = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const photo = await cameraRef.current?.takePictureAsync({
        base64: true,
        quality: 0.5,
        exif: false,
      });
      if (!photo?.base64) throw new Error("Unable to capture photo");

      setProgress(null);
      setStep("reading");

      const raw = await readHaulPhoto(photo.base64);
      if (!mountedRef.current) return;
      if (raw.length === 0) {
        Alert.alert(
          "We couldn't see any groceries",
          "Spread everything out with the labels facing the camera, in good light, and try again.",
        );
        setStep("capture");
        return;
      }

      const profile = await getOnboardingProfile();
      const scored = await scoreHaulItems(raw, profile, (done, total) => {
        if (mountedRef.current) setProgress({ done, total });
      });
      if (!mountedRef.current) return;
      setItems(scored);
      setStep("review");
    } catch (error) {
      console.warn("[haul] capture failed:", error);
      if (!mountedRef.current) return;
      Alert.alert("Couldn't read that photo", "Check your connection and try again.");
      setStep("capture");
    } finally {
      busyRef.current = false;
    }
  }, []);

  const handleRemove = (itemId: string) => setItems((prev) => prev.filter((i) => i.id !== itemId));

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name || adding) return;
    setAdding(true);
    try {
      const profile = await getOnboardingProfile();
      const [added] = await scoreHaulItems([{ name, brand: null, kind: "packaged" }], profile);
      if (!mountedRef.current) return;
      setItems((prev) => [...prev, added]);
      setNewName("");
    } finally {
      if (mountedRef.current) setAdding(false);
    }
  };

  const handleConfirm = async () => {
    if (items.length === 0) return;
    const next: Haul = {
      id: `${Date.now()}`,
      createdAt: new Date().toISOString(),
      items,
      cartScore: computeCartScore(items),
    };
    try {
      await saveHaul(next);
    } catch (error) {
      console.warn("[haul] save failed:", error);
      Alert.alert("Couldn't save this haul", "You can still share the card.");
    }
    setAllHauls(await listHauls());
    setHaul(next);
    setStep("card");
  };

  const handleDelete = () => {
    if (!haul) return;
    Alert.alert("Delete this haul?", "This removes it from your History.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteHaul(haul.id);
          leave();
        },
      },
    ]);
  };

  // ── Capture ────────────────────────────────────────────────────────────
  if (step === "capture") {
    if (!permission) {
      return <View style={styles.camera} />;
    }
    if (!permission.granted) {
      return (
        <View style={[styles.centered, { paddingTop: insets.top }]}>
          <StatusBar style="dark" />
          <Ionicons name="camera-outline" size={rp(48)} color={Colors.textMuted} />
          <Text style={styles.centerTitle}>Camera access needed</Text>
          <Text style={styles.centerBody}>Gutsy needs the camera to read your groceries.</Text>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
          >
            <Text style={styles.primaryBtnText}>
              {permission.canAskAgain ? "Allow camera" : "Open Settings"}
            </Text>
          </Pressable>
          <Pressable onPress={leave} style={styles.textBtn}>
            <Text style={styles.textBtnText}>Not now</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.camera}>
        <StatusBar style="light" />
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
        <View style={[styles.cameraTop, { paddingTop: insets.top + 12 }]}>
          <Pressable
            onPress={leave}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={rp(24)} color="#FFFFFF" />
          </Pressable>
        </View>
        <View style={[styles.cameraBottom, { paddingBottom: insets.bottom + 24 }]}>
          <Text style={styles.cameraHint}>Lay your groceries out with the labels facing up</Text>
          <Pressable
            onPress={handleCapture}
            style={styles.shutter}
            accessibilityRole="button"
            accessibilityLabel="Take photo of groceries"
          >
            <View style={styles.shutterInner} />
          </Pressable>
        </View>
      </View>
    );
  }

  // ── Reading ────────────────────────────────────────────────────────────
  if (step === "reading") {
    return (
      <View style={styles.centered}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.centerTitle}>{progress ? "Scoring your items" : "Reading your groceries"}</Text>
        <Text style={styles.centerBody}>
          {progress ? `${progress.done} of ${progress.total} checked` : "This takes a few seconds"}
        </Text>
        {progress ? (
          <Text style={styles.centerNote}>
            Your first haul can take a minute. We remember products, so the next one is much faster.
          </Text>
        ) : null}
      </View>
    );
  }

  // ── Review ─────────────────────────────────────────────────────────────
  if (step === "review") {
    const scoredCount = scoredItems(items).length;
    return (
      <KeyboardAvoidingView
        style={[styles.screen, { paddingTop: insets.top }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <StatusBar style="dark" />
        <View style={styles.header}>
          <Pressable
            onPress={() => setStep("capture")}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Retake photo"
          >
            <Ionicons name="chevron-back" size={rp(24)} color={Colors.text} />
          </Pressable>
          <Text style={styles.title}>Check your haul</Text>
          <Text style={styles.subtitle}>
            We found {items.length} item{items.length === 1 ? "" : "s"} · {scoredCount} scored. Remove anything
            wrong, or add what we missed.
          </Text>
        </View>

        <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
          {items.map((item) => {
            const badge = item.score !== null ? getScoreRiskBadgeStyles(item.score) : null;
            return (
              <View key={item.id} style={styles.itemRow}>
                <View style={styles.itemText}>
                  <Text style={styles.itemName} numberOfLines={2}>
                    {displayName(item)}
                  </Text>
                  {item.score === null ? (
                    <Text style={styles.itemNote}>
                      {item.kind === "fresh" ? "Fresh item · not scored" : "Couldn't find a match to score"}
                    </Text>
                  ) : null}
                </View>
                {badge ? (
                  <View style={[styles.itemBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.itemBadgeText, { color: badge.text }]}>{item.score}</Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={() => handleRemove(item.id)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.name}`}
                >
                  <Ionicons name="close-circle" size={rp(24)} color={Colors.textMuted} />
                </Pressable>
              </View>
            );
          })}

          <View style={styles.addRow}>
            <TextInput
              style={styles.addInput}
              value={newName}
              onChangeText={setNewName}
              placeholder="Add something we missed"
              placeholderTextColor={Colors.textMuted}
              returnKeyType="done"
              onSubmitEditing={handleAdd}
              editable={!adding}
            />
            <Pressable
              onPress={handleAdd}
              style={[styles.addBtn, (!newName.trim() || adding) && styles.btnDisabled]}
              disabled={!newName.trim() || adding}
              accessibilityRole="button"
              accessibilityLabel="Add item"
            >
              {adding ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="add" size={rp(22)} color="#FFFFFF" />
              )}
            </Pressable>
          </View>

          {scoredCount === 0 ? (
            <Text style={styles.warn}>
              We couldn&apos;t score any of these. Your card will show the item count only.
            </Text>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <Pressable
            style={[styles.primaryBtn, items.length === 0 && styles.btnDisabled]}
            onPress={handleConfirm}
            disabled={items.length === 0}
          >
            <Text style={styles.primaryBtnText}>Looks right</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    );
  }

  // ── Card ───────────────────────────────────────────────────────────────
  if (!haul) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return <HaulShareView haul={haul} hauls={allHauls} onClose={leave} onDelete={handleDelete} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  centered: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: rp(32),
    gap: rp(10),
  },
  centerTitle: { fontFamily: Fonts.pageTitle, fontSize: rp(22), color: Colors.text, textAlign: "center", marginTop: rp(8) },
  centerBody: { fontFamily: Fonts.body, fontSize: rp(15), color: Colors.textSecondary, textAlign: "center" },

  centerNote: { fontFamily: Fonts.body, fontSize: rp(13), color: Colors.textMuted, textAlign: "center", marginTop: rp(14) },

  camera: { flex: 1, backgroundColor: "#000000" },
  cameraTop: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: rp(20) },
  closeBtn: {
    width: rp(40),
    height: rp(40),
    borderRadius: rp(20),
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  cameraBottom: { position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "center", gap: rp(20) },
  cameraHint: {
    fontFamily: Fonts.productName,
    fontSize: rp(14),
    color: "#FFFFFF",
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: rp(14),
    paddingVertical: rp(8),
    borderRadius: rp(999),
    overflow: "hidden",
  },
  shutter: {
    width: rp(76),
    height: rp(76),
    borderRadius: rp(38),
    borderWidth: 4,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: { width: rp(58), height: rp(58), borderRadius: rp(29), backgroundColor: "#FFFFFF" },

  header: { paddingHorizontal: rp(24), paddingTop: rp(12), paddingBottom: rp(8) },
  title: { fontFamily: Fonts.pageTitle, fontSize: rp(28), color: Colors.text, marginTop: rp(8) },
  subtitle: { fontFamily: Fonts.body, fontSize: rp(14), color: Colors.textSecondary, marginTop: rp(6), lineHeight: rp(20) },

  list: { paddingHorizontal: rp(24), paddingVertical: rp(12), gap: rp(10) },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    backgroundColor: Colors.surface,
    borderRadius: rp(14),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    padding: rp(14),
  },
  itemText: { flex: 1 },
  itemName: { fontFamily: Fonts.productName, fontSize: rp(15), color: Colors.text },
  itemNote: { fontFamily: Fonts.body, fontSize: rp(12), color: Colors.textMuted, marginTop: rp(2) },
  itemBadge: { minWidth: rp(40), height: rp(32), borderRadius: rp(9), alignItems: "center", justifyContent: "center", paddingHorizontal: rp(8) },
  itemBadgeText: { fontFamily: Fonts.scoreNumber, fontSize: rp(15) },

  addRow: { flexDirection: "row", gap: rp(10), marginTop: rp(4) },
  addInput: {
    flex: 1,
    height: rp(48),
    backgroundColor: Colors.surface,
    borderRadius: rp(14),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    paddingHorizontal: rp(14),
    fontFamily: Fonts.body,
    fontSize: rp(15),
    color: Colors.text,
  },
  addBtn: { width: rp(48), height: rp(48), borderRadius: rp(14), backgroundColor: Colors.primary, alignItems: "center", justifyContent: "center" },
  warn: { fontFamily: Fonts.body, fontSize: rp(13), color: ScanResultColors.riskAmberText, marginTop: rp(6) },

  footer: { paddingHorizontal: rp(24), paddingTop: rp(12), gap: rp(4) },
  primaryBtn: {
    height: rp(54),
    borderRadius: rp(16),
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: rp(8),
    alignSelf: "stretch",
  },
  primaryBtnText: { fontFamily: Fonts.button, fontSize: rp(16), color: "#FFFFFF" },
  btnDisabled: { opacity: 0.5 },
  textBtn: { height: rp(44), alignItems: "center", justifyContent: "center" },
  textBtnText: { fontFamily: Fonts.button, fontSize: rp(15), color: Colors.primary },

});
