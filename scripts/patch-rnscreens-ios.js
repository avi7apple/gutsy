/**
 * Patches react-native-screens iOS build files required for ExpoRouter on Xcode 26.
 * Re-run automatically via npm postinstall.
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const bridgingHeader = path.join(
  root,
  "node_modules/react-native-screens/ios/bridging/Swift-Bridging.h",
);
const podspec = path.join(root, "node_modules/react-native-screens/RNScreens.podspec");

const bridgingContents = `#pragma once

#if __has_include(<RNScreens/RNScreens-Swift.h>)
#import <RNScreens/RNScreens-Swift.h>
#elif __has_include("RNScreens-Swift.h")
#import "RNScreens-Swift.h"
#endif
`;

function patchBridgingHeader() {
  if (!fs.existsSync(bridgingHeader)) return;
  fs.writeFileSync(bridgingHeader, bridgingContents);
  console.log("[patch-rnscreens-ios] Updated Swift-Bridging.h");
}

function patchPodspec() {
  if (!fs.existsSync(podspec)) return;
  let content = fs.readFileSync(podspec, "utf8");
  const needle = `      ss.source_files         = ["common/cpp/**/*.{cpp,h}", "cpp/**/*.{cpp,h}"]\n      ss.header_dir           = "rnscreens"`;
  const replacement = `      ss.source_files         = ["common/cpp/**/*.{cpp,h}", "cpp/**/*.{cpp,h}"]\n      ss.project_header_files = "common/cpp/**/*.h", "cpp/**/*.h"\n      ss.header_dir           = "rnscreens"`;
  if (content.includes("ss.project_header_files")) return;
  if (!content.includes(needle)) {
    console.warn("[patch-rnscreens-ios] RNScreens.podspec layout changed; skipping podspec patch");
    return;
  }
  content = content.replace(needle, replacement);
  fs.writeFileSync(podspec, content);
  console.log("[patch-rnscreens-ios] Updated RNScreens.podspec project_header_files");
}

patchBridgingHeader();
patchPodspec();
