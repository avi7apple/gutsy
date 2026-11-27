import type { ProductInfo } from "@/lib/product-lookup";

/** "Did you mean" for search: pure, no app dependencies. */

/** Edits between two words; two swapped neighbours ("oero" / "oreo") count as one. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

const plainWords = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * The spelling the typo search found: each typed word that isn't in the top
 * hits is swapped for the closest word they do contain (same first letter, at
 * most 2 edits and no more than a third of the word). Null when nothing was misspelled.
 */
export function suggestSpelling(terms: string, hits: Pick<ProductInfo, "name" | "brand">[]): string | null {
  const typed = plainWords(terms);
  if (typed.length === 0 || hits.length === 0) return null;
  const vocabulary = new Set(hits.slice(0, 5).flatMap((h) => plainWords(`${h.brand ?? ""} ${h.name}`)));
  let changed = false;
  const fixed = typed.map((word) => {
    if (vocabulary.has(word) || word.length < 4 || /^\d+$/.test(word)) return word;
    let best: { word: string; distance: number } | null = null;
    for (const candidate of vocabulary) {
      // People rarely mistype the first letter; "oero" isn't "zero".
      if (Math.abs(candidate.length - word.length) > 2 || candidate[0] !== word[0]) continue;
      const distance = editDistance(word, candidate);
      if (distance <= 2 && distance <= Math.floor(word.length / 3) && (!best || distance < best.distance)) {
        best = { word: candidate, distance };
      }
    }
    if (!best) return word;
    changed = true;
    return best.word;
  });
  return changed ? fixed.join(" ") : null;
}

