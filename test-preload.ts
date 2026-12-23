/**
 * Loading products before they're tapped: what loads, in what order, and what it may
 * use. No network: the work is faked for the order checks, and fetch and the shared
 * cache are fakes for the rest.
 * Run: npm run test:preload
 */
import { createPreloadScheduler, PHONE_LOOKUPS_PER_MIN, type PreloadTarget } from "@/lib/preload/scheduler";
import type { ProductInfo } from "@/lib/product-lookup";

type Fake = { records: Record<string, ProductInfo>; serverRecords?: Record<string, ProductInfo>; delayMs: number; reads: string[][]; fills: string[][]; serverFetches?: string[][] };
const shared: Fake = { records: {}, serverRecords: {}, delayMs: 0, reads: [], fills: [], serverFetches: [] };
(globalThis as unknown as { __fakeSharedCache: Fake }).__fakeSharedCache = shared;
process.env.EXPO_PUBLIC_OPENFDA_API_KEY = "test-key";
// Node can't load the bundled logos the recall code points to.
for (const ext of [".png", ".jpg", ".jpeg", ".webp"]) require.extensions[ext] = () => undefined;

const urls: string[] = [];
let fdaStatus = 404;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  urls.push(url);
  return new Response("{}", { status: url.includes("api.fda.gov") ? fdaStatus : 404 });
}) as typeof fetch;

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
/** Wait until the made-up work goes quiet, however busy the computer is. */
async function settled(log: string[], w: { atOnce: number }) {
  for (let quiet = 0, last = -1; quiet < 8; ) {
    await tick(10);
    quiet = log.length === last && w.atOnce === 0 ? quiet + 1 : 0;
    last = log.length;
  }
}
const p = (n: number, extra: Partial<PreloadTarget> = {}): PreloadTarget => ({ id: `p:${n}`, barcode: String(n), ...extra });
const s = (n: number): PreloadTarget => ({ id: `s:${n}`, scanId: String(n) });

/** A scheduler over made-up work. `server`: products the server has. */
function world(server: (id: string) => boolean = () => true) {
  const log: string[] = [];
  const records = new Set<string>();
  const prepared = new Set<string>();
  const swaps = new Set<string>();
  const w = { log, records, prepared, swaps, blocked: false, fail: new Set<string>(), atOnce: 0, mostAtOnce: 0, clock: 1_000_000 };
  const scheduler = createPreloadScheduler({
    hasRecord: (t) => records.has(t.id),
    fetchRecords: async (ts) => {
      log.push(`records ${ts.map((t) => t.id).join()}`);
      await tick();
      ts.filter((t) => server(t.id)).forEach((t) => records.add(t.id));
    },
    fetchScans: async (ts) => {
      log.push(`scans ${ts.map((t) => t.id).join()}`);
      await tick();
      ts.forEach((t) => prepared.add(t.id));
    },
    prepare: async (t) => {
      log.push(`full ${t.id}`);
      w.mostAtOnce = Math.max(w.mostAtOnce, ++w.atOnce);
      await tick();
      w.atOnce--;
      if (w.fail.has(t.id)) throw new Error("no luck");
      records.add(t.id);
      prepared.add(t.id);
    },
    isPrepared: (t) => prepared.has(t.id),
    warm: async (t) => {
      log.push(`warm ${t.id}`);
      await tick();
    },
    loadSwaps: async (t) => {
      log.push(`swaps ${t.id}`);
      await tick();
      swaps.add(t.id);
    },
    hasSwaps: (t) => swaps.has(t.id),
    isBlocked: () => w.blocked,
    now: () => w.clock,
  });
  return { ...w, w, scheduler };
}
const count = (log: string[], prefix: string) => log.filter((l) => l.startsWith(prefix)).length;

