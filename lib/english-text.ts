/**
 * Lightweight "is this English?" check for product names and ingredient lists.
 *
 * Open Food Facts stores text per language, and even its `_en` fields are not
 * always English (an Italian list filed under `ingredients_text_en`, French
 * decimal commas left in a machine translation). So we verify the text itself.
 *
 * No dependencies and no network: a vocabulary vote. Words that mean the same
 * thing in English and another language (water, butter, natural, chocolate…)
 * are left out of both lists on purpose.
 */

export type TextLanguage = "en" | "other" | "unknown";

/** Words that are English and not another language's (food names, label boilerplate). */
const ENGLISH_WORDS = new Set(
  (
    "and with the of contains contain may added from less than free low reduced whole dried sweet dark " +
    "flour wheat sugar salt water oil palm canola soybean soy sunflower corn vegetable milk skim whey cocoa " +
    "flavor flavors flavour flavours artificial natural preservative preservatives color colors colour colours " +
    "enriched unbleached bleached iron niacin thiamin riboflavin folic acid mononitrate baking soda yeast starch " +
    "syrup peanut peanuts almond almonds hazelnut hazelnuts walnut walnuts pecan pecans egg eggs barley oats " +
    "rice potato potatoes tomato tomatoes onion garlic pepper spice spices extract powder juice concentrate " +
    "vinegar cheese cream yogurt cultures enzymes emulsifier emulsifiers stabilizer thickener sweetener " +
    "sweeteners antioxidant citric ascorbic lactic vitamin vitamins organic grain grains fat sodium ingredients " +
    "chips cookies crackers classic original crispy crunchy snack bar bars dressing ketchup mustard jelly jam " +
    "honey lemon strawberry blueberry cinnamon ginger sesame seeds nuts nut beans bean cereal granola bread " +
    "sparkling lemonade cola soda beverage drink frozen dessert gluten dairy protein flakes " +
    "salted unsalted roasted baked fried toasted creamy chunky smooth cheddar mozzarella parmesan pizza burger " +
    "sandwich chicken beef pork turkey ham bacon sausage tuna salmon shrimp"
  ).split(" "),
);

/** Words from French, Spanish, Italian, German, Dutch, Portuguese and Scandinavian labels. */
const FOREIGN_WORDS = new Set(
  (
    // French
    "de du des la le les et au aux avec sans dans pour tout tous toute toutes ou par sur nos son ses farine blé ble sucre sel eau lait huile beurre oeuf oeufs œuf œufs " +
    "levure amidon arôme arômes arome aromes naturel naturels naturelle conservateur colorant colorants graisse graisses " +
    "végétale vegetale végétales noisette noisettes pâte pate tartiner peut contenir traces coque chocolat noir pain mie " +
    "glacé poudre écrémé ecreme sirop épices epices miel citron fraise pomme poulet jambon fromage crème ail oignon " +
    "jus vinaigre riz avoine orge seigle maïs colza tournesol palmiste lécithine émulsifiant acidifiant sésame " +
    // Spanish
    "harina azúcar azucar sal agua leche aceite mantequilla huevo huevos trigo levadura almidón almidon aromas " +
    "conservante colorante grasa vegetal avena arroz maíz maiz girasol contiene puede trazas con los las del sin para " +
    "por jugo vinagre queso pollo jamón cebolla ajo tomate fresa limón miel " +
    // Italian
    "farina zucchero acqua latte olio burro uova uovo frumento lievito amido coloranti grassi vegetali nocciole " +
    "crema alle della delle dei degli nel può contenere tracce cacao cioccolato palma girasole soia riso mais " +
    "limone fragola formaggio prosciutto pomodoro aglio cipolla succo aceto " +
    // German
    "zucker salz wasser mehl weizenmehl weizen milch öl oel eier hefe stärke staerke aromen konservierungsstoff " +
    "farbstoff fett pflanzliches pflanzenfett haselnüsse haselnuss kakao kakaobutter magermilchpulver emulgator " +
    "enthält kann spuren und mit von ohne für der die das dem den ein eine schokolade palmöl sonnenblumenöl rapsöl " +
    "honig zitrone erdbeere käse huhn schinken " +
    // Dutch
    "suiker zout tarwe tarwebloem meel melk olie boter eieren gist zetmeel kleurstof conserveermiddel vet " +
    "plantaardig bevat sporen met van zonder voor het een cacaoboter magere poeder palmvet honing citroen aardbei kaas kip " +
    // Portuguese
    "farinha água leite óleo manteiga ovos fermento corante gordura contém pode conter traços do da dos das sem " +
    "cacau aveia milho girassol mel limão morango queijo frango " +
    // Scandinavian
    "hvetemel palmeolje sukker vann melk olje smør hvete gjær stivelse fargestoff konserveringsmiddel fett " +
    "vegetabilsk inneholder spor og uten"
  ).split(" "),
);

/** Arabic, Hebrew, Cyrillic, CJK, Thai, Devanagari… */
const NON_LATIN_SCRIPT =
  /[؀-ۿݐ-ݿࢠ-ࣿ֐-׿Ѐ-ӿ一-鿿぀-ヿऀ-ॿ฀-๿]/;

/** Letters that are rare in English food text but everywhere in other European languages. */
const FOREIGN_ACCENTS = /[àâäãåçèéêëìîïñòôöõùûüÿœßáíóúøæ]/gi;

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[_*]/g, " ")
    .split(/[^a-zà-ÿœ']+/i)
    .map((w) => w.replace(/^'+|'+$/g, "").replace(/'s$/, ""))
    .filter((w) => w.length >= 2);
}

/**
 * Which language this text is written in, as far as we can tell.
 *   "en"      — clearly English
 *   "other"   — clearly not English (French, Italian, German…)
 *   "unknown" — too short or too brand-like to say ("Nutella", "Oreo")
 */
export function languageOf(text: string | undefined | null): TextLanguage {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return "unknown";
  if (NON_LATIN_SCRIPT.test(trimmed)) return "other";

  let en = 0;
  let foreign = 0;
  for (const word of wordsOf(trimmed)) {
    if (ENGLISH_WORDS.has(word)) en += 1;
    else if (FOREIGN_WORDS.has(word)) foreign += 1;
  }
  const accents = Math.min((trimmed.match(FOREIGN_ACCENTS) ?? []).length, 4);

  const net = en - 1.5 * foreign - 0.6 * accents;
  if (net >= 1) return "en";
  if (net <= -1) return "other";
  return "unknown";
}

/** Ranking helper: higher is better for an English-speaking user. */
export function englishRank(language: TextLanguage): number {
  return language === "en" ? 2 : language === "unknown" ? 1 : 0;
}
