import { getAiScanSummary, storedAiSummary } from "@/lib/ai-scan-summary";
import type { SummaryFacts } from "@/types/product-scan";
import { useEffect, useState } from "react";

/**
 * The AI rewrite of a scan's description, or null while it's coming / when there
 * isn't one. Only runs when the text on screen is the rule text the facts were
 * built from, so hand-written copy (onboarding's personal lines) is never replaced.
 * `fresh` is true when it arrived after the card was already showing (fade it in).
 */
export function useAiScanSummary(
  facts: SummaryFacts | undefined,
  shownText: string | undefined,
): { text: string | null; fresh: boolean } {
  const eligible = !!facts && facts.v === 1 && !!shownText && shownText.trim() === facts.ruleText.trim();
  const [state, setState] = useState<{ key: string; text: string | null; fresh: boolean }>(() => {
    const saved = eligible ? storedAiSummary(facts!) : null;
    return { key: facts?.text ?? "", text: saved, fresh: false };
  });

  const key = eligible ? facts!.text : "";
  useEffect(() => {
    if (!eligible || !facts) return;
    const saved = storedAiSummary(facts);
    if (saved) {
      setState({ key, text: saved, fresh: false });
      return;
    }
    let live = true;
    void getAiScanSummary(facts).then((text) => {
      if (live && text) setState({ key, text, fresh: true });
    });
    return () => {
      live = false;
    };
    // facts is identified by its text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, eligible]);

  if (!eligible || state.key !== key) return { text: null, fresh: false };
  return { text: state.text, fresh: state.fresh };
}