async function main() {
  {
    const { scheduler, log, w } = world();
    scheduler.setWanted([p(1), p(2), p(3), p(4)], [p(5), p(6)]);
    await settled(log, w);
    check("records for every card in view come in one batch", log[0] === "records p:1,p:2,p:3,p:4,p:5,p:6" && count(log, "records") === 1);
    check("cards on screen get their full page, top first", log.filter((l) => l.startsWith("full")).join() === "full p:1,full p:2,full p:3,full p:4");
    check("at most three pages are built at once", w.mostAtOnce === 3);
    check("cards below the screen get no full page (no AI text)", !log.includes("full p:5") && log.includes("warm p:5") && log.includes("warm p:6"));
    check("swaps come after everything else", log.findIndex((l) => l.startsWith("swaps")) > log.lastIndexOf("warm p:6"));
    check("swaps load for the cards on screen only", count(log, "swaps") === 4);
    check("a finished card isn't asked about again", scheduler.isDone(p(1)) && !scheduler.isDone(p(5)));
    const before = log.length;
    scheduler.setWanted([p(1), p(2), p(3), p(4)], []);
    await settled(log, w);
    check("coming back to the same page loads nothing twice", log.length === before);
  }
  {
    const { scheduler, log, w } = world();
    scheduler.setWanted([p(1), p(2), p(3), p(4), p(5), p(6)], []);
    while (!log.includes("full p:1")) await tick(1);
    scheduler.setWanted([p(9)], []);
    await settled(log, w);
    check("cards scrolled away before their turn are dropped", !log.includes("full p:6") && log.includes("full p:9"));
  }
  {
    const { scheduler, log, w } = world();
    scheduler.setWanted([s(1), s(2), p(3)], [s(4)]);
    await settled(log, w);
    check("saved scans load in one query", log[0] === "scans s:1,s:2,s:4" && count(log, "scans") === 1);
    check("saved scans aren't built again", count(log, "full s:") === 0 && log.includes("full p:3"));
  }
  {
    const { scheduler, log, w } = world();
    scheduler.setWanted([p(1, { swaps: false })], []);
    await settled(log, w);
    check("swap cards don't load swaps of their own", count(log, "swaps") === 0 && scheduler.isDone(p(1, { swaps: false })));
  }
  {
    const { scheduler, log, w } = world(() => false);
    scheduler.setWanted(Array.from({ length: 12 }, (_, i) => p(i + 1)), [p(20)]);
    await settled(log, w);
    check(`products the server lacks: at most ${PHONE_LOOKUPS_PER_MIN} phone lookups a minute`, count(log, "full") === PHONE_LOOKUPS_PER_MIN);
    check("cards below the screen never use a phone lookup", !log.includes("warm p:20"));
    scheduler.reset();
  }
  {
    const { scheduler, log, w } = world((id) => id !== "p:2");
    w.blocked = true;
    scheduler.setWanted([p(1), p(2)], []);
    await settled(log, w);
    check("while Open Food Facts blocks the phone: no phone lookups, no swap searches", log.includes("full p:1") && !log.includes("full p:2") && count(log, "swaps") === 0);
    scheduler.reset();
  }
  {
    const { scheduler, log, w } = world();
    w.fail.add("p:1");
    for (let i = 0; i < 5; i++) {
      scheduler.setWanted([p(1)], []);
      await settled(log, w);
    }
    check("a product that fails isn't retried straight away", count(log, "full p:1") === 1);
    w.clock += 3 * 60_000;
    scheduler.setWanted([p(1)], []);
    await settled(log, w);
    check("but it is after a couple of minutes", count(log, "full p:1") === 2);
  }
  {
    const { scheduler, log, w } = world(() => false);
    scheduler.setWanted([p(1, { curated: { name: "Oat Bar", brand: "Acme" } })], []);
    await settled(log, w);
    check("a card pinned by name keeps its own lookup (record choice unchanged)", count(log, "records") === 0 && log.includes("full p:1"));
  }

  // The server path, with the real product store.
  const canonical = await import("@/lib/canonical-product");
  const record = (barcode: string): ProductInfo => ({
    name: "Granola",
    brand: "Cache Co",
    barcode,
    ingredients: "oats, honey",
    nutrition: { calories: 420, protein_g: 9, carbs_g: 64, fat_g: 14, sugar_g: 20 },
    source: "openfoodfacts",
  });
  {
    const [a, b, c] = ["0099999990001", "0099999990002", "0099999990003"];
    shared.records[a] = record(a);
    shared.serverRecords![b] = record(b);
    await canonical.loadCanonicalThroughServer([a, b, c]);
    check("records come from our cache, then our server", !!canonical.getCachedCanonicalProduct(a) && !!canonical.getCachedCanonicalProduct(b));
    check("the server is only asked for what the cache lacks", shared.serverFetches!.length === 1 && shared.serverFetches![0].join() === [b, c].join());
    check("a product nobody has stays missing", canonical.getCachedCanonicalProduct(c) === null);
    check("the phone never called Open Food Facts", !urls.some((u) => u.includes("openfoodfacts")));
  }

  {
    // One product the server has to fetch must not hold up the ones it already has.
    const records = new Set<string>();
    const log: string[] = [];
    let finishBatch = () => {};
    const s1 = createPreloadScheduler({
      hasRecord: (t) => records.has(t.id),
      fetchRecords: () => new Promise((r) => (finishBatch = r)),
      fetchScans: async () => {},
      prepare: async (t) => void log.push(t.id),
      isPrepared: () => false,
      warm: async () => {},
      loadSwaps: async () => {},
      hasSwaps: () => false,
      isBlocked: () => false,
    });
    s1.setWanted([p(1), p(2)], []);
    records.add("p:1");
    s1.recordArrived();
    await tick();
    check("a card starts as soon as its own record is in", log.join() === "p:1");
    finishBatch();
    s1.reset();
  }

  // Recall checks.
  const { checkProductRecall } = await import("@/lib/product-recalls");
  const item = (n: number) => ({ barcode: `009999999100${n}`, productName: "Honey Granola", brandName: "Cache Co" });
  const fda = () => urls.filter((u) => u.includes("api.fda.gov"));
  {
    urls.length = 0;
    const r = await checkProductRecall({ ...item(1), background: true });
    check("checks ahead of time don't use the shared FDA key", r.status === "clear" && fda().length === 2 && !fda().some((u) => u.includes("api_key")));
    await checkProductRecall(item(1));
    check("opening the product reuses that check", fda().length === 2);
    urls.length = 0;
    await checkProductRecall(item(2));
    check("a product someone opened is checked with the key", fda().length === 2 && fda().every((u) => u.includes("api_key=test-key")));
  }
  {
    urls.length = 0;
    fdaStatus = 429;
    const early = await checkProductRecall({ ...item(3), background: true });
    fdaStatus = 404;
    const opened = await checkProductRecall(item(3));
    check("a failed check ahead of time is asked again on open", early.status === "unknown" && opened.status === "clear");
  }

  console.log(failures === 0 ? "\nAll preload checks passed." : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
