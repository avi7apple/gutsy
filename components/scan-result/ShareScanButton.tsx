import { ScanResultColors } from "@/constants/theme";
import { track } from "@/lib/analytics";
import type { ProductInsight } from "@/types/product-scan";
import { DesignIcon } from "./DesignIcons";
import * as Sharing from "expo-sharing";
import React, { useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import ViewShot, { type ViewShotRef } from "react-native-view-shot";
import { ShareCard } from "./ShareCard";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";

interface ShareScanButtonProps {
  insight: ProductInsight;
  /** "icon" = the round share button in the page header. */
  variant?: "button" | "icon";
}

/**
 * Renders ShareCard off-screen (invisible but laid out, so it can be
 * captured), then on tap captures it as a PNG and opens the native share
 * sheet. Free organic growth loop — every share is effectively an ad.
 */
export function ShareScanButton({ insight, variant = "button" }: ShareScanButtonProps) {
  const viewShotRef = useRef<ViewShotRef>(null);
  const [sharing, setSharing] = useState(false);

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert("Sharing unavailable", "Sharing isn't supported on this device.");
        return;
      }

      const capture = viewShotRef.current?.capture;
      if (!capture) throw new Error("Share card is not ready to capture");
      const uri = await capture();

      track("share_tapped", { what: "scan" });
      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        dialogTitle: "Share your scan",
      });
    } catch (error) {
      console.error("[ShareScanButton] Failed to share scan:", error);
      Alert.alert("Couldn't share", "Something went wrong generating the share image. Please try again.");
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      {/* Off-screen (invisible, non-interactive) but still laid out so it can be captured. */}
      <View style={styles.offscreen} pointerEvents="none" collapsable={false}>
        <ViewShot ref={viewShotRef} options={{ format: "png", quality: 1 }}>
          <ShareCard insight={insight} />
        </ViewShot>
      </View>
      {variant === "icon" ? (
        <Pressable
          style={[styles.iconBtn, sharing && styles.shareBtnDisabled]}
          onPress={handleShare}
          disabled={sharing}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Share this scan"
        >
          {sharing ? (
            <ActivityIndicator size="small" color={ScanResultColors.textPrimary} />
          ) : (
            <DesignIcon name="share" color={ScanResultColors.textPrimary} size={rp(19)} />
          )}
        </Pressable>
      ) : (
        <Pressable
          style={[styles.shareBtn, sharing && styles.shareBtnDisabled]}
          onPress={handleShare}
          disabled={sharing}
        >
          {sharing ? (
            <ActivityIndicator size="small" color={ScanResultColors.primary} />
          ) : (
            <DesignIcon name="share" color={ScanResultColors.primary} size={rp(20)} />
          )}
          <Text style={styles.shareText}>Share this scan</Text>
        </Pressable>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  offscreen: {
    position: "absolute",
    opacity: 0,
    zIndex: -1,
  },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(8),
    height: rs(52),
    borderRadius: rs(14),
    backgroundColor: ScanResultColors.card,
    borderWidth: 1.5,
    borderColor: ScanResultColors.primary,
  },
  shareBtnDisabled: { opacity: 0.6 },
  iconBtn: {
    width: rs(44),
    height: rs(44),
    borderRadius: rs(22),
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E8E4",
    alignItems: "center",
    justifyContent: "center",
  },
  shareText: {
    fontSize: rf(15),
    fontWeight: "600",
    color: ScanResultColors.primary,
  },
});
