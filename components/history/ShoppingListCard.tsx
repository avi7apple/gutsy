import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { DiscoverProductThumbnail } from "@/components/discover/DiscoverProductThumbnail";
import { Colors, Fonts, ScanResultColors } from "@/constants/theme";
import { useShoppingList } from "@/lib/hooks/use-shopping-list";
import {
  clearCheckedShoppingListItems,
  removeFromShoppingList,
  toggleShoppingListItem,
} from "@/lib/shopping-list";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { rp } from "@/lib/hooks/use-responsive";

/** Products added from Discover ("Add to list"). Hidden until the list has something on it. */
export function ShoppingListCard() {
  const router = useRouter();
  const items = useShoppingList();
  if (!items || items.length === 0) return null;
  const checked = items.filter((i) => i.checked).length;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Shopping list</Text>
        <Text style={styles.count}>
          {checked > 0 ? `${checked} of ${items.length} in the cart` : `${items.length} to buy`}
        </Text>
      </View>
      {items.map((item) => (
        <View key={item.barcode} style={styles.row}>
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => undefined);
              void toggleShoppingListItem(item.barcode);
            }}
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.checked }}
            accessibilityLabel={item.name}
            style={[styles.check, item.checked && styles.checkOn]}
          >
            {item.checked ? <Ionicons name="checkmark" size={rp(15)} color="#FFFFFF" /> : null}
          </Pressable>
          <Pressable
            style={styles.product}
            onPress={() =>
              router.push({ pathname: "/scan-result", params: { barcode: item.barcode, viewOnly: "1" } })
            }
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.name}`}
          >
            <PreloadProduct barcode={item.barcode} />
            <DiscoverProductThumbnail
              barcode={item.barcode}
              name={item.name}
              brand={item.brand}
              imageUrl={item.imageUrl}
              contentFit="contain"
              style={styles.thumb}
            />
            <View style={styles.text}>
              <Text style={[styles.name, item.checked && styles.nameDone]} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.brand} numberOfLines={1}>
                {item.brand}
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => void removeFromShoppingList(item.barcode)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${item.name} from the list`}
          >
            <Ionicons name="close" size={rp(18)} color={Colors.textMuted} />
          </Pressable>
        </View>
      ))}
      {checked > 0 ? (
        <Pressable
          style={styles.clear}
          onPress={() => void clearCheckedShoppingListItems()}
          accessibilityRole="button"
        >
          <Text style={styles.clearText}>Clear checked items</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: rp(20),
    backgroundColor: Colors.surface,
    borderRadius: rp(20),
    borderWidth: 1,
    borderColor: ScanResultColors.border,
    paddingHorizontal: rp(16),
    paddingTop: rp(16),
    paddingBottom: rp(6),
  },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: rp(6) },
  title: { fontFamily: Fonts.cardTitle, fontSize: rp(17), color: Colors.text },
  count: { fontFamily: Fonts.body, fontSize: rp(13), color: Colors.textSecondary },
  row: { flexDirection: "row", alignItems: "center", gap: rp(12), paddingVertical: rp(10) },
  check: {
    width: rp(24),
    height: rp(24),
    borderRadius: rp(12),
    borderWidth: 2,
    borderColor: "#C9D3CB",
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  product: { flex: 1, flexDirection: "row", alignItems: "center", gap: rp(12) },
  thumb: { width: rp(44), height: rp(44), borderRadius: rp(10), backgroundColor: ScanResultColors.imageBg },
  text: { flex: 1, minWidth: 0 },
  name: { fontFamily: Fonts.productName, fontSize: rp(15), color: Colors.text },
  nameDone: { color: Colors.textMuted, textDecorationLine: "line-through" },
  brand: { fontFamily: Fonts.body, fontSize: rp(12), color: Colors.textSecondary, marginTop: rp(2) },
  clear: { alignSelf: "center", paddingVertical: rp(10) },
  clearText: { fontFamily: Fonts.button, fontSize: rp(14), color: Colors.primary },
});
