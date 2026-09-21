const Module = require("module");
const path = require("path");

const originalResolve = Module._resolveFilename;

Module._resolveFilename = function mockNativeResolve(request, parent, isMain, options) {
  if (request === "@react-native-async-storage/async-storage") {
    return path.join(__dirname, "async-storage.cjs");
  }
  if (request === "react-native") {
    return path.join(__dirname, "react-native.cjs");
  }
  if (request === "expo-image") {
    return path.join(__dirname, "expo-image.cjs");
  }
  if (request === "expo-constants") {
    return path.join(__dirname, "expo-constants.cjs");
  }
  return originalResolve.call(this, request, parent, isMain, options);
};
