/**
 * The scan screen's camera.
 *
 * iPhone: react-native-vision-camera. Apple's own detectors run on the phone,
 * for free, on every video frame:
 *   - barcodes, and
 *   - "salient object": the one thing the camera is pointed at (a package held
 *     up), with its box, so Photo mode knows when a product is in view without
 *     asking the AI.
 * A still for reading text is a snapshot of the live preview, which is near
 * instant (no shutter, no refocus), instead of a full photo.
 *
 * Android, and iPhone builds made before vision-camera was added: expo-camera,
 * exactly as before. Same props and handle either way.
 */
import { CameraView } from "expo-camera";
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef } from "react";
import { Platform, type StyleProp, type ViewStyle } from "react-native";

export type ScanBarcodeEvent = {
  type: string;
  data: string;
  bounds?: { origin?: { x: number; y: number }; size?: { width: number; height: number } };
  cornerPoints?: { x: number; y: number }[];
};

/** The package in view, in screen points (same space as the overlay). */
export type PackageBox = { x: number; y: number; width: number; height: number };

export type CameraStill = { uri: string; width: number; height: number; base64?: string };

export type ScanCameraHandle = {
  /** What's on screen right now, as fast as possible. For reading the package's words. */
  grabFrame(): Promise<CameraStill | null>;
  /** A full-quality photo (the 3-photo wizard, label reading). */
  takePhoto(options?: { base64?: boolean; quality?: number }): Promise<CameraStill | null>;
};

type Props = {
  style?: StyleProp<ViewStyle>;
  active: boolean;
  torch: boolean;
  onBarcodeScanned?: (event: ScanBarcodeEvent) => void;
  /** iPhone only: the package the camera is pointed at, or null when there's none. */
  onPackageInView?: (box: PackageBox | null) => void;
};

type VisionCameraModule = typeof import("react-native-vision-camera");

/** Null when this build has no vision-camera (Android, older iPhone builds). */
const vision: VisionCameraModule | null = (() => {
  if (Platform.OS !== "ios") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("react-native-vision-camera") as VisionCameraModule;
    return mod.VisionCamera ? mod : null;
  } catch {
    return null;
  }
})();

/** True when the scan screen runs on vision-camera, so Photo mode can use the on-device trigger. */
export const HAS_ON_DEVICE_CAMERA = vision != null;

/** Barcode kinds the app reads. On iPhone, UPC-A arrives as EAN-13 with a leading 0, as before. */
const EXPO_BARCODE_TYPES = ["qr", "ean13", "ean8", "upc_a", "upc_e", "code128", "code39"] as const;

export const ScanCamera = forwardRef<ScanCameraHandle, Props>(function ScanCamera(props, ref) {
  return vision ? <VisionScanCamera {...props} ref={ref} vc={vision} /> : <ExpoScanCamera {...props} ref={ref} />;
});

// ── iPhone: vision-camera ────────────────────────────────────────────────────

const VISION_BARCODE_TYPES = ["qr", "ean-13", "ean-8", "upc-e", "code-128", "code-39"] as const;
const EXPO_TYPE_FOR: Record<string, string> = {
  "ean-13": "ean13",
  "ean-8": "ean8",
  "upc-e": "upc_e",
  "code-128": "code128",
  "code-39": "code39",
  qr: "qr",
};

