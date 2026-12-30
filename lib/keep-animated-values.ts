/**
 * Stops finished animations from snapping back to their starting style.
 *
 * Reanimated drops an animation's final value about 2 seconds after it ends, having
 * first copied it into React on a 500 ms timer. If the app is busy for a second or so
 * at that moment, the timer runs late, the value is dropped uncopied, and the next
 * redraw uses the starting style: a section that faded in goes back to invisible.
 * Home did this right after opening.
 *
 * Without the timer nothing is dropped, so values stay until their view closes. That is
 * what FORCE_REACT_RENDER_FOR_SETTLED_ANIMATIONS: false in package.json does natively;
 * this covers builds made before that switch (1.0.0 build 5 and older).
 *
 * Import before anything is drawn.
 */
// require: importing it would type-check the library's own source.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PropsRegistryGarbageCollector } = require("react-native-reanimated/src/PropsRegistryGarbageCollector") as {
  PropsRegistryGarbageCollector: { registerInterval: () => void; unregisterInterval: () => void };
};

PropsRegistryGarbageCollector.unregisterInterval();
PropsRegistryGarbageCollector.registerInterval = () => {};

export {};
