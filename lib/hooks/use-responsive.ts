import { getBreakpointName, type BreakpointName } from "@/lib/design/breakpoints";
import { IS_TABLET_FRAMED } from "@/lib/tablet-frame";
import { useEffect, useState } from "react";
import { Dimensions, PixelRatio, type ScaledSize } from "react-native";

/**
 * Centralized Responsive Design System for Gutsy
 *
 * The iPhone 17 Pro (402pt wide) is the reference screen. Every helper returns
 * exactly what the 17 Pro shows and scales linearly with screen width everywhere
 * else, so each element keeps the same size and position relative to the screen
 * on a Pro Max, a 13 mini or an older model.
 *
 *   rp(16) — a size measured on the 17 Pro (what you see there is 16pt).
 *   rs / rf — older helpers whose input is a Pro Max value; on the 17 Pro they
 *             return the same numbers they always have, then scale by width.
 *
 * Usage:
 *   import { rp, rs, rf } from "@/lib/hooks/use-responsive";
 *   style={{ padding: rp(24), fontSize: rp(16) }}
 */

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

/** iPhone 17 Pro — the screen every layout is designed on. */
const REFERENCE_WIDTH = 402;

/**
 * Widest screen we keep scaling up to (iPhone Pro Max), so a wide Android
 * tablet keeps Pro Max sizes instead of blowing every element up 2x. An iPad
 * reports the width of its phone-shaped column (lib/tablet-frame.ts), which has
 * the 17 Pro's proportions, so it scales all the way like any iPhone.
 */
const MAX_SCALED_WIDTH = IS_TABLET_FRAMED ? Infinity : 440;

const WIDTH_SCALE = Math.min(SCREEN_WIDTH, MAX_SCALED_WIDTH) / REFERENCE_WIDTH;

// What rs()/rf() multiplied by on a 402pt screen before the 17 Pro became the
// reference. Keeping them means nothing moves on the 17 Pro.
const RS_AT_REFERENCE = 0.965;
const RF_AT_REFERENCE = 0.958;

const SCALE_FACTOR = RS_AT_REFERENCE * WIDTH_SCALE;
const FONT_SCALE_FACTOR = RF_AT_REFERENCE * WIDTH_SCALE;

// rs/rf first resolve the whole-point value the 17 Pro shows, then scale that
// exact value. Rounding after scaling instead would drift up to half a point per
// size, enough to make text wrap differently on other phones.

/**
 * rp (responsive point) — a size as measured on the iPhone 17 Pro, scaled to
 * this screen. Returns the input unchanged on a 17 Pro.
 */
export function rp(size: number): number {
  return PixelRatio.roundToNearestPixel(size * WIDTH_SCALE);
}

/**
 * rs (responsive size) — scale a spacing/size value given in Pro Max units.
 */
export function rs(size: number): number {
  return rp(Math.round(size * RS_AT_REFERENCE));
}

/**
 * rf (responsive font) — scale a font size given in Pro Max units.
 */
export function rf(size: number): number {
  return rp(Math.round(PixelRatio.roundToNearestPixel(size * RF_AT_REFERENCE)));
}

/**
 * rw (responsive width) — Calculate a percentage of screen width.
 */
export function rw(percentage: number): number {
  return Math.round((SCREEN_WIDTH * percentage) / 100);
}

/**
 * rh (responsive height) — Calculate a percentage of screen height.
 */
export function rh(percentage: number): number {
  return Math.round((SCREEN_HEIGHT * percentage) / 100);
}

/**
 * rsMin (responsive size with minimum) — Scale with a floor value.
 * Ensures elements never shrink below a minimum (e.g., touch targets).
 */
export function rsMin(size: number, min: number): number {
  return Math.max(rs(size), min);
}

/**
 * Screens shorter than an iPhone 13 mini / 17 Pro shape (iPhone SE, 8, 8 Plus).
 * Width scaling alone keeps the 17 Pro layout on every modern phone because they
 * share its tall shape; these older 16:9 screens are proportionally shorter, so
 * fixed (non-scrolling) screens tighten their vertical spacing on them.
 */
export const isShortScreen = SCREEN_HEIGHT / Math.max(SCREEN_WIDTH, 1) < 1.9;

/**
 * Screen size category for conditional logic.
 */
export type ScreenSize = BreakpointName;

export function getScreenSize(): ScreenSize {
  return getBreakpointName(SCREEN_WIDTH);
}

export const screenSize = getScreenSize();
export const isSmallScreen = screenSize === "small";
export const isMediumScreen = screenSize === "medium";
export const isLargeScreen = screenSize === "large" || screenSize === "tablet";

/**
 * Hook variant that updates when orientation/viewport changes.
 */
export function useBreakpoint(): BreakpointName {
  const [breakpoint, setBreakpoint] = useState<BreakpointName>(getBreakpointName(SCREEN_WIDTH));

  useEffect(() => {
    const handler = ({ window }: { window: ScaledSize }) => {
      setBreakpoint(getBreakpointName(window.width));
    };

    const subscription = Dimensions.addEventListener("change", handler);
    return () => subscription.remove();
  }, []);

  return breakpoint;
}

/** Raw screen dimensions for advanced use cases */
export const screen = {
  width: SCREEN_WIDTH,
  height: SCREEN_HEIGHT,
  scaleFactor: SCALE_FACTOR,
  fontScaleFactor: FONT_SCALE_FACTOR,
};
