import { Fonts } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SCREEN_BG = "#FAF8F3";

interface DiscoverDirectoryScreenProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  children: React.ReactNode;
}

export function DiscoverDirectoryScreen({
  title,
  subtitle,
  onBack,
  children,
}: DiscoverDirectoryScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={rp(24)} color="#325C3A" />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + rs(24) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: rs(20),
    paddingTop: rs(8),
    paddingBottom: rs(12),
    gap: rs(8),
  },
  backButton: {
    marginTop: rs(2),
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: Fonts.pageTitle,
    fontSize: rf(24),
    color: "#1A1A1A",
    letterSpacing: rp(-0.4),
    marginBottom: rs(4),
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: "#6B7280",
    lineHeight: rf(20),
  },
  content: {
    paddingHorizontal: rs(24),
    gap: rs(10),
  },
});
