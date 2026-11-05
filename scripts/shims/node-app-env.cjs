// Extra shims for running app modules (analyze-scan, alternatives) under Node via tsx.
// Use with: npx tsx -r ./scripts/shims/mock-native.cjs -r ./scripts/shims/node-app-env.cjs <script>
const path = require("path");

// Bundled assets (require("…png")) resolve to an opaque number, like Metro does.
for (const ext of [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ttf", ".otf", ".mp4"]) {
  require.extensions[ext] = (m) => {
    m.exports = 1;
  };
}

const rn = require(path.join(__dirname, "react-native.cjs"));
rn.Dimensions = {
  get: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
  addEventListener: () => ({ remove() {} }),
};
rn.PixelRatio = { get: () => 3, getFontScale: () => 1, roundToNearestPixel: (n) => n };
rn.StyleSheet = { create: (s) => s, hairlineWidth: 1, absoluteFill: {}, flatten: (s) => s };
rn.AppState = { currentState: "active", addEventListener: () => ({ remove() {} }) };

// In-memory AsyncStorage so caches (canonical products, recalls) work within one run.
const storage = require(path.join(__dirname, "async-storage.cjs"));
const store = new Map();
const memoryStorage = {
  getItem: async (k) => store.get(k) ?? null,
  setItem: async (k, v) => void store.set(k, v),
  removeItem: async (k) => void store.delete(k),
  multiGet: async (keys) => keys.map((k) => [k, store.get(k) ?? null]),
  multiSet: async (pairs) => pairs.forEach(([k, v]) => store.set(k, v)),
  multiRemove: async (keys) => keys.forEach((k) => store.delete(k)),
  getAllKeys: async () => [...store.keys()],
  clear: async () => store.clear(),
};
// tsx's ESM interop hands `import AsyncStorage from …` either the module or its `default`.
Object.assign(storage, memoryStorage);
Object.assign(storage.default, memoryStorage);
