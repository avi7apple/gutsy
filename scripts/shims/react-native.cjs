const screen = { width: 402, height: 874, scale: 3, fontScale: 1 };

module.exports = {
  Dimensions: { get: () => screen, addEventListener: () => ({ remove() {} }) },
  PixelRatio: { get: () => 3, getFontScale: () => 1, roundToNearestPixel: (n) => n },
  useWindowDimensions: () => screen,
  Image: { resolveAssetSource: () => null },
  Platform: { OS: "node", select: (obj) => obj?.default },
};
