import { supabase } from "@/lib/supabase";

/** Read the current favorite status of a saved scan. */
export async function getScanFavoriteStatus(scanId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("meal_scans")
    .select("is_favorite")
    .eq("id", scanId)
    .maybeSingle();

  if (error) {
    console.error("[favorites] Failed to read favorite status:", error);
    return false;
  }
  return Boolean(data?.is_favorite);
}

/** Set (not toggle) the favorite status of a saved scan. */
export async function setScanFavorite(scanId: string, isFavorite: boolean): Promise<void> {
  const { error } = await supabase
    .from("meal_scans")
    .update({ is_favorite: isFavorite })
    .eq("id", scanId);

  if (error) {
    throw error;
  }
}
