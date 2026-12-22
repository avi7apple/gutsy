import { Image } from "expo-image";
import { useProductPhoto } from "@/lib/product-photos";
import React from "react";
import { StyleSheet, View, type ImageSourcePropType } from "react-native";

type ProductPhotoProps = {
  source: ImageSourcePropType;
  recyclingKey?: string;
  priority?: "low" | "normal" | "high";
  /** Space between the product and the frame's edge, as a share of the frame (0–0.2). */
  inset?: number;
  /** Cross-dissolve in ms when the photo arrives; 0 draws it immediately. */
  transition?: number;
  onLoad?: () => void;
  onError?: () => void;
};

/**
 * A product photo that shows the whole package inside its frame instead of a
 * zoomed-in crop. The frame keeps its size (the parent sets it); the photo is fitted
 * inside with a little breathing room, over a blurred, lightened copy of itself so
 * the space around it takes the photo's own colours rather than empty bars.
 */
export function ProductPhoto({ source, recyclingKey, priority = "normal", inset = 0.07, transition = 0, onLoad, onError }: ProductPhotoProps) {
  const pad = `${Math.round(Math.min(Math.max(inset, 0), 0.2) * 100)}%` as const;
  // Our own fast copy of the photo when there is one.
  const photo = useProductPhoto(source);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image
        source={photo.source}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        blurRadius={28}
        cachePolicy="memory-disk"
        transition={transition ? { duration: transition, effect: "cross-dissolve" } : 0}
        recyclingKey={recyclingKey ? `${recyclingKey}:backdrop` : undefined}
        priority="low"
      />
      <View style={[StyleSheet.absoluteFill, styles.wash]} />
      <View style={[StyleSheet.absoluteFill, { padding: pad }]}>
        <Image
          source={photo.source}
          style={styles.photo}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={transition ? { duration: transition, effect: "cross-dissolve" } : 0}
          recyclingKey={recyclingKey}
          priority={priority}
          onLoad={() => {
            photo.onLoad();
            onLoad?.();
          }}
          onError={() => {
            if (!photo.onError()) onError?.();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Softens the blurred copy so the product itself stays the focus.
  wash: { backgroundColor: "rgba(255,255,255,0.62)" },
  photo: { flex: 1 },
});
