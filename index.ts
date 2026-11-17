// Must load before anything reads the window size: on iPad it makes the app a
// centered iPhone-shaped column (see lib/tablet-frame.ts).
import "./lib/tablet-frame";
import "expo-router/entry";
