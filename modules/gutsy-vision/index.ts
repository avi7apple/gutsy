import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

/** One line of printed text, with its box as fractions of the upright photo (origin top-left). */
export type PackageTextLine = {
  text: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PackageTextReading = {
  lines: PackageTextLine[];
  width: number;
  height: number;
  /** Small upright JPEG of the photo, only when `includeJpeg` was asked for. */
  jpegBase64?: string;
  readMs: number;
  totalMs: number;
};

export type ReadPackageOptions = {
  fast?: boolean;
  minTextHeight?: number;
  includeJpeg?: boolean;
  jpegMaxEdge?: number;
};

type GutsyVisionNative = {
  readPackageText(uri: string, options: ReadPackageOptions): Promise<PackageTextReading>;
};

// Missing on Android and in builds made before this module existed: callers fall back.
const native = Platform.OS === "ios" ? requireOptionalNativeModule<GutsyVisionNative>("GutsyVision") : null;

export const isOnDeviceTextReadingAvailable = native != null;

/** Reads the printed text in a photo on the phone (Apple Vision). Null when unavailable. */
export async function readPackageText(
  uri: string,
  options: ReadPackageOptions = {},
): Promise<PackageTextReading | null> {
  if (!native) return null;
  return native.readPackageText(uri, options);
}
