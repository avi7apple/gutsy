import { CachedImage } from "@/components/ui/CachedImage";
import { recoverProductImageUrl } from "@/lib/product-image-recovery";
import { isHeuristicOffImageUrl } from "@/lib/off-image";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, View, type ImageStyle, type StyleProp } from "react-native";
import { rp } from "@/lib/hooks/use-responsive";

type DiscoverProductThumbnailProps = {
  barcode: string;
  name: string;
  brand?: string;
  imageUrl?: string;
  style?: StyleProp<ImageStyle>;
  recyclingKey?: string;
  /** Fires once the photo has drawn (e.g. so a share card can wait before capturing). */
  onLoad?: () => void;
  /** "contain" shows the whole package (shelf tiles); defaults to "cover". */
  contentFit?: "cover" | "contain";
  /** Fade-in (ms) for photos that arrive after the tile has drawn. */
  transition?: number;
};

export function DiscoverProductThumbnail({
  barcode,
  name,
  brand,
  imageUrl,
  style,
  recyclingKey,
  onLoad,
  contentFit = "cover",
  transition = 0,
}: DiscoverProductThumbnailProps) {
  // A direct photo URL is used in the same render as the product it belongs to.
  // Holding it in state lagged one frame behind a product swap, so the old photo
  // flashed under the new recycling key before the new one replaced it.
  const direct = imageUrl && !isHeuristicOffImageUrl(imageUrl) ? imageUrl : undefined;
  // Recovered/fallback URLs are tagged with their barcode so a stale result never shows.
  const [recovered, setRecovered] = useState<{
    barcode: string;
    uri?: string;
  } | null>(null);
  const [failedBarcode, setFailedBarcode] = useState<string | null>(null);

  useEffect(() => {
    if (direct) return;
    let cancelled = false;
    void recoverProductImageUrl({
      barcode,
      name,
      brand: brand ?? "",
      imageUrl,
    }).then((uri) => {
      if (!cancelled) setRecovered({ barcode, uri });
    });
    return () => {
      cancelled = true;
    };
  }, [barcode, brand, direct, imageUrl, name]);

  const recoveredUri = recovered?.barcode === barcode ? recovered.uri : undefined;
  const uri = recoveredUri ?? direct;
  const failed = failedBarcode === barcode;

  const handleError = () => {
    if (failed) return;
    void recoverProductImageUrl({ barcode, name, brand: brand ?? "" }).then((next) => {
      if (next && next !== uri) {
        setRecovered({ barcode, uri: next });
        return;
      }
      setFailedBarcode(barcode);
    });
  };

  return (
    <View style={[styles.placeholder, style]}>
      <Ionicons name="barcode-outline" size={rp(20)} color="#9CA3AF" />
      {uri && !failed ? (
        <CachedImage
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          recyclingKey={recyclingKey ?? barcode}
          priority="normal"
          transition={transition}
          onLoad={onLoad}
          onError={handleError}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: "#EAF3DE",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
