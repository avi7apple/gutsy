import React, { useEffect } from "react";
import { Image, StyleSheet } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";

interface Props {
  onFinish: () => void;
}

export function AnimatedSplashScreen({ onFinish }: Props) {
  // Starts at 0 — with newArchEnabled:true, Reanimated applies this synchronously
  // before the first native frame, preventing any flash of the logo.
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withSequence(
      withTiming(1, { duration: 450, easing: Easing.out(Easing.quad) }),
      withDelay(
        900,
        withTiming(0, { duration: 450, easing: Easing.in(Easing.quad) }, (finished) => {
          if (finished) runOnJS(onFinish)();
        }),
      ),
    );
  }, []);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      <Image
        source={require("@/assets/images/logo1.png")}
        style={styles.logo}
        resizeMode="contain"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#F8F9F6",
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: 160,
    height: 160,
  },
});
