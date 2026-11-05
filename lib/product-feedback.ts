import { supabase } from "@/lib/supabase";

export interface ProductFeedbackInput {
  scanId?: string | null;
  barcode?: string | null;
  productName?: string | null;
  brandName?: string | null;
  gutsyScore?: number | null;
  message: string;
}

/** Submits free-text feedback about a scanned product. Throws on failure. */
export async function submitProductFeedback(input: ProductFeedbackInput): Promise<void> {
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) {
    throw new Error("You need to be signed in to send feedback.");
  }

  const { error } = await supabase.from("product_feedback").insert({
    user_id: data.user.id,
    meal_scan_id: input.scanId ?? null,
    barcode: input.barcode ?? null,
    product_name: input.productName ?? null,
    brand_name: input.brandName ?? null,
    gutsy_score_at_feedback: input.gutsyScore ?? null,
    message: input.message.trim(),
  });

  if (error) {
    throw error;
  }
}
