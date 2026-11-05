/**
 * Plain-language health risk copy derived from FDA recall classification
 * and reason_for_recall text. No LLM — pattern-matched, vetted summaries only.
 */

export interface RecallHealthCopy {
  classificationSummary: string;
  healthRiskSummary: string;
}

const CLASSIFICATION_SUMMARIES: Record<string, string> = {
  "class i":
    "Class I is the FDA's highest risk level. Use of or exposure to this product may cause serious adverse health consequences or death.",
  "class ii":
    "Class II means use of or exposure to this product may cause temporary or medically reversible adverse health consequences, or the probability of serious harm is remote.",
  "class iii":
    "Class III means use of or exposure to this product is not likely to cause adverse health consequences.",
};

const REASON_PATTERNS: { pattern: RegExp; summary: string }[] = [
  // Before the allergen patterns: "undeclared Yellow No. 5" is a dye, not an allergen.
  {
    pattern: /yellow\s*(no\.?)?\s*[56]\b|red\s*(no\.?)?\s*40|blue\s*(no\.?)?\s*[12]\b|\bFD&C\b|\bdye\b/i,
    summary:
      "Some people are sensitive to certain food dyes, such as Yellow No. 5 and No. 6. When a dye isn't listed on the label, they can't avoid it, and it may cause reactions like hives or itching. For most people the risk is low.",
  },
  {
    pattern: /salmonella/i,
    summary:
      "Salmonella can cause fever, diarrhea, nausea, vomiting, and abdominal pain. In young children, elderly people, and those with weakened immune systems, infection can be severe or life-threatening.",
  },
  {
    pattern: /listeria|l\.?\s*monocytogenes/i,
    summary:
      "Listeria can cause serious and sometimes fatal infections in young children, frail or elderly people, and others with weakened immune systems. Pregnant women are at particular risk of miscarriage, stillbirth, or newborn infection.",
  },
  {
    pattern: /e\.?\s*coli|escherichia/i,
    summary:
      "E. coli infection can cause severe stomach cramps, diarrhea (often bloody), and vomiting. Some strains can lead to kidney failure, especially in young children and older adults.",
  },
  {
    pattern: /undeclared|allergen|allergy|allergic/i,
    summary:
      "Undeclared allergens can cause serious or life-threatening allergic reactions in people with food allergies, including hives, swelling, difficulty breathing, and anaphylaxis.",
  },
  {
    pattern: /peanut/i,
    summary:
      "Peanuts are a major food allergen. People with peanut allergies can experience severe allergic reactions, including anaphylaxis, if they consume this product.",
  },
  {
    pattern: /milk|dairy|lactose/i,
    summary:
      "Undeclared milk can cause serious allergic reactions in people with milk allergies, and may cause illness in people with lactose intolerance.",
  },
  {
    pattern: /wheat|gluten/i,
    summary:
      "Undeclared wheat or gluten can cause serious reactions in people with celiac disease or wheat allergies.",
  },
  {
    pattern: /soy|soya/i,
    summary:
      "Undeclared soy can cause allergic reactions ranging from mild symptoms to severe anaphylaxis in soy-allergic individuals.",
  },
  {
    pattern: /tree nut|almond|cashew|walnut|pecan|hazelnut/i,
    summary:
      "Tree nuts are major food allergens. Exposure can cause severe allergic reactions, including anaphylaxis, in allergic individuals.",
  },
  {
    pattern: /egg/i,
    summary:
      "Undeclared egg can cause allergic reactions in egg-allergic individuals, ranging from skin reactions to severe anaphylaxis.",
  },
  {
    pattern: /shellfish|shrimp|crab|lobster/i,
    summary:
      "Shellfish is a major food allergen. Exposure can cause severe allergic reactions, including anaphylaxis.",
  },
  {
    pattern: /fish/i,
    summary:
      "Undeclared fish can cause serious allergic reactions in fish-allergic individuals, including anaphylaxis.",
  },
  {
    pattern: /sesame/i,
    summary:
      "Sesame is a recognized food allergen. Undeclared sesame can cause serious allergic reactions in sesame-allergic individuals.",
  },
  {
    pattern: /foreign object|metal|plastic|glass|bone/i,
    summary:
      "Foreign material in food can cause choking, cuts to the mouth or digestive tract, or other physical injury if consumed.",
  },
  {
    pattern: /mold|spoilage|spoil/i,
    summary:
      "Spoiled or moldy food can cause foodborne illness, including nausea, vomiting, and diarrhea.",
  },
  {
    pattern: /lead|heavy metal|arsenic|cadmium/i,
    summary:
      "Heavy metal contamination can cause serious health effects with prolonged exposure, particularly harmful to children and pregnant women.",
  },
  {
    pattern: /botul/i,
    summary:
      "Botulism is a potentially fatal form of food poisoning that can cause difficulty breathing, muscle paralysis, and death if untreated.",
  },
];

function getClassificationSummary(classification: string): string {
  const key = classification.trim().toLowerCase();
  return (
    CLASSIFICATION_SUMMARIES[key] ??
    (classification
      ? `${classification} — see FDA classification for health risk level.`
      : "The FDA has assigned a risk classification to this recall.")
  );
}

function getReasonSummary(reason: string): string | null {
  for (const { pattern, summary } of REASON_PATTERNS) {
    if (pattern.test(reason)) return summary;
  }
  return null;
}

export function buildRecallHealthCopy(
  reason: string,
  classification: string,
): RecallHealthCopy {
  const classificationSummary = getClassificationSummary(classification);
  const reasonMatch = getReasonSummary(reason);

  const healthRiskSummary = reasonMatch
    ? reasonMatch
    : reason.trim()
      ? `FDA reason: ${reason.trim()}. Refer to the classification above for the severity of potential health effects.`
      : classificationSummary;

  return { classificationSummary, healthRiskSummary };
}
