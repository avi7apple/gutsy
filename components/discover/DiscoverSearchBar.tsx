import { Fonts } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

interface DiscoverSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onClear: () => void;
  placeholder?: string;
}

export function DiscoverSearchBar({
  value,
  onChangeText,
  onClear,
  placeholder = "Search ingredients or products",
}: DiscoverSearchBarProps) {
  const [focused, setFocused] = React.useState(false);

  return (
    <View style={[styles.wrap, focused && styles.wrapFocused]}>
      <Ionicons name="search-outline" size={rp(20)} color="#6B7280" style={styles.icon} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9CA3AF"
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {value.length > 0 ? (
        <TouchableOpacity
          onPress={onClear}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Clear search"
        >
          <Ionicons name="close-circle" size={rp(20)} color="#9CA3AF" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: rs(14),
    borderWidth: 1,
    borderColor: "#ECE7DD",
    paddingHorizontal: rs(14),
    minHeight: rs(48),
    marginBottom: rs(20),
  },
  wrapFocused: {
    borderColor: "#325C3A",
  },
  icon: {
    marginRight: rs(10),
  },
  input: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: "#1A1A1A",
    paddingVertical: rs(10),
  },
});
