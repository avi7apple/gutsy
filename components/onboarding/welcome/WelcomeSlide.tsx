import { WelcomeHeadline } from "@/components/onboarding/welcome/WelcomeHeadline";
import { WelcomeIntroTitle } from "@/components/onboarding/welcome/WelcomeIntroTitle";
import { WelcomeReviews } from "@/components/onboarding/welcome/WelcomeReviews";
import { WelcomeSlideConfig } from "@/components/onboarding/welcome/welcome-slides";
import { rs } from "@/lib/hooks/use-responsive";
import { Image } from "expo-image";
import React, { useEffect } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

const DEFAULT_PHONE_ASPECT = 340 / 735;

const phoneShadow = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  android: { elevation: 3 },
  default: {},
});

const INTRO_COPY_BLOCK_HEIGHT = rs(176);

type WelcomeSlideProps = {
  slide: WelcomeSlideConfig;
  compact?: boolean;
  animateEntrance?: boolean;
};

export function WelcomeSlide({ slide, compact = false, animateEntrance = false }: WelcomeSlideProps) {
  const { width, height } = useWindowDimensions();
  const opacity = useSharedValue(animateEntrance ? 0 : 1);
  const translateY = useSharedValue(animateEntrance ? 10 : 0);
  const float = useSharedValue(0);

  const isIntro = slide.variant === "intro";
  const phoneAspect = slide.phoneAspect ?? DEFAULT_PHONE_ASPECT;
  // Treat short-height screens (e.g. iPhone 17 Pro at 852pt) as compact
  // even if their width puts them in the "large" breakpoint.
  const effectiveCompact = compact || height < 900;
  const baseHeroHeight = effectiveCompact ? rs(320) : rs(400);
  // Reserve space for: text block + top padding + gap + CTA buttons + safe areas
  const reserved = effectiveCompact ? rs(450) : rs(440);
  const maxPhoneHeight = height - reserved;
  const featurePhoneCap = effectiveCompact ? rs(360) : rs(440);
  const heroHeight = isIntro ? baseHeroHeight : Math.min(featurePhoneCap, Math.max(rs(260), maxPhoneHeight));
  const maxPhoneWidthRatio = isIntro ? 0.66 : 0.7;
  const heroWidth = Math.min(heroHeight * phoneAspect, width * maxPhoneWidthRatio);

  useEffect(() => {
    if (!animateEntrance) return;
    opacity.value = withDelay(
      80,
      withTiming(1, { duration: 500, easing: Easing.out(Easing.ease) }),
    );
    translateY.value = withDelay(
      80,
      withTiming(0, { duration: 500, easing: Easing.out(Easing.ease) }),
    );
  }, [animateEntrance, opacity, translateY]);

  useEffect(() => {
    float.value = withRepeat(
      withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [float]);

  const entranceStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(float.value, [0, 1], [0, 3]) }],
  }));

  const phone = (
    <Animated.View style={[styles.phoneSection, entranceStyle]}>
      <Animated.View
        style={[
          styles.phoneWrap,
          phoneShadow,
          { width: heroWidth, height: heroHeight },
          floatStyle,
        ]}
      >
        <Image
          source={slide.phoneImage}
          style={styles.phoneImage}
          contentFit="contain"
          cachePolicy="memory-disk"
        />
      </Animated.View>
    </Animated.View>
  );

  return (
    <View
      style={[
        styles.slide,
        { width },
        !isIntro && styles.slideFeature
      ]}
      accessibilityLabel={`Welcome slide: ${slide.id}`}
    >
      <View style={styles.contentStack}>
        <View
          style={[
            styles.copySection,
            isIntro && styles.copySectionIntro,
            !isIntro && styles.copySectionFeature,
            !isIntro && effectiveCompact && styles.copySectionFeatureCompact,
          ]}
        >
          {isIntro ? (
            <>
              <WelcomeIntroTitle title={slide.title} compact={effectiveCompact} />
              <WelcomeReviews
                socialProof={slide.socialProof}
                compact={effectiveCompact}
              />
            </>
          ) : (
            <WelcomeHeadline
              line1={slide.line1}
              line2Accent={slide.line2Accent}
              compact={effectiveCompact}
            />
          )}
        </View>
        {phone}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: rs(4),
  },
  slideFeature: {},
  contentStack: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: rs(28),
  },
  copySection: {
    width: "100%",
    paddingHorizontal: rs(28),
  },
  copySectionIntro: {
    alignItems: "center",
  },
  copySectionFeature: {
    minHeight: INTRO_COPY_BLOCK_HEIGHT,
    paddingTop: rs(72),
  },
  copySectionFeatureCompact: {
    minHeight: rs(156),
    paddingTop: rs(80),
  },
  phoneSection: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  phoneWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  phoneImage: {
    width: "100%",
    height: "100%",
  },
});
