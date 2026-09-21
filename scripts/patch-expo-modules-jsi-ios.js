/**
 * Patches expo-modules-jsi iOS xcframework build for local dev builds.
 * - Disables code signing in the nested xcodebuild (avoids iCloud/xattr CodeSign failures)
 * Re-run automatically via npm postinstall.
 */
const fs = require("fs");
const path = require("path");

const buildScript = path.join(
  __dirname,
  "..",
  "node_modules/expo-modules-jsi/apple/scripts/build-xcframework.sh",
);

const needle = `    BUILD_LIBRARY_FOR_DISTRIBUTION=YES \\
    SKIP_INSTALL=NO \\`;

const replacement = `    BUILD_LIBRARY_FOR_DISTRIBUTION=YES \\
    CODE_SIGNING_ALLOWED=NO \\
    CODE_SIGN_IDENTITY=- \\
    SKIP_INSTALL=NO \\`;

function patchBuildScript() {
  if (!fs.existsSync(buildScript)) return;
  const content = fs.readFileSync(buildScript, "utf8");
  if (content.includes("CODE_SIGNING_ALLOWED=NO")) {
    console.log("[patch-expo-modules-jsi-ios] build-xcframework.sh already patched");
    return;
  }
  if (!content.includes(needle)) {
    console.warn(
      "[patch-expo-modules-jsi-ios] build-xcframework.sh layout changed; skipping patch",
    );
    return;
  }
  fs.writeFileSync(buildScript, content.replace(needle, replacement));
  console.log("[patch-expo-modules-jsi-ios] Disabled code signing in build-xcframework.sh");
}

patchBuildScript();
