/**
 * iPad: the app runs as an iPhone-shaped column centered on the screen.
 *
 * Every screen is laid out for the iPhone 17 Pro (see use-responsive.ts). On an
 * iPad the window is a different shape, so instead of stretching phone layouts
 * across it, the app renders in a column with the 17 Pro's proportions, as tall
 * as the iPad. Window-size reads report the column's width, so rp() sizes and
 * positions scale exactly as they do between iPhones.
 *
 * This module must run before anything reads Dimensions, so it's imported
 * first by the app entry (index.ts). It does nothing on iPhone or Android.
 */
import { Dimensions, Platform } from "react-native";

/** iPhone 17 Pro screen shape, height / width. */
const PHONE_ASPECT = 874 / 402;

export const IS_TABLET_FRAMED = Platform.OS === "ios" && Platform.isPad;

type Size = { width: number; height: number; scale: number; fontScale: number };

/** Width of the phone-shaped column for a window of this size. */
export function phoneFrameWidth(window: { width: number; height: number }): number {
  if (!IS_TABLET_FRAMED) return window.width;
  return Math.min(window.width, Math.round(window.height / PHONE_ASPECT));
}

const realGet = Dimensions.get.bind(Dimensions);
const framed = new WeakMap<object, Size>();

function toFrame(size: Size): Size {
  let out = framed.get(size);
  if (!out) {
    out = { ...size, width: phoneFrameWidth(size) };
    framed.set(size, out);
  }
  return out;
}

/** The real window size, ignoring the column (only the frame itself needs it). */
export function getRealWindowSize(): Size {
  return realGet("window") as Size;
}

/**
 * Which status bar text the current screen asked for. The status bar spans the
 * whole iPad, beside the column too, so the space beside the column follows it:
 * white text sits over dark sides, dark text over light ones.
 */
export type StatusBarTone = "light-text" | "dark-text";
let statusBarTone: StatusBarTone = "dark-text";
const toneListeners = new Set<() => void>();

export function getStatusBarTone(): StatusBarTone {
  return statusBarTone;
}

export function subscribeStatusBarTone(listener: () => void): () => void {
  toneListeners.add(listener);
  return () => {
    toneListeners.delete(listener);
  };
}

if (IS_TABLET_FRAMED) {
  // Every <StatusBar> (React Native's or expo-status-bar's) ends up here.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const manager = require("react-native/Libraries/Components/StatusBar/NativeStatusBarManagerIOS").default;
  const realSetStyle = manager.setStyle.bind(manager);
  manager.setStyle = (style: string | null | undefined, animated: boolean) => {
    realSetStyle(style, animated);
    const next: StatusBarTone = style === "light-content" ? "light-text" : "dark-text";
    if (next === statusBarTone) return;
    statusBarTone = next;
    toneListeners.forEach((listener) => listener());
  };

  // Same object back for the same source size, so identity checks keep working.
  Dimensions.get = ((dim: "window" | "screen") => toFrame(realGet(dim) as Size)) as typeof Dimensions.get;
  const realAddEventListener = Dimensions.addEventListener.bind(Dimensions);
  Dimensions.addEventListener = ((type: "change", handler: (dims: { window: Size; screen: Size }) => void) =>
    realAddEventListener(type, (dims: { window: Size; screen: Size }) =>
      handler({ window: toFrame(dims.window), screen: toFrame(dims.screen) }),
    )) as typeof Dimensions.addEventListener;
}
