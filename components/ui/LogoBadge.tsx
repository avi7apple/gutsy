import { CachedImage } from "@/components/ui/CachedImage";
import { Fonts } from "@/constants/theme";
import { getLogoInitials } from "@/lib/logo-assets";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { StyleSheet, Text, View, type ImageSourcePropType } from "react-native";

interface LogoBadgeProps {
  label: string;
  source?: ImageSourcePropType | null;
  accentColor?: string;
  size?: number;
  rounded?: "square" | "circle";
  /** Extra inset inside the badge — better for wide or detailed logos */
  padded?: boolean;
}

export function LogoBadge({
  label,
  source,
  accentColor = "#325C3A",
  size = 36,
  rounded = "square",
  padded = false,
}: LogoBadgeProps) {
  const dimension = rs(size);
  const borderRadius = rounded === "circle" ? dimension / 2 : rs(10);
  const imageSize = padded ? dimension * 0.78 : dimension;

  if (source) {
    return (
      <View
        style={[
          styles.imageFrame,
          padded && styles.imageFramePadded,
          {
            width: dimension,
            height: dimension,
            borderRadius,
          },
        ]}
      >
        <CachedImage
          source={source}
          style={{ width: imageSize, height: imageSize }}
          contentFit="contain"
          priority="high"
          accessibilityLabel={`${label} logo`}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          width: dimension,
          height: dimension,
          borderRadius,
          backgroundColor: `${accentColor}18`,
          borderColor: `${accentColor}33`,
        },
      ]}
    >
      <Text style={[styles.initials, { color: accentColor, fontSize: rf(size * 0.34) }]}>
        {getLogoInitials(label)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  imageFrame: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  imageFramePadded: {
    backgroundColor: "#FFFFFF",
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  initials: {
    fontFamily: Fonts.cardTitle,
    letterSpacing: rp(-0.2),
  },
});
