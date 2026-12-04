/**
 * Merges the hauls on this phone with the account's copies (public.user_hauls).
 * Pure: no storage or network, so it runs in Node tests (test-haul-sync.ts).
 *
 * Per haul, the newer edit wins (updatedAt, else createdAt). A haul deleted on one
 * phone is removed from the others, unless it was edited after the deletion.
 */
import type { Haul } from "@/lib/haul/types";

export const MAX_HAULS = 52;

/** A row of public.user_hauls. */
export type RemoteHaulRow = {
  id: string;
  data: Haul;
  updated_at: string;
  deleted_at: string | null;
};

/** A haul deleted on this phone whose deletion hasn't reached the account yet. */
export type HaulTombstone = { id: string; deletedAt: string };

export type HaulMergeResult = {
  /** What this phone should keep, newest first. */
  hauls: Haul[];
  /** Hauls that are new or newer here: upload them. */
  upload: Haul[];
  /** Deletions to mark on the account. */
  deletions: HaulTombstone[];
  /** Whether `hauls` differs from what the phone had. */
  changed: boolean;
};

export function haulEditTime(haul: Haul): number {
  const t = Date.parse(haul.updatedAt ?? haul.createdAt);
  return Number.isFinite(t) ? t : 0;
}

function time(iso: string | null | undefined): number {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : 0;
}

export function mergeHauls(
  local: Haul[],
  tombstones: HaulTombstone[],
  remote: RemoteHaulRow[],
): HaulMergeResult {
  const localById = new Map(local.map((h) => [h.id, h]));
  const remoteById = new Map(remote.map((r) => [r.id, r]));
  const tombById = new Map(tombstones.map((t) => [t.id, t]));
  const ids = new Set([...localById.keys(), ...remoteById.keys(), ...tombById.keys()]);

  const kept: Haul[] = [];
  const upload: Haul[] = [];
  const deletions: HaulTombstone[] = [];
  let changed = false;

  for (const id of ids) {
    const mine = localById.get(id);
    const row = remoteById.get(id);
    const tomb = tombById.get(id);

    // Deleted on this phone.
    if (tomb) {
      if (row && !row.deleted_at && time(row.updated_at) > time(tomb.deletedAt)) {
        // Edited on another phone after this one deleted it: keep the edit.
        kept.push(row.data);
        changed = true;
      } else if (row && !row.deleted_at) {
        deletions.push(tomb);
      }
      continue;
    }

    // Deleted on another phone.
    if (row?.deleted_at) {
      if (mine && haulEditTime(mine) > time(row.deleted_at)) {
        kept.push(mine);
        upload.push(mine);
      } else if (mine) {
        changed = true;
      }
      continue;
    }

    if (mine && row) {
      const mineTime = haulEditTime(mine);
      const rowTime = time(row.updated_at);
      if (rowTime > mineTime) {
        kept.push(row.data);
        changed = true;
      } else {
        kept.push(mine);
        if (mineTime > rowTime) upload.push(mine);
      }
    } else if (row) {
      kept.push(row.data);
      changed = true;
    } else if (mine) {
      kept.push(mine);
      upload.push(mine);
    }
  }

  kept.sort((a, b) => time(b.createdAt) - time(a.createdAt));
  const hauls = kept.slice(0, MAX_HAULS);
  if (hauls.length !== local.length || hauls.some((h, i) => h !== local[i])) changed = true;
  // Only upload what this phone keeps.
  const keptIds = new Set(hauls.map((h) => h.id));
  return { hauls, upload: upload.filter((h) => keptIds.has(h.id)), deletions, changed };
}
