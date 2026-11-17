import { CachedImage } from "@/components/ui/CachedImage";
import {
  resolveMenuItemImageBackgroundColor,
  resolveMenuItemImageContentFit,
  resolveMenuItemImageSource,
} from "@/lib/menu-item-assets";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

interface MenuItemThumbnailProps {
  chainId: string;
  menuItemId: string;
  size?: number;
}

export function MenuItemThumbnail({
  chainId,
  menuItemId,
  size = 52,
}: MenuItemThumbnailProps) {
  const source = resolveMenuItemImageSource(chainId, menuItemId);
  const backgroundColor = resolveMenuItemImageBackgroundColor(chainId, menuItemId);
  const contentFit = resolveMenuItemImageContentFit(chainId, menuItemId);
  const dimension = rs(size);

  if (!source) {
    return (
      <View style={[styles.placeholder, { width: dimension, height: dimension }]}>
        <Ionicons name="nutrition-outline" size={rp(20)} color="#325C3A" />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.wrap,
        { width: dimension, height: dimension, backgroundColor },
      ]}
    >
      <CachedImage
        source={source}
        style={[styles.image, { width: dimension, height: dimension }]}
        contentFit={contentFit}
        recyclingKey={`${chainId}/${menuItemId}`}
        priority="high"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: rs(10),
    overflow: "hidden",
  },
  image: {
    borderRadius: rs(10),
  },
  placeholder: {
    borderRadius: rs(10),
    backgroundColor: "#F4F4F2",
    alignItems: "center",
    justifyContent: "center",
  },
});
