import { WelcomePaginationDots } from "@/components/onboarding/welcome/WelcomePaginationDots";
import { WelcomeSlide } from "@/components/onboarding/welcome/WelcomeSlide";
import { WELCOME_SLIDES } from "@/components/onboarding/welcome/welcome-slides";
import { useBreakpoint } from "@/lib/hooks/use-responsive";
import React, { useCallback, useRef, useState } from "react";
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewToken,
} from "react-native";

type WelcomeCarouselProps = {
  activeIndex: number;
  onIndexChange: (index: number) => void;
};

export type WelcomeCarouselHandle = {
  goToNext: () => void;
  goToPrevious: () => void;
  goToIndex: (index: number) => void;
};

export const WelcomeCarousel = React.forwardRef<WelcomeCarouselHandle, WelcomeCarouselProps>(
  function WelcomeCarousel({ activeIndex, onIndexChange }, ref) {
    const { width } = useWindowDimensions();
    const listRef = useRef<FlatList>(null);
    const breakpoint = useBreakpoint();
    const isCompact = breakpoint === "small" || breakpoint === "medium";
    const [hasAnimatedEntrance, setHasAnimatedEntrance] = useState(false);

    const goToIndex = useCallback(
      (index: number) => {
        const clamped = Math.max(0, Math.min(index, WELCOME_SLIDES.length - 1));
        listRef.current?.scrollToIndex({ index: clamped, animated: true });
        onIndexChange(clamped);
      },
      [onIndexChange],
    );

    React.useImperativeHandle(ref, () => ({
      goToNext: () => goToIndex(activeIndex + 1),
      goToPrevious: () => goToIndex(activeIndex - 1),
      goToIndex,
    }));

    const onViewableItemsChanged = useRef(
      ({ viewableItems }: { viewableItems: ViewToken[] }) => {
        const nextIndex = viewableItems[0]?.index;
        if (nextIndex != null) {
          onIndexChange(nextIndex);
          if (!hasAnimatedEntrance) {
            setHasAnimatedEntrance(true);
          }
        }
      },
    ).current;

    const viewabilityConfig = useRef({
      itemVisiblePercentThreshold: 60,
    }).current;

    const onMomentumScrollEnd = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const index = Math.round(event.nativeEvent.contentOffset.x / width);
        onIndexChange(index);
      },
      [onIndexChange, width],
    );

    return (
      <View style={styles.container}>
        <FlatList
          ref={listRef}
          style={styles.list}
          data={WELCOME_SLIDES}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          bounces={false}
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          onMomentumScrollEnd={onMomentumScrollEnd}
          onScrollToIndexFailed={(info) => {
            listRef.current?.scrollToOffset({
              offset: info.averageItemLength * info.index,
              animated: true,
            });
          }}
          getItemLayout={(_, index) => ({
            length: width,
            offset: width * index,
            index,
          })}
          initialNumToRender={WELCOME_SLIDES.length}
          maxToRenderPerBatch={WELCOME_SLIDES.length}
          windowSize={WELCOME_SLIDES.length * 2 + 1}
          renderItem={({ item, index }) => (
            <View style={{ width, flex: 1 }}>
              <WelcomeSlide
                slide={item}
                compact={isCompact}
                animateEntrance={index === 0 && !hasAnimatedEntrance}
              />
            </View>
          )}
        />
        <WelcomePaginationDots count={WELCOME_SLIDES.length} activeIndex={activeIndex} />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
});
