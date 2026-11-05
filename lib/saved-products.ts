/**
 * Products a user bookmarked without scanning them. Stored apart from meal_scans so
 * saving never creates a scan-history entry. Needs supabase/migrations/20261027000000_saved_products.sql.
 */
import { resolveAuthUserForPersist } from "@/lib/persist-meal-scan";
import { supabase } from "@/lib/supabase";

export type SavedProduct = {
  id: string;
  barcode: string;
  product_name: string;
  brand_name: string | null;
  image_url: string | null;
  gut_score: number | null;
  created_at: string;
};

export type SavedProductInput = {
  barcode: string;
  productName: string;
  brandName?: string | null;
  imageUrl?: string | null;
  gutScore?: number | null;
};

const COLUMNS = "id, barcode, product_name, brand_name, image_url, gut_score, created_at";

export async function isProductSaved(barcode: string): Promise<boolean> {
  const user = await resolveAuthUserForPersist();
  if (!user || !barcode) return false;
  const { data, error } = await supabase
    .from("saved_products")
    .select("id")
    .eq("user_id", user.id)
    .eq("barcode", barcode)
    .maybeSingle();
  if (error) {
    console.warn("[saved-products] Failed to read saved status:", error.message);
    return false;
  }
  return Boolean(data);
}

export async function saveProduct(input: SavedProductInput): Promise<void> {
  const user = await resolveAuthUserForPersist();
  if (!user) throw new Error("Sign in to save products.");
  const { error } = await supabase.from("saved_products").upsert(
    {
      user_id: user.id,
      barcode: input.barcode,
      product_name: input.productName,
      brand_name: input.brandName || null,
      image_url: input.imageUrl || null,
      gut_score: typeof input.gutScore === "number" ? Math.round(input.gutScore) : null,
    },
    { onConflict: "user_id,barcode" },
  );
  if (error) throw error;
}

export async function unsaveProduct(barcode: string): Promise<void> {
  const user = await resolveAuthUserForPersist();
  if (!user) return;
  const { error } = await supabase.from("saved_products").delete().eq("user_id", user.id).eq("barcode", barcode);
  if (error) throw error;
}

export async function listSavedProducts(userId: string): Promise<SavedProduct[]> {
  const { data, error } = await supabase
    .from("saved_products")
    .select(COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as SavedProduct[];
}
