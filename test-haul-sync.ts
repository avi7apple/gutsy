/**
 * Hauls saved to the account: a new phone gets them back, edits and deletions
 * travel between phones, and offline changes go up on the next sync.
 *
 * Run: npm run test:haul-sync
 */
import assert from "node:assert/strict";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { mergeHauls, type RemoteHaulRow } from "@/lib/haul/haul-merge";
import { deleteHaul, listHauls, saveHaul, subscribeToHauls, syncHauls } from "@/lib/haul/haul-store";
import type { Haul } from "@/lib/haul/types";
import { finishTrip } from "@/lib/trip/finish-trip";
import { getActiveTrip, recordTripDecision, startTrip } from "@/lib/trip/trip-store";

const g = globalThis as unknown as {
  __remoteHauls: Map<string, RemoteHaulRow>;
  __testUserId: string | null;
  __remoteOnline: boolean;
  __authHangs: boolean;
};

let failed = 0;
async function check(name: string, run: () => Promise<void> | void) {
  try {
    await run();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${(error as Error).message}`);
  }
}

const haul = (id: string, createdAt: string, extra: Partial<Haul> = {}): Haul => ({
  id,
  createdAt,
  items: [],
  cartScore: 70,
  source: "trip",
  ...extra,
});
const row = (h: Haul, updated: string, deleted: string | null = null): RemoteHaulRow => ({
  id: h.id,
  data: h,
  updated_at: updated,
  deleted_at: deleted,
});
const settle = () => new Promise((r) => setTimeout(r, 20));
/** A different phone (or a reinstall): same account, empty storage. */
async function newPhone() {
  await AsyncStorage.clear();
}
const ids = (list: Haul[]) => list.map((h) => h.id).join(",");

async function main() {
  // ── The merge rules ──
  const a = haul("a", "2026-12-01T10:00:00Z");
  const b = haul("b", "2026-12-02T10:00:00Z");

  await check("a haul only on this phone is kept and uploaded", () => {
    const r = mergeHauls([a], [], []);
    assert.equal(ids(r.hauls), "a");
    assert.equal(ids(r.upload), "a");
    assert.equal(r.changed, false);
  });

  await check("a haul only on the account is downloaded, newest first", () => {
    const r = mergeHauls([a], [], [row(b, b.createdAt)]);
    assert.equal(ids(r.hauls), "b,a");
    assert.equal(r.changed, true);
  });

  await check("the newer edit wins either way", () => {
    const mineOld = { ...a, cartScore: 50 };
    const theirsNew = { ...a, cartScore: 90 };
    const r1 = mergeHauls([mineOld], [], [row(theirsNew, "2026-12-03T00:00:00Z")]);
    assert.equal(r1.hauls[0].cartScore, 90);
    assert.equal(r1.upload.length, 0);
    const mineNew = { ...a, cartScore: 60, updatedAt: "2026-12-04T00:00:00Z" };
    const r2 = mergeHauls([mineNew], [], [row(theirsNew, "2026-12-03T00:00:00Z")]);
    assert.equal(r2.hauls[0].cartScore, 60);
    assert.equal(ids(r2.upload), "a");
  });

  await check("deleted on another phone: removed here", () => {
    const r = mergeHauls([a, b], [], [row(a, "2026-12-03T00:00:00Z", "2026-12-03T00:00:00Z")]);
    assert.equal(ids(r.hauls), "b");
    assert.equal(r.changed, true);
  });

  await check("deleted here: the deletion is sent, not re-downloaded", () => {
    const r = mergeHauls([], [{ id: "a", deletedAt: "2026-12-03T00:00:00Z" }], [row(a, a.createdAt)]);
    assert.equal(r.hauls.length, 0);
    assert.equal(ids(r.deletions as unknown as Haul[]), "a");
  });

  await check("edited elsewhere after this phone deleted it: the edit stays", () => {
    const r = mergeHauls([], [{ id: "a", deletedAt: "2026-12-03T00:00:00Z" }], [row(a, "2026-12-04T00:00:00Z")]);
    assert.equal(ids(r.hauls), "a");
    assert.equal(r.deletions.length, 0);
  });

  // ── The store, with an in-memory account ──
  g.__testUserId = "user-1";

  await check("a saved haul reaches the account and a new phone gets it back", async () => {
    await newPhone();
    g.__remoteHauls.clear();
    await saveHaul(haul("t1", "2026-12-04T09:00:00Z"));
    await settle();
    assert.ok(g.__remoteHauls.has("user-1:t1"));
    await newPhone();
    assert.equal((await listHauls()).length, 0);
    assert.equal(await syncHauls({ force: true }), true);
    assert.equal(ids(await listHauls()), "t1");
  });

  await check("hauls already on the phone before sync existed are uploaded", async () => {
    await newPhone();
    g.__remoteHauls.clear();
    await AsyncStorage.setItem("gutsy:hauls:v1:user-1", JSON.stringify([haul("old", "2026-11-01T00:00:00Z")]));
    await syncHauls({ force: true });
    await settle();
    assert.ok(g.__remoteHauls.has("user-1:old"));
  });

  await check("a deletion reaches other phones", async () => {
    await newPhone();
    g.__remoteHauls.clear();
    await saveHaul(haul("d1", "2026-12-04T09:00:00Z"));
    await saveHaul(haul("d2", "2026-12-04T10:00:00Z"));
    await settle();
    await deleteHaul("d1");
    await settle();
    assert.ok(g.__remoteHauls.get("user-1:d1")?.deleted_at);
    await newPhone();
    await syncHauls({ force: true });
    assert.equal(ids(await listHauls()), "d2");
  });

  await check("offline: a save and a delete go up on the next sync", async () => {
    await newPhone();
    g.__remoteHauls.clear();
    await saveHaul(haul("k", "2026-12-04T08:00:00Z"));
    await settle();
    g.__remoteOnline = false;
    await saveHaul(haul("off", "2026-12-04T11:00:00Z"));
    await deleteHaul("k");
    await settle();
    assert.ok(!g.__remoteHauls.has("user-1:off"));
    assert.equal(g.__remoteHauls.get("user-1:k")?.deleted_at, null);
    g.__remoteOnline = true;
    await syncHauls({ force: true });
    await settle();
    assert.ok(g.__remoteHauls.has("user-1:off"));
    assert.ok(g.__remoteHauls.get("user-1:k")?.deleted_at);
    await newPhone();
    await syncHauls({ force: true });
    assert.equal(ids(await listHauls()), "off");
  });

  await check("another account's hauls never show", async () => {
    await newPhone();
    g.__testUserId = "user-2";
    await syncHauls({ force: true });
    assert.equal((await listHauls()).length, 0);
    g.__testUserId = "user-1";
  });

  await check("signed out: nothing is sent", async () => {
    await newPhone();
    g.__remoteHauls.clear();
    g.__testUserId = null;
    await saveHaul(haul("anon", "2026-12-04T08:00:00Z"));
    await settle();
    assert.equal(await syncHauls({ force: true }), false);
    assert.equal(g.__remoteHauls.size, 0);
    g.__testUserId = "user-1";
  });

  await check("finishing a trip never waits for the server", async () => {
    await newPhone();
    g.__authHangs = true;
    g.__remoteOnline = false;
    await startTrip("home");
    await recordTripDecision({ name: "Oats", brand: null, barcode: "1", score: 80 }, "got");
    const slow = new Promise<"slow">((r) => setTimeout(() => r("slow"), 500));
    const finished = await Promise.race([finishTrip(), slow]);
    assert.ok(finished && finished !== "slow", "still waiting after half a second");
    assert.equal(ids(await listHauls()), finished.id);
    assert.equal(await getActiveTrip(), null);
    g.__authHangs = false;
    g.__remoteOnline = true;
  });

  await check("screens hear about saves, deletions and synced hauls, and nothing else", async () => {
    await newPhone();
    g.__remoteHauls.clear();
    const seen: string[] = [];
    const stop = subscribeToHauls(() => void listHauls().then((list) => seen.push(ids(list))));
    await saveHaul(haul("s1", "2026-12-04T08:00:00Z"));
    await settle();
    await syncHauls({ force: true });
    await settle();
    assert.deepEqual(seen, ["s1"]);
    await AsyncStorage.clear();
    await syncHauls({ force: true });
    await settle();
    await deleteHaul("s1");
    await settle();
    assert.deepEqual(seen, ["s1", "s1", ""]);
    stop();
    await saveHaul(haul("s2", "2026-12-04T09:00:00Z"));
    await settle();
    assert.equal(seen.length, 3);
  });

  console.log(failed ? `\n${failed} failed.` : "\nAll checks passed.");
  if (failed) process.exit(1);
}

void main();
