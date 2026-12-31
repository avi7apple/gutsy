/**
 * What a product is packed in, from Open Food Facts' packaging tags ("en:glass-jar",
 * "en:pet-1-polyethylene-terephthalate"). Never guessed from the name or category: most
 * records don't say, and then we don't either.
 */
const NOT_LISTED = "Not listed";

const PLASTIC =
  /plasti[ck]|plastique|kunststoff|polyethylene|polypropylene|polystyrene|polyvinyl|(?:^|-)(?:pet|pete|rpet|hdpe|ldpe|lldpe|pvc|pp|ps)(?:-|$)/;
const NOT_PLASTIC = /plastic-free|no-plastic|without-plastic|non-plastic|sans-plastique/;
const GLASS = /glass|verre|\bglas\b|(?:^|-)gl-7\d/;
const METAL = /metal|steel|alumini?um|(?:^|-)(?:tin|can|canned)(?:-|$)/;
const PAPER = /paper|card|carton|(?:^|-)box(?:-|$)/;

const withoutLanguage = (tag: string) => tag.toLowerCase().replace(/^[a-z]{2}:/, "");

/** The tags of a raw Open Food Facts product, or undefined when it lists none. */
export function offPackagingTags(product: Record<string, unknown>): string[] | undefined {
  const tags = [product.packaging_tags, product.packaging_materials_tags]
    .flatMap((list) => (Array.isArray(list) ? list : []))
    .filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0);
  return tags.length > 0 ? [...new Set(tags)] : undefined;
}

const MATERIALS = ["Glass", "Metal", "Plastic", "Paper or cardboard"] as const;

/** One material per tag, so a "plastic-box" isn't also cardboard. */
function materialOf(tag: string): (typeof MATERIALS)[number] | null {
  if (NOT_PLASTIC.test(tag)) return null;
  if (PLASTIC.test(tag)) return "Plastic";
  if (GLASS.test(tag)) return "Glass";
  if (METAL.test(tag)) return "Metal";
  return PAPER.test(tag) ? "Paper or cardboard" : null;
}

/** "Glass", "Plastic, Paper or cardboard", or "Not listed". */
export function describePackaging(tags: string[] | undefined): string {
  const found = new Set((tags ?? []).map((tag) => materialOf(withoutLanguage(tag))));
  return MATERIALS.filter((material) => found.has(material)).join(", ") || NOT_LISTED;
}

/**
 * True when the record says the food is packed in plastic. A glass jar or a can that
 * also lists plastic has a plastic lid or label, so the food isn't sitting in it.
 */
export function isPackedInPlastic(packaging: string): boolean {
  return /plastic/i.test(packaging) && !/glass|metal/i.test(packaging);
}
