import { callGroqRaw } from "@/lib/analyze-scan";
import { GROQ_VISION_MODEL } from "@/lib/groq-client";
import { parseHaulResponse } from "@/lib/haul/parse-haul";
import type { RawHaulItem } from "@/lib/haul/types";

// A crowded photo is slower than a single label scan.
const HAUL_REQUEST_TIMEOUT_MS = 30_000;

const SYSTEM_PROMPT = `You read photos of groceries laid out on a counter, table or in a bag.
List every distinct food or drink product you can clearly see.

Rules:
- For packaged products, give the product name as printed on the package and the brand. If you cannot read the brand, use null.
- For loose fresh items (fruit, vegetables, bread loaves, eggs, fresh meat), set kind to "fresh" and give a plain name like "Bananas". Brand is null.
- Only list what you can actually see. Do NOT guess products that are hidden, cut off or unreadable.
- List each distinct product once, even if there are several of it.
- Ignore non-food items (bags, receipts, household items).

Respond with exactly one JSON object and nothing else:
{"items":[{"name":"string","brand":"string or null","kind":"packaged" or "fresh"}]}`;

/**
 * Reads one photo of groceries and returns the products it can see.
 * `base64` is a JPEG without the data-URL prefix.
 */
export async function readHaulPhoto(base64: string): Promise<RawHaulItem[]> {
  const raw = await callGroqRaw(
    [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          { type: "text", text: "List the groceries in this photo." },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64}` } },
        ],
      },
    ],
    GROQ_VISION_MODEL,
    HAUL_REQUEST_TIMEOUT_MS,
    "haul_read",
  );
  return parseHaulResponse(raw);
}
