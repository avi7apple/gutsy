import { Image, type ImageContentFit } from "expo-image";
import { useProductPhoto } from "@/lib/product-photos";
import React from "react";
import { type ImageSourcePropType, type ImageStyle, type StyleProp } from "react-native";

type CachedImageProps = {
  source: ImageSourcePropType;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  accessibilityLabel?: string;
  recyclingKey?: string;
  priority?: "low" | "normal" | "high";
  /** Fade-in in ms when the photo arrives; 0 (default) draws it immediately. */
  transition?: number;
  onLoad?: () => void;
  onError?: () => void;
};

/**
 * Fast cached image for logos, thumbnails, and remote product photos (which come
 * from our own storage when it has them, see lib/product-photos.ts).
 *
 * `onError` fires only on a real load failure. A slow load is not a failure:
 * the Open Food Facts image CDN regularly takes 10–20s to respond, and treating
 * that as an error made callers swap a loading photo for their fallback icon
 * just before it arrived. Callers that want a loading state use `onLoad`.
 */
export function CachedImage({
  source,
  style,
  contentFit = "cover",
  accessibilityLabel,
  recyclingKey,
  priority = "normal",
  transition = 0,
  onLoad,
  onError,
}: CachedImageProps) {
  const photo = useProductPhoto(source);
  return (
    <Image
      source={photo.source}
      style={style}
      contentFit={contentFit}
      cachePolicy="memory-disk"
      transition={transition}
      accessibilityLabel={accessibilityLabel}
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
  );
}
