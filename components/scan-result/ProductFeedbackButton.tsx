import React, { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { ProductFeedbackModal, type ProductFeedbackContext } from "./ProductFeedbackModal";
import { rf, rs } from "@/lib/hooks/use-responsive";

interface ProductFeedbackButtonProps {
  context: ProductFeedbackContext;
}

/** Opens a modal for the user to report an issue / leave feedback on this specific product. */
export function ProductFeedbackButton({ context }: ProductFeedbackButtonProps) {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <Pressable style={styles.btn} onPress={() => setVisible(true)} accessibilityRole="button" hitSlop={8}>
        <Text style={styles.text}>Report an issue with this product</Text>
      </Pressable>
      <ProductFeedbackModal visible={visible} onClose={() => setVisible(false)} context={context} />
    </>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: "center", justifyContent: "center", minHeight: rs(44) },
  text: {
    fontFamily: "Manrope_400Regular",
    fontSize: rf(12),
    color: "#5F6E62",
    textDecorationLine: "underline",
  },
});
