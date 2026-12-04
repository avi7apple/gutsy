/**
 * The AI-written version of the 2–3 sentence description at the top of a scan.
 *
 * The rule text (lib/scan-description.ts) always shows first. When the scan carries
 * `summaryFacts`, the card asks the AI to rewrite it from those facts only, and
 * swaps the new text in if it passes every check below. If the call fails, times
 * out, or the text breaks a rule, the rule text simply stays.
 *
 * Grounding rules (the user's choice, 2026-12-04):
 *   - The AI sees only our own data: label numbers, first ingredients, flags, the
 *     user's matched answers and the rule text.
 *   - Every number in the reply must appear in those facts, or the reply is dropped.
 *   - No disease or medical claims (checked with a word list).
 *
 * Results are kept on the phone, keyed by a hash of the facts, so reopening a scan
 * from History shows the same text without another call.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { type AiFeature, fetchGroqChat, GROQ_TEXT_MODEL, isGroqAvailable } from "@/lib/groq-client";
import { checkSummary } from "@/lib/ai-scan-summary-facts";
import { SUMMARY_SYSTEM_PROMPT } from "@/lib/ai-scan-summary-prompt";
import type { SummaryFacts } from "@/types/product-scan";

/** Off switch without a code change: build with EXPO_PUBLIC_AI_SCAN_SUMMARY=off. */
export const AI_SCAN_SUMMARY_ON = process.env.EXPO_PUBLIC_AI_SCAN_SUMMARY !== "off";

const FEATURE: AiFeature = "scan_summary";
const TIMEOUT_MS = 9_000;
const MAX_TOKENS = 180;
const STORAGE_KEY = "gutsy.aiScanSummary.v2";
const MAX_STORED = 300;

// ── Call ─────────────────────────────────────────────────────────────────────

async function askAi(facts: SummaryFacts, signal: AbortSignal): Promise<string | null> {
  const res = await fetchGroqChat(
    {
      model: GROQ_TEXT_MODEL,
      messages: [
        { role: "system", content: SUMMARY_SYSTEM_PROMPT },
        { role: "user", content: `Facts:\n${facts.text}\n\nWrite the description now.` },
      ],
      max_tokens: MAX_TOKENS,
      temperature: 0.3,
      feature: FEATURE,
    },
    signal,
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;
  return content ? checkSummary(content, facts) : null;
}

// ── Cache ────────────────────────────────────────────────────────────────────

function hashText(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

let stored: Map<string, string> | null = null;
let loading: Promise<Map<string, string>> | null = null;
const inflight = new Map<string, Promise<string | null>>();

function loadStored(): Promise<Map<string, string>> {
  if (stored) return Promise.resolve(stored);
  if (!loading) {
    loading = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => new Map<string, string>(raw ? (JSON.parse(raw) as [string, string][]) : []))
      .catch(() => new Map<string, string>())
      .then((m) => (stored = m));
  }
  return loading;
}

function save(key: string, text: string): void {
  if (!stored) return;
  stored.delete(key);
  stored.set(key, text);
  while (stored.size > MAX_STORED) stored.delete(stored.keys().next().value as string);
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...stored])).catch(() => undefined);
}

/** The saved AI text for these facts, if this phone already has it (sync; after first load). */
export function storedAiSummary(facts: SummaryFacts): string | null {
  return stored?.get(hashText(facts.text)) ?? null;
}

/**
 * The AI description for these facts, or null (AI off, failed, or broke a rule).
 * One retry when the first reply fails the checks. Never throws.
 */
export function getAiScanSummary(facts: SummaryFacts): Promise<string | null> {
  if (!AI_SCAN_SUMMARY_ON || !isGroqAvailable()) return Promise.resolve(null);
  const key = hashText(facts.text);
  const running = inflight.get(key);
  if (running) return running;
  const job = (async () => {
    const saved = (await loadStored()).get(key);
    if (saved) return saved;
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const text = await askAi(facts, controller.signal);
        if (text) {
          save(key, text);
          return text;
        }
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  })().finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

/** How long a scan waits for the AI text before showing the rule text instead. */
export const AI_SUMMARY_WAIT_MS = 3_500;

/**
 * The AI text if it's ready within `waitMs` (a saved one is instant), else null.
 * A call still running keeps going and is saved for the next view.
 */
export function getAiScanSummaryWithin(facts: SummaryFacts, waitMs: number): Promise<string | null> {
  return Promise.race([
    getAiScanSummary(facts),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), waitMs)),
  ]);
}

void loadStored();
