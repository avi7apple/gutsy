/**
 * Potassium bromate (E924), a flour improver: possibly cancer-causing to humans (IARC
 * Group 2B), banned in the EU, UK and Canada, and in California from January 1, 2027.
 *
 * Labels rarely give it a line of its own. It is printed inside the flour's brackets
 * ("enriched flour (wheat flour, niacin, potassium bromate)") or as "bromated flour".
 */

// "Never bromated", "never bleached or bromated", "no potassium bromate" and "bromate free" say it is NOT there.
const NOT = "(?<!\\b(?:no|non|not|never|without|free of)[\\s-]+(?:\\w+\\s+n?or\\s+)?(?:potassium\\s+)?)";
const FREE = "(?![\\s-]*free\\b)";

export const BROMATED_FLOUR_RE = new RegExp(`${NOT}\\bbromated\\b`, "i");
export const POTASSIUM_BROMATE_RE = new RegExp(`${NOT}\\b(?:bromate|kbro3)\\b${FREE}|\\b(?:e|ins)[\\s-]?924a?\\b`, "i");

/** True when the label says the food was made with potassium bromate, under either name. */
export function hasPotassiumBromate(label: string | null | undefined): boolean {
  return Boolean(label) && (POTASSIUM_BROMATE_RE.test(label!) || BROMATED_FLOUR_RE.test(label!));
}

/**
 * Gives potassium bromate its own line when it is printed inside another one, so the
 * list shows it instead of hiding it behind "flour". Other lines come back unchanged.
 */
export function splitOutBromate(line: string): string[] {
  const open = line.search(/[([]/);
  if (open <= 0 || !POTASSIUM_BROMATE_RE.test(line.slice(open))) return [line];
  // "Potassium bromate (dough conditioner)" is already its own line.
  if (POTASSIUM_BROMATE_RE.test(line.slice(0, open))) return [line];
  const rest = line
    .slice(open)
    .replace(/(?:,\s*)?(?:\band\s+)?(?:\bpotassium\s+)?\b(?:bromate|kbro3)\b(?:\s*\([^()]*\))?/gi, "")
    .replace(/([([])\s*,\s*/g, "$1")
    .replace(/\(\s*\)|\[\s*\]/g, "");
  return [(line.slice(0, open) + rest).trim(), "Potassium Bromate"];
}
