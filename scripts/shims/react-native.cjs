module.exports = {
  Image: { resolveAssetSource: () => null },
  Platform: { OS: "node", select: (obj) => obj?.default },
};
