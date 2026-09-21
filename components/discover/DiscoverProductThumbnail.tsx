import { CachedImage } from "@/components/ui/CachedImage";
import { recoverProductImageUrl } from "@/lib/product-image-recovery";
import { isHeuristicOffImageUrl } from "@/lib/off-image";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, View, type ImageStyle, type StyleProp } from "react-native";

type DiscoverProductThumbnailProps = {
  barcode: string;
  name: string;
  brand?: string;
  imageUrl?: string;
  style?: StyleProp<ImageStyle>;
  recyclingKey?: string;
};

export function DiscoverProductThumbnail({
  barcode,
  name,
  brand,
  imageUrl,
  style,
  recyclingKey,
}: DiscoverProductThumbnailProps) {
  const [uri, setUri] = useState<string | undefined>(imageUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (imageUrl && !isHeuristicOffImageUrl(imageUrl)) {
      setUri(imageUrl);
      return;
    }

    setUri(undefined);
    let cancelled = false;
    void recoverProductImageUrl({ barcode, name, brand: brand ?? "", imageUrl }).then((recovered) => {
      if (!cancelled) setUri(recovered);
    });
    return () => {
      cancelled = true;
    };
  }, [barcode, brand, imageUrl, name]);

  const handleError = () => {
    if (failed) return;
    void recoverProductImageUrl({ barcode, name, brand: brand ?? "" }).then((recovered) => {
      if (recovered && recovered !== uri) {
        setUri(recovered);
        return;
      }
      setFailed(true);
    });
  };

  return (
    <View style={[styles.placeholder, style]}>
      <Ionicons name="barcode-outline" size={20} color="#9CA3AF" />
      {uri && !failed ? (
        <CachedImage
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          recyclingKey={recyclingKey ?? barcode}
          priority="normal"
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
