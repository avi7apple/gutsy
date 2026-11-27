/**
 * Pure-logic checks for search as you type: engine query syntax and
 * "Did you mean". Run: npx tsx test-live-search.ts
 */
import { toEngineWords } from "@/lib/product-lookup";
import { suggestSpelling } from "@/lib/spelling";

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail !== undefined ? `  → ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures++;
}
const eq = (label: string, got: unknown, want: unknown) => check(label, got === want, { got, want });

// Word-start match on the last word only
eq("last word gets a wildcard", toEngineWords("honey nut chee", { prefix: true }), "honey nut chee*");
eq("one letter gets no wildcard", toEngineWords("honey n", { prefix: true }), "honey n");
eq("numbers stay exact", toEngineWords("coke 12", { prefix: true }), "coke 12");
eq("no options → unchanged", toEngineWords("oreo thins"), "oreo thins");
// Typos
eq("fuzzy on 4+ letter words", toEngineWords("cherios ab", { fuzzy: true }), "cherios~1 ab");
eq("fuzzy beats prefix on the same word", toEngineWords("cherios", { fuzzy: true, prefix: true }), "cherios~1");

// Did you mean
eq("cherios → cheerios", suggestSpelling("cherios", [{ name: "Cheerios", brand: "General Mills" }]), "cheerios");
eq(
  "only the misspelled word changes",
  suggestSpelling("honey nut cherios", [{ name: "Honey Nut Cheerios", brand: "General Mills" }]),
  "honey nut cheerios",
);
eq("correct spelling → null", suggestSpelling("oreo", [{ name: "Oreo Original", brand: "Oreo" }]), null);
eq("too far apart → null", suggestSpelling("oero", [{ name: "Coca-Cola Zero Sugar", brand: "Coca-Cola" }]), null);
eq("short words never corrected", suggestSpelling("chp", [{ name: "Chips", brand: "Lay's" }]), null);

eq("swapped letters count as one", suggestSpelling("oero", [{ name: "Oreo Original", brand: "Oreo" }]), "oreo");
console.log(failures ? `\n${failures} failed` : "\nAll passed");
process.exitCode = failures ? 1 : 0;
