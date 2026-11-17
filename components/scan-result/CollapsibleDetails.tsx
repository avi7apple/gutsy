import { Fonts, ScanResultColors } from "@/constants/theme";
import React, { useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from "react-native";
import { DesignIcon } from "./DesignIcons";
import { cardStyles } from "./scan-result-styles";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";

/** One white card: a title row that opens to show its content right below, inside the same card. */
export function CollapsibleDetails({
  title,
  subtitle,
  children,
  defaultOpen = false,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={[cardStyles.card, styles.card]}>
      <Pressable
        style={styles.row}
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <View style={styles.text}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <DesignIcon name={open ? "up" : "down"} size={rp(18)} color="#5F6E62" />
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: rs(20), paddingVertical: rs(4), paddingHorizontal: rs(16) },
  row: { flexDirection: "row", alignItems: "center", gap: rs(12), minHeight: rs(64), paddingVertical: rs(10) },
  text: { flex: 1, minWidth: rs(0) },
  title: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: ScanResultColors.textPrimary },
  subtitle: { fontFamily: "Manrope_400Regular", fontSize: rf(12), color: "#5F6E62", marginTop: rs(2) },
  body: { paddingBottom: rs(14) },
});
