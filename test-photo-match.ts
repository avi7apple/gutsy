/**
 * Pure-logic checks for instant photo scans: which US record a package
 * reading picks. Fixtures are real Search-a-licious hits (trimmed) from the
 * 2026-11-27 benchmark, where the first version picked the wrong variant.
 * Run: npx tsx test-photo-match.ts
 */
import { photoSearchQueries, rankPhotoHits } from "@/lib/photo-match";
import { searchTagToText } from "@/lib/product-lookup";
import type { ProductInfo } from "@/lib/product-lookup";

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail !== undefined ? `  → ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures++;
}
/** A search hit; real records have their own package photo unless `bare`. */
const hit = (barcode: string, brand: string, name: string, extra: Partial<ProductInfo> & { bare?: boolean } = {}): ProductInfo => {
  const { bare, ...rest } = extra;
  return {
    barcode,
    brand,
    name,
    imageUrl: bare ? undefined : `https://images.openfoodfacts.org/images/products/${barcode}/front_en.1.400.jpg`,
    nutrition: {},
    source: "openfoodfacts",
    ...rest,
  } as ProductInfo;
};

// Brand tags from the search engine
check("brand tag slug → words", searchTagToText("xx:general-mills") === "general mills");
check("brand tag text keeps case", searchTagToText("xx:KIRKLAND Signature") === "KIRKLAND Signature");
check("plain brand untouched", searchTagToText("Coca-Cola") === "Coca-Cola");

// Plain Cheerios, not Multi Grain or Apple Cinnamon
{
  const m = rankPhotoHits({ brand: "General Mills", product_name: "Cheerios" }, [
    hit("0499005286807", "General Mills", "General Mills Multi Grain Cheerios"),
    hit("0016000275188", "Cheerios", "General Mills Cheerios Apple Cinnamon Cereal"),
    hit("0016000348516", "General Mills", "General Mills, Cheerios, Oat Cereal"),
  ]);
  check("Cheerios → plain record", m.best?.barcode === "0016000348516", m.best?.name);
  check("Cheerios → variants offered as others", m.others.length >= 1 && !m.others.some((o) => o === m.best));
}

// Plain Goldfish Cheddar, not whole grain
{
  const m = rankPhotoHits({ brand: "Pepperidge Farm", product_name: "Goldfish", variant: "Cheddar" }, [
    hit("1", "Pepperidge Farm", "Goldfish whole grain cheddar crackers"),
    hit("2", "Pepperidge Farm", "Goldfish Cheddar Baked Snack Crackers", { scans: 10 }),
  ]);
  check("Goldfish Cheddar → not whole grain", m.best?.barcode === "2", m.best?.name);
}

// 2026-11-28 device report: the bare 2020 copy (no brand, no photo, never
// scanned) won and the card borrowed a photo of Fromage Blanc. Real hits.
{
  const m = rankPhotoHits({ brand: "Pepperidge Farm", product_name: "Goldfish", variant: "Cheddar" }, [
    hit("0014100046257", "", "Pepperidge farm goldfish crackers cheddar", { bare: true }),
    hit("0014100075233", "Pepperidge Farm", "Goldfish Baked Snack Crackers Cheddar", { scans: 37 }),
    hit("0014100086079", "Pepperidge Farm", "Goldfish Colors Cheddar", { scans: 9 }),
    hit("0014100085478", "Goldfish", "Goldfish Cheddar", { scans: 39 }),
    hit("0014100052951", "Goldfish", "Goldfish Cheddar", { scans: 9 }),
  ]);
  check("Goldfish → never the bare copy", m.best?.barcode !== "0014100046257", m.best);
  check("Goldfish → sub-brand record, most scanned", m.best?.barcode === "0014100085478", m.best?.name);
  check("Goldfish → others prefer real records", m.others[0]?.barcode !== "0014100046257", m.others.map((o) => o.barcode));
}

// Only bare copies match → no pick (the pill asks for the barcode)
{
  const m = rankPhotoHits({ brand: "Pepperidge Farm", product_name: "Goldfish", variant: "Cheddar" }, [
    hit("0014100046257", "", "Pepperidge farm goldfish crackers cheddar", { bare: true }),
  ]);
  check("only bare copies → no match", m.best === null, m.best);
}

// Equally good matches: the one more people scanned wins
{
  const m = rankPhotoHits({ brand: "Kellogg's", product_name: "Frosted Flakes" }, [
    hit("31", "Kellogg's", "Frosted Flakes", { scans: 2 }),
    hit("32", "Kellogg's", "Frosted Flakes", { scans: 40 }),
  ]);
  check("tie → most scanned", m.best?.barcode === "32", m.best);
}

// Store-brand copy loses to the brand in hand
{
  const m = rankPhotoHits({ brand: "Jif", product_name: "Peanut Butter", variant: "Creamy" }, [
    hit("10", "Great Value", "Creamy Peanut Butter"),
    hit("11", "Jif", "Creamy Peanut Butter"),
  ]);
  check("Jif → Jif, not store brand", m.best?.barcode === "11", m.best?.brand);
}

// Nothing close → no guess
{
  const m = rankPhotoHits({ brand: "Heinz", product_name: "Tomato Ketchup" }, [hit("20", "Oreo", "Original Sandwich Cookies")]);
  check("unrelated hits → no match", m.best === null);
}

// Searches: name+flavor, name, brand+name; deduped
{
  const q = photoSearchQueries({ brand: "Kirkland Signature", product_name: "Organic Greek Yogurt", variant: "Plain" });
  check("queries cover flavor, name, brand", q.length === 3 && q.includes("Organic Greek Yogurt"), q);
  const q2 = photoSearchQueries({ brand: "Oreo", product_name: "Oreo" });
  check("brand already in name → one query", q2.length === 1, q2);
}

console.log(failures ? `\n${failures} failed` : "\nAll passed");
process.exitCode = failures ? 1 : 0;