const VisionScanCamera = forwardRef<ScanCameraHandle, Props & { vc: VisionCameraModule }>(function VisionScanCamera(
  { style, active, torch, onBarcodeScanned, onPackageInView, vc },
  ref,
) {
  const cameraRef = useRef<import("react-native-vision-camera").CameraRef>(null);
  const onBarcodeRef = useRef(onBarcodeScanned);
  onBarcodeRef.current = onBarcodeScanned;
  const onPackageRef = useRef(onPackageInView);
  onPackageRef.current = onPackageInView;
  const hadPackageRef = useRef(false);

  // Fixed list, so the output is created once; what's wanted is decided in the callback.
  const types = useMemo(() => [...VISION_BARCODE_TYPES, "salient-object" as const], []);

  const onObjectsScanned = useCallback(
    (objects: import("react-native-vision-camera").ScannedObject[]) => {
      const camera = cameraRef.current;
      if (!camera) return;
      let packageBox: PackageBox | null = null;
      for (const raw of objects) {
        let object = raw;
        try {
          object = camera.convertScannedObjectCoordinatesToViewCoordinates(raw);
        } catch {
          continue; // preview not ready yet
        }
        const box = object.boundingBox;
        if (object.type === "salient-object") {
          // Keep the biggest one: that's the thing being held up.
          if (!packageBox || box.width * box.height > packageBox.width * packageBox.height) {
            packageBox = { x: box.x, y: box.y, width: box.width, height: box.height };
          }
          continue;
        }
        if (!vc.isScannedCode(object) || !object.value) continue;
        onBarcodeRef.current?.({
          type: EXPO_TYPE_FOR[object.type] ?? object.type,
          data: object.value,
          bounds: { origin: { x: box.x, y: box.y }, size: { width: box.width, height: box.height } },
          cornerPoints: object.cornerPoints.map((p) => ({ x: p.x, y: p.y })),
        });
      }
      // Report "gone" once, not on every empty frame.
      if (packageBox) {
        hadPackageRef.current = true;
        onPackageRef.current?.(packageBox);
      } else if (hadPackageRef.current) {
        hadPackageRef.current = false;
        onPackageRef.current?.(null);
      }
    },
    [vc],
  );

  const objectOutput = vc.useObjectOutput({ types, onObjectsScanned });
  // 1920x1440 is plenty for label text and keeps capture quick.
  const photoOutput = vc.usePhotoOutput({
    targetResolution: vc.CommonResolutions.FHD_4_3,
    containerFormat: "jpeg",
    quality: 0.85,
    qualityPrioritization: "speed",
  });
  const outputs = useMemo(() => [objectOutput, photoOutput], [objectOutput, photoOutput]);

  const capture = useCallback(async (): Promise<CameraStill | null> => {
    const photo = await photoOutput.capturePhoto({ enableShutterSound: false, flashMode: "off" }, {});
    const path = await photo.saveToTemporaryFileAsync();
    const uri = path.startsWith("file://") ? path : `file://${path}`;
    const portrait = photo.orientation === "left" || photo.orientation === "right";
    return {
      uri,
      width: portrait ? photo.height : photo.width,
      height: portrait ? photo.width : photo.height,
    };
  }, [photoOutput]);

  useImperativeHandle(
    ref,
    () => ({
      async grabFrame() {
        const camera = cameraRef.current;
        if (!camera) return null;
        try {
          // The live preview as shown: no shutter, no refocus, a few milliseconds.
          const snapshot = await camera.takeSnapshot();
          const path = await snapshot.saveToTemporaryFileAsync("jpg", 85);
          return { uri: path.startsWith("file://") ? path : `file://${path}`, width: snapshot.width, height: snapshot.height };
        } catch {
          try {
            return await capture();
          } catch {
            return null;
          }
        }
      },
      async takePhoto(options) {
        try {
          const still = await capture();
          if (!still || !options?.base64) return still;
          const { manipulateAsync, SaveFormat } = await import("expo-image-manipulator");
          const encoded = await manipulateAsync(still.uri, [], {
            compress: options.quality ?? 0.65,
            format: SaveFormat.JPEG,
            base64: true,
          });
          return { ...still, uri: encoded.uri, base64: encoded.base64 };
        } catch {
          return null;
        }
      },
    }),
    [capture],
  );

  return (
    <vc.Camera
      ref={cameraRef}
      style={style}
      device="back"
      isActive={active}
      // The app is portrait-only, so follow the screen. "device" needs the motion
      // sensor, which the simulator (and some locked-down phones) don't offer.
      orientationSource="interface"
      outputs={outputs}
      torchMode={torch ? "on" : "off"}
      resizeMode="cover"
      enableNativeTapToFocusGesture
      onError={(error) => {
        if (__DEV__) console.warn("[ScanCamera]", error.message);
      }}
    />
  );
});

// ── Android / older iPhone builds: expo-camera ───────────────────────────────

const ExpoScanCamera = forwardRef<ScanCameraHandle, Props>(function ExpoScanCamera(
  // `active` is ignored here: this camera behaves exactly as it did before vision-camera.
  { style, torch, onBarcodeScanned },
  ref,
) {
  const cameraRef = useRef<CameraView>(null);

  useImperativeHandle(
    ref,
    () => ({
      async grabFrame() {
        try {
          const shot = await cameraRef.current?.takePictureAsync({
            quality: 0.7,
            exif: false,
            shutterSound: false,
            skipProcessing: true,
          });
          return shot?.uri ? { uri: shot.uri, width: shot.width, height: shot.height } : null;
        } catch {
          return null;
        }
      },
      async takePhoto(options) {
        try {
          const shot = await cameraRef.current?.takePictureAsync({
            base64: options?.base64,
            quality: options?.quality ?? 0.65,
            exif: false,
          });
          return shot?.uri ? { uri: shot.uri, width: shot.width, height: shot.height, base64: shot.base64 } : null;
        } catch {
          return null;
        }
      },
    }),
    [],
  );

  return (
    <CameraView
      ref={cameraRef}
      style={style}
      barcodeScannerSettings={{ barcodeTypes: [...EXPO_BARCODE_TYPES] }}
      onBarcodeScanned={onBarcodeScanned}
      enableTorch={torch}
    />
  );
});
