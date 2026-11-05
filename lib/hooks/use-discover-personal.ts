import { canonicalBarcodeKey } from "@/lib/barcode-normalize";
import { useAuthUserQuery } from "@/lib/hooks/use-auth-user-query";
import { listSavedProducts, saveProduct, unsaveProduct, type SavedProductInput } from "@/lib/saved-products";
import { supabase } from "@/lib/supabase";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { Alert } from "react-native";

const keyOf = (barcode: string) => canonicalBarcodeKey(barcode) || barcode;

/** Canonical keys of every barcode the user has scanned — the "✓ tried" badge. */
export function useTriedBarcodes(): ReadonlySet<string> {
  const { user } = useAuthUserQuery();
  const { data } = useQuery({
    queryKey: ["triedBarcodes", user?.id ?? "anon"],
    enabled: Boolean(user?.id),
    staleTime: 1000 * 60 * 5,
    retry: false,
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("meal_scans")
        .select("barcode")
        .eq("user_id", user!.id)
        .not("barcode", "is", null)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (rows ?? []).map((r) => r.barcode as string).filter(Boolean);
    },
  });
  return useMemo(() => new Set((data ?? []).map(keyOf)), [data]);
}

/**
 * Saved (bookmarked) products, sharing the ["savedProducts", userId] cache that
 * History's ★ Saved filter and the scan page use.
 */
export function useSavedBarcodes() {
  const queryClient = useQueryClient();
  const { user } = useAuthUserQuery();
  const queryKey = useMemo(() => ["savedProducts", user?.id ?? "anon"], [user?.id]);
  const { data } = useQuery({
    queryKey,
    queryFn: () => listSavedProducts(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 1000 * 60,
    retry: false,
  });
  const saved = useMemo(() => new Set((data ?? []).map((p) => keyOf(p.barcode))), [data]);

  const isSaved = useCallback((barcode: string) => saved.has(keyOf(barcode)), [saved]);

  const toggleSaved = useCallback(
    async (input: SavedProductInput) => {
      if (!user?.id) {
        Alert.alert("Sign in to save", "Saved products are kept with your account.");
        return;
      }
      try {
        if (saved.has(keyOf(input.barcode))) await unsaveProduct(input.barcode);
        else await saveProduct(input);
      } catch (e) {
        console.warn("[discover] save toggle failed:", e);
        Alert.alert("Couldn't update saved products", "Please try again.");
      } finally {
        void queryClient.invalidateQueries({ queryKey: ["savedProducts"] });
      }
    },
    [user?.id, saved, queryClient],
  );

  return { isSaved, toggleSaved };
}
