// Test stand-in for lib/shared-product-cache.ts: answers come from
// globalThis.__fakeSharedCache, set by the test ({ records, delayMs, reads, fills }).
const Module = require("module");
const path = require("path");

const state = () => globalThis.__fakeSharedCache;
const fake = {
  async readSharedProducts(barcodes) {
    const s = state();
    s.reads.push([...barcodes]);
    await new Promise((r) => setTimeout(r, s.delayMs));
    const found = new Map();
    for (const b of barcodes) if (s.records[b]) found.set(b, s.records[b]);
    return found;
  },
  // One product fetched by the server right now: from `serverRecords`, after `serverDelayMs`.
  async fetchSharedProductNow(barcode) {
    const s = state();
    (s.serverFetches ??= []).push([barcode]);
    if (s.serverDelayMs) await new Promise((r) => setTimeout(r, s.serverDelayMs));
    return s.serverRecords?.[barcode] ?? null;
  },
  // The server fetching products for us: answers from `serverRecords` when the test sets it.
  async fetchSharedProductsNow(barcodes) {
    const s = state();
    (s.serverFetches ??= []).push([...barcodes]);
    const found = new Map();
    for (const b of barcodes) if (s.serverRecords?.[b]) found.set(b, s.serverRecords[b]);
    return found;
  },
  fillSharedProducts(barcodes) {
    state().fills.push([...barcodes]);
  },
};

const originalResolve = Module._resolveFilename;
const FAKE_PATH = path.join(__dirname, "fake-shared-product-cache.cjs");
Module._resolveFilename = function fakeSharedCache(request, parent, isMain, options) {
  const resolved = originalResolve.call(this, request, parent, isMain, options);
  if (resolved.endsWith(path.join("lib", "shared-product-cache.ts"))) return FAKE_PATH;
  return resolved;
};
module.exports = fake;
