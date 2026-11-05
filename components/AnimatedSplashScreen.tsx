import React, { useEffect, useRef } from "react";
import { Image, StyleSheet, useColorScheme } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

interface Props {
  /** True once the first screen is ready to be revealed. */
  ready: boolean;
  /** Fires once the logo has drawn, when it's safe to hide the native splash under us. */
  onShown: () => void;
  onFinish: () => void;
}

/** Same size and backgrounds as the expo-splash-screen config in app.json. */
const LOGO_SIZE = 160;
const LIGHT_BACKGROUND = "#F8F9F6";
const DARK_BACKGROUND = "#1C2E20";

/** Never hold the app behind the splash longer than this, even if the first route stalls. */
const MAX_HOLD_MS = 2500;
const EXIT_MS = 320;
const SHOW_FALLBACK_MS = 600;

/**
 * Overlay that continues the native splash pixel-for-pixel, then fades away
 * once the app underneath is ready. The app mounts behind it immediately, so
 * startup work runs while the logo is on screen rather than after it.
 */
export function AnimatedSplashScreen({ ready, onShown, onFinish }: Props) {
  const isDark = useColorScheme() === "dark";
  const opacity = useSharedValue(1);
  const scale = useSharedValue(1);
  const exiting = useRef(false);

  const exit = () => {
    if (exiting.current) return;
    exiting.current = true;
    const easing = Easing.out(Easing.cubic);
    scale.value = withTiming(1.08, { duration: EXIT_MS, easing });
    opacity.value = withTiming(0, { duration: EXIT_MS, easing }, (finished) => {
      if (finished) runOnJS(onFinish)();
    });
  };

  useEffect(() => {
    if (ready) exit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Hide the native splash only once our logo has drawn — on first layout the
  // image may still be decoding, which showed as a blank blink. The timer is a
  // fallback in case the image never reports loading.
  const shown = useRef(false);
  const markShown = () => {
    if (shown.current) return;
    shown.current = true;
    onShown();
  };

  useEffect(() => {
    const fallback = setTimeout(markShown, SHOW_FALLBACK_MS);
    const timer = setTimeout(exit, MAX_HOLD_MS);
    return () => {
      clearTimeout(fallback);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const containerStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.container,
        { backgroundColor: isDark ? DARK_BACKGROUND : LIGHT_BACKGROUND },
        containerStyle,
      ]}
    >
      <Animated.View style={logoStyle}>
        <Image
          source={require("@/assets/images/logo1.png")}
          style={styles.logo}
          resizeMode="contain"
          fadeDuration={0}
          onLoadEnd={markShown}
        />
      </Animated.View>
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
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
});
