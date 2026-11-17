import { CachedImage } from "@/components/ui/CachedImage";
import { ScanResultColors } from "@/constants/theme";
import {
  getDiscoverEntityLogoBackgroundColor,
  getDiscoverEntityLogoSource,
  resolveRecallLogoFallbackBackground,
  resolveRecallLogoFallbackSource,
} from "@/lib/logo-assets";
import { rp, rs } from "@/lib/hooks/use-responsive";
import {
  hasRecallBundledProductPhoto,
  lookupRecallProductImageUrl,
  resolveRecallProductPhotoSource,
} from "@/lib/recall-detail-params";
import type { BrandReport } from "@/lib/product-recalls";
import { Ionicons } from "@expo/vector-icons";
import type { ImageContentFit } from "expo-image";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, View, type ImageSourcePropType } from "react-native";

const THUMB_SIZE = rs(52);

interface DiscoverSafetyThumbnailFrameProps {
  source: ImageSourcePropType | null;
  label: string;
  contentFit?: ImageContentFit;
  backgroundColor?: string;
  placeholderIcon?: keyof typeof Ionicons.glyphMap;
  recyclingKey?: string;
  onRemoteError?: () => void;
}

function isRemoteSource(source: ImageSourcePropType): boolean {
  return typeof source === "object" && source != null && "uri" in source && !!source.uri;
}

function DiscoverSafetyThumbnailFrame({
  source,
  label,
  contentFit = "cover",
  backgroundColor = "#F4F4F2",
  placeholderIcon = "nutrition-outline",
  recyclingKey,
  onRemoteError,
}: DiscoverSafetyThumbnailFrameProps) {
  if (source) {
    return (
      <CachedImage
        source={source}
        style={[styles.thumb, { backgroundColor }]}
        contentFit={contentFit}
        recyclingKey={recyclingKey ?? label}
        priority="normal"
        accessibilityLabel={label}
        onError={isRemoteSource(source) ? onRemoteError : undefined}
      />
    );
  }

  return (
    <View style={[styles.placeholder, { backgroundColor }]}>
      <Ionicons name={placeholderIcon} size={rp(20)} color="#C4C4C4" />
    </View>
  );
}

export function DiscoverRecallThumbnail({
  report,
  entityId,
}: {
  report: BrandReport;
  entityId?: string;
}) {
  const bundledProductSource = useMemo(
    () =>
      resolveRecallProductPhotoSource({
        productImageKey: report.productImageKey,
      }),
    [report.productImageKey],
  );

  const logoSource = useMemo(
    () =>
      resolveRecallLogoFallbackSource({
        entityId,
        logoKey: report.logoKey,
      }),
    [entityId, report.logoKey],
  );

  const logoBackground = useMemo(
    () => resolveRecallLogoFallbackBackground(entityId),
    [entityId],
  );

  const [barcodeImageUrl, setBarcodeImageUrl] = useState<string | undefined>();
  const [productImageFailed, setProductImageFailed] = useState(false);

  const allowBarcodeLookup = !entityId && !bundledProductSource;

  useEffect(() => {
    setProductImageFailed(false);
    setBarcodeImageUrl(undefined);
  }, [report.recallNumber, report.productImageKey, entityId]);

  useEffect(() => {
    if (!allowBarcodeLookup || hasRecallBundledProductPhoto(report)) {
      return;
    }

    let cancelled = false;
    void lookupRecallProductImageUrl(report.details).then((imageUrl) => {
      if (!cancelled) setBarcodeImageUrl(imageUrl);
    });

    return () => {
      cancelled = true;
    };
  }, [allowBarcodeLookup, report]);

  const productSource = useMemo((): ImageSourcePropType | null => {
    if (productImageFailed) return null;
    if (bundledProductSource) return bundledProductSource;
    if (barcodeImageUrl) return { uri: barcodeImageUrl };
    return null;
  }, [productImageFailed, bundledProductSource, barcodeImageUrl]);

  const showingLogo = productSource == null;
  const source = productSource ?? logoSource;

  return (
    <DiscoverSafetyThumbnailFrame
      source={source}
      label={report.details.productDescription || report.displayName}
      contentFit={showingLogo ? "contain" : "cover"}
      backgroundColor={showingLogo ? logoBackground : "#F4F4F2"}
      placeholderIcon="business-outline"
      recyclingKey={report.recallNumber}
      onRemoteError={() => setProductImageFailed(true)}
    />
  );
}

export function DiscoverCaseThumbnail({
  entityId,
  label,
}: {
  entityId: string;
  label: string;
}) {
  const source = useMemo(() => getDiscoverEntityLogoSource(entityId), [entityId]);
  const backgroundColor = useMemo(
    () => getDiscoverEntityLogoBackgroundColor(entityId),
    [entityId],
  );

  return (
    <DiscoverSafetyThumbnailFrame
      source={source}
      label={label}
      contentFit="contain"
      backgroundColor={backgroundColor}
      placeholderIcon="business-outline"
      recyclingKey={entityId}
    />
  );
}

export const discoverSafetyThumbnailInset = rs(14) + THUMB_SIZE + rs(12);

const styles = StyleSheet.create({
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: rs(10),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ScanResultColors.imageBorder,
  },
  placeholder: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: rs(10),
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ScanResultColors.imageBorder,
  },
});
