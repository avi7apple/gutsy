import { Image, type ImageContentFit } from "expo-image";
import React, { useEffect, useRef } from "react";
import { type ImageSourcePropType, type ImageStyle, type StyleProp } from "react-native";

type CachedImageProps = {
  source: ImageSourcePropType;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  accessibilityLabel?: string;
  recyclingKey?: string;
  priority?: "low" | "normal" | "high";
  onError?: () => void;
};

/** Slow/unresponsive CDNs (e.g. a degraded image host) can otherwise hang far
 * longer than this before the native layer ever calls onError, leaving
 * callers' retry/fallback logic stuck waiting. Remote loads get a bounded
 * client-side deadline so a fallback (placeholder, alternate source) always
 * kicks in quickly instead of the screen just looking broken. */
const REMOTE_LOAD_TIMEOUT_MS = 6000;

function getRemoteUri(source: ImageSourcePropType): string | null {
  if (source && typeof source === "object" && "uri" in source && typeof source.uri === "string") {
    return source.uri;
  }
  return null;
}

/** Fast cached image for logos, thumbnails, and remote product photos. */
export function CachedImage({
  source,
  style,
  contentFit = "cover",
  accessibilityLabel,
  recyclingKey,
  priority = "normal",
  onError,
}: CachedImageProps) {
  const remoteUri = getRemoteUri(source);
  const settledRef = useRef(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    settledRef.current = false;
    if (!remoteUri) return;

    const timer = setTimeout(() => {
      if (settledRef.current) return;
      settledRef.current = true;
      onErrorRef.current?.();
    }, REMOTE_LOAD_TIMEOUT_MS);

    return () => clearTimeout(timer);
    // Bundled/local sources (numbers) resolve synchronously and never need this
    // deadline — only a change in remote URI should restart the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteUri]);

  const markSettled = () => {
    settledRef.current = true;
  };

  return (
    <Image
      source={source}
      style={style}
      contentFit={contentFit}
      cachePolicy="memory-disk"
      transition={0}
      accessibilityLabel={accessibilityLabel}
      recyclingKey={recyclingKey}
      priority={priority}
      onLoad={markSettled}
      onError={() => {
        if (settledRef.current) return;
        settledRef.current = true;
        onError?.();
      }}
    />
  );
}
