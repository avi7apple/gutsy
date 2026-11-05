import { Colors, Fonts } from "@/constants/theme";
import { rf, rs } from "@/lib/hooks/use-responsive";
import { Link, type Href } from "expo-router";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const LINKS: { label: string; href: Href }[] = [
  { label: "Terms of Use", href: "/profile/terms-of-use" as Href },
  { label: "Privacy Policy", href: "/profile/privacy" as Href },
];

/** App Store guideline 3.1.2: subscription screens must link to both documents. */
export default function LegalLinks() {
  return (
    <View style={styles.row}>
      {LINKS.map(({ label, href }) => (
        <Link key={label} href={href} asChild>
          <TouchableOpacity
            accessibilityRole="link"
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          >
            <Text style={styles.link}>{label}</Text>
          </TouchableOpacity>
        </Link>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "center",
    gap: rs(24),
  },
  link: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    textDecorationLine: "underline",
  },
});
