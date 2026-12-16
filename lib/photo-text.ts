import { identityWords } from "@/lib/photo-match";

/**
 * On-device Photo mode: the phone reads the printed words on a package (Apple
 * Vision, see modules/gutsy-vision). These helpers decide which words matter,
 * whether there are enough of them to skip sending the photo, and what to
 * search for while the AI tidies the words into brand / name / flavor.
 */

/** One line of printed text; box as fractions of the upright photo, origin top-left. */
export type TextLine = {
  text: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

const MIN_CONFIDENCE = 0.3;
/** The name or brand on a package front is big print: at least this share of the photo height. */
const MIN_HEADLINE_HEIGHT = 0.025;
const MIN_LETTERS = 5;
const MAX_LINES_FOR_AI = 20;

/** Print that's on every package and never names the product. */
const NOISE_LINE =
  /^(net\s*w(t|eight)|net\b|nutrition|calories|serving|servings|per\b|total\b|amount|daily value|ingredients|contains|distributed|manufactured|made in|product of|best (by|before)|use by|keep|refrigerate|www\.|https?:|©|®|™|new!?$|family size|value size|party size|share size|\d)/i;

function letters(text: string): number {
  return (text.match(/[a-z]/gi) ?? []).length;
}

/** Lines worth reading, biggest print first. Small print, numbers and boilerplate are dropped. */
export function usefulLines(lines: TextLine[]): TextLine[] {
  const seen = new Set<string>();
  return lines
    .map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() }))
    .filter((l) => {
      if (l.confidence < MIN_CONFIDENCE || letters(l.text) < 2 || NOISE_LINE.test(l.text)) return false;
      // Mostly digits and symbols: weights, prices, codes.
      if (letters(l.text) < l.text.replace(/\s/g, "").length * 0.5) return false;
      const key = l.text.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.height - a.height || a.y - b.y);
}

/**
 * Enough big printed words to name a product without sending the photo. A blank
 * counter, a hand or a blurry frame has none, so it costs nothing.
 */
export function hasEnoughPackageText(lines: TextLine[]): boolean {
  const useful = usefulLines(lines);
  if (useful.length === 0 || useful[0].height < MIN_HEADLINE_HEIGHT) return false;
  return useful.reduce((n, l) => n + letters(l.text), 0) >= MIN_LETTERS;
}

/** The lines for the AI, biggest first, each with its print size (percent of the photo height). */
export function formatLinesForAi(lines: TextLine[]): string {
  return usefulLines(lines)
    .slice(0, MAX_LINES_FOR_AI)
    .map((l) => `${l.text} [size ${Math.max(1, Math.round(l.height * 100))}]`)
    .join("\n");
}

/**
 * Searches to start straight from the raw words, before the AI answers. The
 * engine needs every word of a query to match, so each of the two biggest
 * lines is searched alone and then together.
 */
export function rawTextQueries(lines: TextLine[]): string[] {
  const big = usefulLines(lines)
    .filter((l) => l.height >= MIN_HEADLINE_HEIGHT * 0.8)
    .slice(0, 2)
    .map((l) => l.text.replace(/[^a-z0-9&' ]/gi, " ").replace(/\s+/g, " ").trim())
    .filter((t) => letters(t) >= 3);
  const queries = [...big];
  if (big.length === 2) queries.push(`${big[0]} ${big[1]}`);
  return [...new Set(queries.map((q) => q.slice(0, 80)))];
}

/** Identity words of the package's big print, for recognising the same package again. */
export function packageTextWords(lines: TextLine[]): Set<string> {
  return identityWords(...usefulLines(lines).slice(0, 6).map((l) => l.text));
}

function sameWords(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / Math.max(a.size, b.size);
}

type Remembered<T> = { words: Set<string>; value: T; at: number };

/**
 * Packages read recently in this session. Showing the same box again skips the
 * AI and the search. Kept small and short-lived; it never outlives the app.
 */
export class RecentPackages<T> {
  private items: Remembered<T>[] = [];
  constructor(
    private readonly maxItems = 20,
    private readonly maxAgeMs = 30 * 60_000,
    private readonly minSame = 0.75,
  ) {}

  find(lines: TextLine[], now = Date.now()): T | null {
    const words = packageTextWords(lines);
    if (words.size < 2) return null;
    this.items = this.items.filter((i) => now - i.at < this.maxAgeMs);
    let best: Remembered<T> | null = null;
    let bestScore = 0;
    for (const item of this.items) {
      const score = sameWords(words, item.words);
      if (score > bestScore) [best, bestScore] = [item, score];
    }
    return best && bestScore >= this.minSame ? best.value : null;
  }

  remember(lines: TextLine[], value: T, now = Date.now()): void {
    const words = packageTextWords(lines);
    if (words.size < 2) return;
    this.items = [{ words, value, at: now }, ...this.items].slice(0, this.maxItems);
  }

  clear(): void {
    this.items = [];
  }
}
