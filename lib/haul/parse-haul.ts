import type { RawHaulItem } from "@/lib/haul/types";

const MAX_ITEMS = 40;

function extractJson(text: string): unknown | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

function cleanString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "unknown") return null;
  return trimmed.slice(0, 120);
}

/** Validate and de-duplicate the model's output. Exported for testing. */
export function parseHaulResponse(text: string): RawHaulItem[] {
  const parsed = extractJson(text) as { items?: unknown } | null;
  if (!parsed || !Array.isArray(parsed.items)) return [];

  const seen = new Set<string>();
  const out: RawHaulItem[] = [];

  for (const entry of parsed.items) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const name = cleanString(rec.name);
    if (!name) continue;
    const brand = cleanString(rec.brand);
    const kind = rec.kind === "fresh" ? "fresh" : "packaged";

    const key = `${name.toLowerCase()}|${(brand ?? "").toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    out.push({ name, brand, kind });
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}
