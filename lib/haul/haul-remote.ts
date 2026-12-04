/**
 * The account's copies of the user's hauls (public.user_hauls). Every call is
 * best effort: on failure it reports false/null and the next sync retries.
 */
import { MAX_HAULS, haulEditTime, type HaulTombstone, type RemoteHaulRow } from "@/lib/haul/haul-merge";
import type { Haul } from "@/lib/haul/types";
import { supabase } from "@/lib/supabase";

/** Deleted rows are read too, so deletions reach this phone. */
const READ_LIMIT = MAX_HAULS * 2;

export async function fetchRemoteHauls(userId: string): Promise<RemoteHaulRow[] | null> {
  try {
    const { data, error } = await supabase
      .from("user_hauls")
      .select("id, data, updated_at, deleted_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(READ_LIMIT);
    if (error) {
      console.warn("[hauls] read failed:", error.message);
      return null;
    }
    return (data ?? []) as RemoteHaulRow[];
  } catch {
    return null;
  }
}

export async function uploadHauls(userId: string, hauls: Haul[]): Promise<boolean> {
  if (hauls.length === 0) return true;
  try {
    const rows = hauls.map((haul) => ({
      user_id: userId,
      id: haul.id,
      data: haul,
      created_at: haul.createdAt,
      updated_at: new Date(haulEditTime(haul)).toISOString(),
      deleted_at: null,
    }));
    const { error } = await supabase.from("user_hauls").upsert(rows, { onConflict: "user_id,id" });
    if (error) console.warn("[hauls] upload failed:", error.message);
    return !error;
  } catch {
    return false;
  }
}

export async function markRemoteHaulsDeleted(userId: string, tombs: HaulTombstone[]): Promise<boolean> {
  try {
    const results = await Promise.all(
      tombs.map((t) =>
        supabase
          .from("user_hauls")
          .update({ deleted_at: t.deletedAt, updated_at: t.deletedAt })
          .eq("user_id", userId)
          .eq("id", t.id),
      ),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) console.warn("[hauls] delete failed:", failed.error.message);
    return !failed;
  } catch {
    return false;
  }
}
