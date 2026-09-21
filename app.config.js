/**
 * Expo config: loads .env so EXPO_PUBLIC_* vars are available at runtime via extra.
 * Restart dev server after changing .env (npx expo start -c to clear cache).
 */
require("dotenv").config();

const appJson = require("./app.json");
const { expo } = appJson;

module.exports = {
  ...expo,
  updates: {
    url: "https://u.expo.dev/caf41175-44c3-4e77-85fa-c2bd6fe6467a",
    enabled: true,
    fallbackToCacheTimeout: 0,
  },
  runtimeVersion: {
    policy: "appVersion",
  },
  extra: {
    ...(expo.extra || {}),
    EXPO_PUBLIC_USDA_FDC_API_KEY: process.env.EXPO_PUBLIC_USDA_FDC_API_KEY || "",
    EXPO_PUBLIC_BARCODE_LOOKUP_API_KEY: process.env.EXPO_PUBLIC_BARCODE_LOOKUP_API_KEY || "",
    eas: {
      projectId: "caf41175-44c3-4e77-85fa-c2bd6fe6467a",
    },
  },
};
