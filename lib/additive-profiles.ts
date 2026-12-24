/**
 * Plain-language additive profiles for the additive detail screen.
 * Health-first summaries with optional gut-health notes — no LLM.
 */

export type AdditiveRiskLevel = "high" | "moderate" | "low";

export interface AdditiveProfile {
  name: string;
  aliases?: string[];
  whatItIs: string;
  /** Primary health risks: cancer, metabolic, cardiovascular, endocrine, allergic, etc. */
  healthEffects: string;
  /** Brief digestion/microbiome note — secondary to overall health framing. */
  gutHealthNote?: string;
  safetyStatus: string;
  riskLevel: AdditiveRiskLevel;
  commonIn: string;
  sensitiveTip?: string;
  sources: { label: string; url: string }[];
}

const FDA_ADDITIVES =
  "https://www.fda.gov/food/food-additives-petitions/food-additive-status-list";
const EFSA_ADDITIVES = "https://www.efsa.europa.eu/en/topics/topic/food-additives";

function profile(
  p: Omit<AdditiveProfile, "sources"> & { sources?: AdditiveProfile["sources"] },
): AdditiveProfile {
  return {
    sources: p.sources ?? [
      { label: "FDA Food Additive Status", url: FDA_ADDITIVES },
      { label: "EFSA Food Additives", url: EFSA_ADDITIVES },
    ],
    ...p,
  };
}

const PROFILES: AdditiveProfile[] = [
  profile({
    name: "Potassium Bromate",
    aliases: ["bromated flour", "e924", "e924a"],
    whatItIs:
      "Potassium bromate is a white powder that mills and bakeries add to flour. It strengthens dough so bread, rolls, bagels and pizza crust rise higher and bake more evenly.\n\nOn labels it appears as \"potassium bromate\", usually inside the flour's brackets, or as \"bromated flour\".",
    healthEffects:
      "The World Health Organization's cancer agency (IARC) lists potassium bromate as Group 2B, possibly cancer-causing to humans. In rats it caused kidney and thyroid tumors. There are no studies of cancer in people, and the animals were given far more than people eat.\n\nMost of it turns into harmless bromide in the oven. Some can stay in the bread when too much is used or the bread is underbaked.",
    safetyStatus:
      "The FDA still allows it in flour and bread, within limits, and has it on the list of food chemicals it is reviewing. It is banned in the European Union, the United Kingdom and Canada. California bans it in food from January 1, 2027.",
    riskLevel: "high",
    commonIn: "Some sliced bread, rolls, buns, bagels, pita, pizza crust, pastries and bread crumbs.",
    sensitiveTip: "Choose flour or bread marked \"unbromated\" or \"never bromated\".",
    sources: [
      { label: "IARC Monographs, Volume 73", url: "https://inchem.org/documents/iarc/vol73/73-17.html" },
      { label: "California Food Safety Act (AB 418)", url: "https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202320240AB418" },
      { label: "FDA: chemicals under review", url: "https://www.fda.gov/food/food-chemical-safety/list-select-chemicals-food-supply-under-fda-review" },
    ],
  }),
  profile({
    name: "BHA",
    whatItIs:
      "Butylated hydroxyanisole (BHA) is a synthetic antioxidant preservative added to fats and oils to slow oxidation and rancidity. It is chemically related to other petroleum-derived preservatives like BHT and is used because it extends shelf life in packaged foods without changing flavor noticeably.\n\nBHA appears on ingredient labels in cereals, snack foods, chewing gum, and products containing animal fats or vegetable oils. It offers no nutritional benefit — its sole purpose is to keep products stable on store shelves for months or years.",
    healthEffects:
      "The International Agency for Research on Cancer (IARC) classifies BHA as Group 2B — possibly carcinogenic to humans — based on animal studies showing tumor development at high doses. While typical dietary exposure from food is far lower than doses used in those studies, regular consumption of BHA-containing ultra-processed foods adds cumulative synthetic chemical exposure with no offsetting health benefit.\n\nAnimal research has also raised concerns about endocrine disruption and immune-system changes. People who eat many shelf-stable packaged snacks, cereals, and processed fats may have higher total BHA intake than those eating primarily fresh or minimally processed foods.",
    gutHealthNote: "Adds to the ultra-processed additive load your digestive system handles.",
    safetyStatus:
      "The FDA permits BHA in food at levels up to 0.02% of fat content. It has been on the U.S. food additive market since the 1940s, though its safety has been periodically revisited. The National Toxicology Program has reported evidence of carcinogenicity in laboratory animals.\n\nDespite IARC's classification, regulatory agencies in the U.S. and EU still allow BHA at regulated levels, citing acceptable daily intake thresholds. Consumer advocacy groups continue to push for removal or stricter limits. Checking labels and reducing ultra-processed snack intake is the most practical way to lower exposure.",
    riskLevel: "high",
    commonIn: "Cereals, chewing gum, potato chips, snack mixes, and processed fats.",
    sensitiveTip: "If you limit ultra-processed foods, BHA is one additive worth avoiding when possible.",
  }),
  profile({
    name: "BHT",
    aliases: ["bha / bht"],
    whatItIs:
      "Butylated hydroxytoluene (BHT) is a synthetic antioxidant chemically similar to BHA, used to prevent fats and oils from oxidizing and turning rancid. Manufacturers add it to extend the shelf life of crackers, cereals, dehydrated potatoes, snack mixes, and processed oils.\n\nLike BHA, BHT is a petroleum-derived compound with no nutritional role. Its presence on a label is a reliable indicator that a product is designed for long storage rather than fresh consumption.",
    healthEffects:
      "Long-term human safety data for BHT is limited, but animal studies have raised flags around endocrine disruption, altered metabolic signaling, and immune-system effects at higher exposures. Some research suggests BHT may accumulate in fatty tissue over time with regular dietary intake.\n\nBHT is best understood as a marker of heavily processed food patterns. Diets high in BHT-containing products tend to be low in whole foods and high in refined fats, added sugars, and other synthetic additives — a combination independently linked to obesity, cardiovascular disease, and chronic inflammation.",
    gutHealthNote: "Part of the synthetic preservative burden in ultra-processed diets.",
    safetyStatus:
      "The FDA classifies BHT as Generally Recognized As Safe (GRAS) at regulated levels in food. It is approved for use in many countries, though acceptable daily intake limits vary. The European Food Safety Authority has set an ADI of 0.25 mg per kg of body weight per day.\n\nSome researchers argue that GRAS status was granted decades ago with less rigorous long-term human data than would be required today. Ongoing studies continue to evaluate hormonal and metabolic effects. Reducing packaged snack and cereal consumption is the most direct way to limit BHT intake.",
    riskLevel: "high",
    commonIn: "Packaged snacks, cereals, dehydrated potatoes, and processed oils.",
    sensitiveTip: "Choosing whole-food snacks over shelf-stable packaged goods reduces BHT exposure.",
  }),
  profile({
    name: "TBHQ",
    whatItIs:
      "Tert-butylhydroquinone (TBHQ) is a petroleum-derived synthetic antioxidant used to stabilize fats and oils in processed foods. It is commonly found in frozen meals, crackers, fast-food frying oils, and shelf-stable snacks where preventing fat oxidation is critical for product quality.\n\nTBHQ is valued by food manufacturers because it is effective in very small quantities and inexpensive. It has no nutritional purpose and is not found in whole, unprocessed foods.",
    healthEffects:
      "Animal studies at doses higher than typical human food intake have linked TBHQ to immune-system changes, cellular stress, and signs of toxicity in the stomach lining. Regulators limit how much can be added to food precisely because of these findings at elevated doses.\n\nPeople who frequently eat fast food, frozen prepared meals, and packaged fried snacks may accumulate more TBHQ exposure over time than those cooking with fresh ingredients. The compound adds to the overall load of synthetic petroleum-derived chemicals in ultra-processed diets.",
    gutHealthNote: "High-dose animal studies have also noted digestive and immune-system changes.",
    safetyStatus:
      "The FDA caps TBHQ at 0.02% of the fat or oil content in a food product. It is also approved in the EU and many other countries with similar concentration limits. The Joint FAO/WHO Expert Committee on Food Additives has established an acceptable daily intake.\n\nDespite regulatory approval at low levels, some toxicologists note that TBHQ sits at the upper edge of what regulators consider safe, and that cumulative exposure from multiple processed foods in one day is rarely studied. Home cooking with whole ingredients avoids TBHQ entirely.",
    riskLevel: "high",
    commonIn: "Frozen foods, crackers, fast-food frying oils, and packaged snacks.",
    sensitiveTip: "Frequent fast-food and deep-fried snack intake can add up TBHQ exposure over time.",
  }),
  profile({
    name: "Nitrites / Nitrates",
    aliases: ["nitrites / nitrates"],
    whatItIs:
      "Sodium nitrite, sodium nitrate, and their potassium counterparts are curing agents used in bacon, hot dogs, deli meats, sausages, and cured fish. They preserve the pink color consumers expect in processed meat and inhibit growth of bacteria like Clostridium botulinum, which causes botulism.\n\nNitrites and nitrates occur naturally in some vegetables, but the concentrations and context in cured meats are different. In processed meat products, they are added deliberately at functional levels to achieve preservation and color — not as incidental components of whole food.",
    healthEffects:
      "When nitrites interact with amines during cooking or digestion, they can form nitrosamines — a class of compounds strongly linked to cancer in epidemiological and animal studies. The World Health Organization classifies processed meat as a Group 1 carcinogen (carcinogenic to humans), and nitrite/nitrate chemistry is a key reason why.\n\nRegular consumption of cured and processed meats has been associated with increased risk of colorectal cancer, stomach cancer, and cardiovascular disease in large population studies. The risk appears dose-dependent: more frequent intake correlates with higher risk. This is one of the most evidence-backed additive-related health concerns in the food supply.",
    gutHealthNote: "Nitrosamine formation occurs during digestion of cured meats.",
    safetyStatus:
      "The FDA permits nitrite and nitrate use in cured meats with strict concentration limits and requires that vitamin C or erythorbate be added to many products to inhibit nitrosamine formation. Despite these safeguards, the WHO, IARC, and many national health agencies recommend limiting processed meat intake.\n\nSome countries have explored reducing nitrite levels further or requiring clearer labeling. In the U.S., cured meats remain widely available. Nutrition guidelines from the American Cancer Society and World Cancer Research Fund recommend eating little, if any, processed meat.",
    riskLevel: "high",
    commonIn: "Bacon, hot dogs, deli meats, sausages, and cured fish.",
    sensitiveTip: "Limiting processed meat is one of the clearest ways to reduce nitrite exposure.",
  }),
  profile({
    name: "Benzoate preservatives",
    aliases: ["benzoate preservatives"],
    whatItIs:
      "Sodium benzoate and potassium benzoate are antimicrobial preservatives that inhibit mold, yeast, and some bacteria in acidic foods and beverages. They are most effective at pH below 4.5, which is why they appear frequently in sodas, fruit juices, pickles, salad dressings, and sauces.\n\nBenzoates have been used in food preservation for over a century. They work by disrupting microbial cell metabolism, extending shelf life in products that would otherwise spoil quickly once opened or stored at room temperature.",
    healthEffects:
      "Some individuals report headaches, hives, and allergic-type reactions after consuming benzoate-containing beverages or condiments. Sensitivity appears idiosyncratic — most people tolerate typical food levels without issue, but susceptible individuals may react to a single soda or juice serving.\n\nA more concerning interaction occurs when benzoates meet ascorbic acid (vitamin C) under heat or light: trace amounts of benzene, a known human carcinogen, can form. This led to reformulation of some beverages in the 2000s, though the issue has not been fully eliminated across all products. Regular high intake of benzoate-preserved acidic drinks is worth minimizing as a precaution.",
    gutHealthNote: "Can cause digestive upset in sensitive individuals.",
    safetyStatus:
      "The FDA classifies sodium benzoate as GRAS, and EFSA has set an acceptable daily intake of 5 mg per kg of body weight. It is approved in the EU, U.S., and most major markets. Regulatory agencies consider typical dietary exposure safe for the general population.\n\nHowever, benzoate sensitivity is recognized in clinical literature, and the benzene-formation issue prompted FDA monitoring of beverage products in the past. People who experience headaches after soda or juice may benefit from checking labels and choosing benzoate-free alternatives.",
    riskLevel: "moderate",
    commonIn: "Sodas, fruit juices, pickles, sauces, and salad dressings.",
    sensitiveTip: "If you notice headaches after acidic drinks, check labels for benzoates.",
  }),
  profile({
    name: "Sorbate preservatives",
    whatItIs:
      "Potassium sorbate and sorbic acid are among the most widely used food preservatives globally. They inhibit mold and yeast growth in baked goods, wine, cheese, dried fruit, yogurt, and many other products without dramatically altering taste when used at approved levels.\n\nSorbates occur naturally in the berries of the rowan tree, though commercial production uses synthetic manufacturing. They are valued for being effective at low concentrations and relatively inexpensive compared to other preservation methods.",
    healthEffects:
      "Among common preservatives, sorbates have one of the stronger long-term safety records at typical dietary levels. Large-scale population studies have not identified significant cancer, metabolic, or cardiovascular risks from normal food intake. Allergic reactions are rare but documented.\n\nThe main health consideration is contextual: sorbate-containing products are still processed foods. A diet heavy in preserved baked goods, sweetened yogurts, and wine differs nutritionally from one built on fresh whole foods, regardless of the preservative's individual safety profile.",
    safetyStatus:
      "The FDA classifies sorbic acid and potassium sorbate as GRAS. EFSA has established an acceptable daily intake of 11 mg per kg of body weight for sorbic acid and its salts. They are approved across the EU, U.S., and most international markets with minimal controversy.\n\nSorbates have been in commercial use since the 1930s with extensive toxicology data. They remain one of the more accepted preservatives among consumer health advocates, though 'no preservative' whole-food alternatives are always the lowest-risk option.",
    riskLevel: "low",
    commonIn: "Baked goods, wine, cheese, dried fruit, and yogurt.",
  }),
  profile({
    name: "Propyl gallate",
    whatItIs:
      "Propyl gallate is a synthetic antioxidant preservative used alongside BHA and BHT to protect fats and oils from going rancid. It is esterified from gallic acid and propanol, and appears in processed meats, snack foods, and products containing vegetable oils that need extended shelf stability.\n\nManufacturers often combine propyl gallate with other synthetic antioxidants because the mixture is more effective than any single agent alone. Its presence typically signals a product designed for months of shelf life.",
    healthEffects:
      "Human health data on propyl gallate is limited compared to more common preservatives. Animal studies at high doses have reported possible adverse effects on the liver and blood chemistry, though these doses exceed typical food exposure by a wide margin.\n\nThe more practical concern is cumulative exposure: propyl gallate rarely appears alone. It is usually bundled with BHA, BHT, or other synthetic antioxidants in the same product, meaning consumers ingest multiple petroleum-derived preservatives in a single serving of snack food or processed meat.",
    gutHealthNote: "Part of the combined synthetic antioxidant load in processed foods.",
    safetyStatus:
      "The FDA permits propyl gallate in food with concentration limits. It is also approved in the EU with an established acceptable daily intake. Regulatory reviews have generally found it safe at typical exposure levels, though toxicology data is thinner than for preservatives like sorbates.\n\nSome consumer health organizations recommend avoiding it as a precaution given its frequent pairing with BHA/BHT and the limited long-term human studies. Choosing products without synthetic antioxidant preservatives eliminates propyl gallate exposure entirely.",
    riskLevel: "moderate",
    commonIn: "Processed meats, snack foods, and products containing vegetable oils.",
  }),
  profile({
    name: "Propionate preservatives",
    whatItIs:
      "Calcium propionate and sodium propionate are mold inhibitors used primarily in commercial bread, tortillas, and baked goods to prevent rope spoilage — a bacterial contamination that makes bread inedible. Without propionates, many packaged breads would mold within days rather than lasting weeks on store shelves.\n\nPropionates occur naturally in some cheeses as a fermentation byproduct, but the concentrations in commercial bread are added deliberately. They are odorless and tasteless at typical use levels, making them invisible to consumers except on the ingredient label.",
    healthEffects:
      "Animal research has linked propionate to altered insulin signaling, increased glucagon production, and changes in metabolic hormone pathways — raising questions about whether regular bread consumption contributes to blood sugar dysregulation. Human evidence at typical food levels remains mixed and debated.\n\nSome studies suggest propionate may act as a metabolic signal that promotes fat storage and appetite regulation changes. While a slice of commercial bread is unlikely to cause harm in isolation, daily reliance on propionate-preserved bread as a dietary staple is a different exposure pattern worth considering.",
    gutHealthNote: "Animal studies suggest possible shifts in gut bacteria composition.",
    safetyStatus:
      "The FDA classifies calcium and sodium propionate as GRAS for use in bread and baked goods. EFSA has set an acceptable daily intake of 40 mg per kg of body weight (expressed as propionic acid). Both agencies consider typical bread consumption within safe limits.\n\nArtisan, fresh-baked, or frozen breads without propionates are widely available and eliminate this exposure. Checking bread labels is worthwhile for people managing blood sugar, metabolic health, or wanting fewer synthetic additives.",
    riskLevel: "moderate",
    commonIn: "Commercial bread, tortillas, and baked goods.",
    sensitiveTip: "Artisan or freshly baked bread without preservatives avoids propionates.",
  }),
  profile({
    name: "Sulfites",
    whatItIs:
      "Sulfiting agents — including sulfur dioxide, sodium sulfite, sodium bisulfite, and potassium metabisulfite — are preservatives used to maintain color, prevent browning, and inhibit microbial growth. They appear in wine, dried fruits, shrimp, pickled vegetables, bottled lemon juice, and some condiments.\n\nSulfites have been used in food preservation for centuries (wine has historically been sulfured), but modern commercial use involves precise concentrations regulated by food authorities. They are particularly important in the wine industry for preventing oxidation and bacterial spoilage.",
    healthEffects:
      "Sulfites are among the few food additives with well-documented acute health effects in sensitive individuals. They can trigger asthma attacks, wheezing, chest tightness, and anaphylaxis-like reactions — especially in people with asthma, where prevalence of sulfite sensitivity may reach 5–10% of asthmatics. Headaches, hives, and flushing are also commonly reported.\n\nUnlike many additives where risk is theoretical or long-term, sulfite reactions can occur within minutes of consumption. The FDA estimates that sulfite-sensitive individuals exist in roughly 1% of the general population, with higher rates among people with asthma.",
    gutHealthNote: "May cause bloating and digestive upset in sensitive individuals.",
    safetyStatus:
      "The FDA requires clear labeling ('contains sulfites') when concentrations exceed 10 parts per million. Sulfites are banned on fresh produce sold in the U.S. but permitted in processed foods, wine, and dried fruits. EFSA has established group acceptable daily intakes for sulfur dioxide and sulfites.\n\nWine, dried apricots, and restaurant prepared foods are common exposure sources. People with asthma should be especially cautious. Organic wines and sulfite-free dried fruit alternatives are available for those who react.",
    riskLevel: "moderate",
    commonIn: "Dried apricots, wine, shrimp, pickled foods, and some condiments.",
    sensitiveTip: "If you get headaches or breathing issues after wine or dried fruit, sulfites may be a trigger.",
  }),
  profile({
    name: "EDTA",
    whatItIs:
      "Calcium disodium EDTA (ethylenediaminetetraacetic acid) is a chelating agent that binds metal ions like iron, copper, and zinc to prevent them from catalyzing oxidation and color changes in food. It appears in canned foods, mayonnaise, salad dressings, soft drinks, and some sauces where metal-catalyzed spoilage would otherwise degrade quality.\n\nEDTA is also used medically as a chelation therapy for heavy metal poisoning, which underscores how powerfully it binds minerals. In food, it is used at much lower concentrations, but the chemistry is the same: it sequesters metal ions that would otherwise drive rancidity or discoloration.",
    healthEffects:
      "Because EDTA binds minerals, high dietary intake could theoretically interfere with absorption of essential trace minerals like zinc, iron, and calcium — nutrients critical for immune function, oxygen transport, and bone health. Typical food levels are regulated to stay well below doses associated with mineral depletion.\n\nThe concern is primarily cumulative: EDTA appears in multiple product categories (dressings, canned goods, beverages), so people eating many processed foods may have higher total exposure than those eating primarily whole foods. No major epidemiological studies link normal food-level EDTA to disease, but the chelation mechanism is worth understanding.",
    gutHealthNote: "Chelating action can affect mineral uptake in the digestive tract at elevated doses.",
    safetyStatus:
      "The FDA permits calcium disodium EDTA in specific food categories at regulated maximum levels. EFSA has set an acceptable daily intake of 1.9 mg per kg of body weight. It is approved in the EU, U.S., and most major markets.\n\nToxicology reviews generally support safety at food-use levels, though the additive is not permitted in baby food in some jurisdictions. Home-prepared dressings, fresh produce, and minimally processed meals avoid EDTA entirely.",
    riskLevel: "moderate",
    commonIn: "Canned foods, salad dressings, mayonnaise, and soft drinks.",
  }),
  profile({
    name: "Red 40",
    aliases: ["artificial colors", "artificial color (e100–133)"],
    whatItIs:
      "Allura Red AC (Red 40) is the most widely used red synthetic food dye in the United States, appearing in candy, cereals, sports drinks, baked goods, and children's snacks. It is derived from petroleum and produced through chemical synthesis — it does not come from strawberries, beets, or any natural food source.\n\nRed 40 is valued by manufacturers because it is stable across a wide pH range, inexpensive, and produces a vivid, consistent color that does not fade on store shelves. It serves purely cosmetic purposes and contributes nothing to nutrition, flavor, or food safety.",
    healthEffects:
      "Multiple studies, including a landmark Southampton University trial, have linked artificial food dyes including Red 40 to increased hyperactivity and attention problems in children — particularly those already prone to ADHD symptoms. The effect appears dose-related and may be more pronounced in sensitive children.\n\nRed 40 offers zero nutritional value while adding synthetic chemical exposure to the diet. Some individuals report hives, itching, and allergic-type reactions. Animal studies at very high doses have raised questions about immune function and tumor promotion, though human relevance at food levels remains debated.",
    gutHealthNote: "Some research suggests possible low-grade inflammatory responses.",
    safetyStatus:
      "The FDA certifies Red 40 as safe for food use and has not mandated warning labels, unlike the European Union. In the EU, Allura Red (E129) requires a warning label stating it 'may have an adverse effect on activity and attention in children.' Several countries have banned or restricted various artificial dyes.\n\nConsumer pressure has led some U.S. manufacturers to reformulate children's products with natural color alternatives. Choosing dye-free cereals, snacks, and beverages is a straightforward way to avoid Red 40.",
    riskLevel: "high",
    commonIn: "Candy, cereals, sports drinks, baked goods, and children's snacks.",
    sensitiveTip: "Choosing dye-free versions of snacks and cereals is an easy swap.",
  }),
  profile({
    name: "Yellow 5/6",
    aliases: ["artificial colors", "artificial color (e100–133)"],
    whatItIs:
      "Tartrazine (Yellow 5 / FD&C Yellow No. 5) and Sunset Yellow (Yellow 6 / FD&C Yellow No. 6) are synthetic azo dyes derived from petroleum, used to color mac and cheese, candy, sodas, baked goods, and processed snacks in vivid yellow and orange shades.\n\nAzo dyes are the largest class of synthetic food colors. They are inexpensive, stable, and intensely pigmented — but they are entirely artificial chemicals with no nutritional role. Yellow 5 is one of the most controversial food dyes globally due to allergy and behavioral concerns.",
    healthEffects:
      "Yellow 5 and Yellow 6 have been associated with hyperactivity and attention deficits in children in multiple clinical studies. Tartrazine (Yellow 5) is a well-documented trigger for hives, asthma exacerbation, and allergic reactions — particularly in people who are sensitive to aspirin or who have salicylate intolerance.\n\nBeyond behavioral effects, some population studies have explored associations between azo dye intake and cancer risk, though results are not conclusive at typical food exposure levels. The dyes add cumulative synthetic chemical load to diets already high in ultra-processed foods.",
    safetyStatus:
      "Both dyes are FDA-approved in the U.S. The EU requires warning labels on products containing tartrazine (E102) and sunset yellow (E110), noting potential effects on children's activity and attention. Norway and Austria previously banned tartrazine; it remains permitted in most countries with labeling requirements.\n\nPeople with aspirin sensitivity or known dye allergies should avoid tartrazine specifically. Many brands now offer dye-free versions of traditionally colored products like mac and cheese and fruit snacks.",
    riskLevel: "high",
    commonIn: "Candy, mac and cheese, sodas, and processed snacks.",
  }),
  profile({
    name: "Blue 1/2",
    aliases: ["artificial colors", "artificial color (e100–133)"],
    whatItIs:
      "Brilliant Blue FCF (Blue 1) and Indigo Carmine (Blue 2) are synthetic petroleum-derived dyes used to create blue and purple colors in candy, frostings, sports drinks, ice cream, and novelty foods. Blue 1 is one of the few blue dyes approved for food use, making it especially common in products targeting children.\n\nLike all FD&C synthetic dyes, these compounds are manufactured in chemical plants, not extracted from food. They are chosen for color stability and intensity, not for any nutritional or functional food purpose.",
    healthEffects:
      "Blue 1 and Blue 2 provide no nutritional benefit and add to the cumulative synthetic dye load in processed diets. Case reports document allergic reactions including skin rashes and hypersensitivity responses in rare individuals.\n\nAnimal studies on Brilliant Blue at very high doses have raised questions about absorption into the bloodstream and potential effects on organ tissues, though food-level human exposure is far lower. The primary evidence-based concern remains the broader artificial dye category's association with behavioral effects in children and unnecessary chemical exposure in ultra-processed foods.",
    safetyStatus:
      "The FDA certifies both Blue 1 and Blue 2 for food use. The EU permits Brilliant Blue (E133) and Indigotine (E132) with established acceptable daily intakes. Long-term human safety studies specific to these dyes are limited compared to the volume consumed across the food supply.\n\nAs with other artificial colors, the EU applies stricter labeling requirements than the U.S. Opting for products colored with spirulina, blueberry, or other natural blue-purple sources avoids synthetic blue dyes.",
    riskLevel: "high",
    commonIn: "Candy, frostings, sports drinks, and novelty foods.",
  }),
  profile({
    name: "Artificial colors",
    aliases: ["artificial color (e100–133)"],
    whatItIs:
      "FD&C synthetic dyes are petroleum-derived chemical colorants certified by the FDA for use in food, drugs, and cosmetics. Common examples include Red 40, Yellow 5, Yellow 6, and Blue 1 — often used in combination to create the rainbow of colors in candy, cereal, beverages, and children's snacks.\n\nThese dyes exist solely to make processed food look more appealing. They are not preservatives, nutrients, or flavor agents. A product's bright color often signals heavy processing and a formulation designed for shelf appeal rather than nutritional quality.",
    healthEffects:
      "The Southampton University study (2007) and subsequent research linked mixtures of artificial food dyes to increased hyperactivity in children, prompting the EU to require warning labels on products containing certain dyes. Allergic reactions including hives, itching, and respiratory symptoms are documented for several dyes, particularly tartrazine (Yellow 5).\n\nArtificial colors provide zero nutritional value. Diets high in dye-containing foods tend to be high in sugar, refined grains, and other ultra-processed ingredients — a pattern independently associated with obesity, type 2 diabetes, and poor health outcomes. Eliminating artificial colors often means eliminating the least nutritious products in the grocery store.",
    safetyStatus:
      "The FDA maintains a certification program for synthetic food dyes and considers each approved dye safe at current use levels. However, the EU has taken a more precautionary approach, requiring warning labels on six dyes and encouraging industry reformulation with natural alternatives.\n\nSeveral U.S. chains and manufacturers have committed to removing artificial colors from children's products. The regulatory gap between U.S. and EU approaches reflects different philosophies on precaution versus industry evidence standards.",
    riskLevel: "high",
    commonIn: "Candy, cereals, beverages, baked goods, and children's foods.",
    sensitiveTip: "Look for products colored with beet juice, turmeric, or spirulina instead.",
  }),
  profile({
    name: "Caramel color",
    aliases: ["caramel color (e150–160)"],
    whatItIs:
      "Caramel color is one of the most widely consumed food colorings in the world, used to give colas, soy sauce, baked goods, gravies, and dark beers their characteristic brown hue. It is made by heating carbohydrates (usually corn syrup or sugar) with or without ammonium or sulfite compounds, depending on the class (I through IV).\n\nUnlike petroleum-derived dyes, caramel color starts from food-derived sugars — but the industrial heating process creates complex chemical mixtures, not simply 'cooked sugar.' Different manufacturing classes produce different chemical profiles, and not all classes carry the same health concerns.",
    healthEffects:
      "Class III and Class IV caramel colors can contain 4-methylimidazole (4-MEI), a byproduct of the ammonia-based manufacturing process. The National Toxicology Program found that 4-MEI caused cancer in laboratory animals, which led California to add it to the Proposition 65 list of chemicals known to cause cancer, requiring warning labels on products exceeding threshold levels.\n\nClass I (plain caramel) is generally considered the mildest form with the lowest 4-MEI content. The health risk depends heavily on which class is used and how much of the colored product you consume — daily cola drinkers have different exposure than occasional soy sauce users.",
    safetyStatus:
      "The FDA classifies caramel color as GRAS and does not require Prop 65-style warnings nationally. California's Prop 65 requires warnings on products with 4-MEI above 29 micrograms per day. The EU permits caramel colors (E150a–d) with subclass-specific acceptable daily intakes.\n\nMajor soda companies have reformulated to reduce 4-MEI levels in response to Prop 65 pressure. Checking whether a product uses Class I versus Class III/IV caramel color is difficult since labels rarely specify the class.",
    riskLevel: "moderate",
    commonIn: "Colas, soy sauce, baked goods, gravies, and dark beers.",
  }),
  profile({
    name: "Caramel color (E150–160)",
    aliases: ["caramel color"],
    whatItIs:
      "European E-number caramel coloring agents (E150a through E150d) are used to darken colas, sauces, baked goods, and confectionery. Each subclass uses a different manufacturing process — plain heating for E150a, sulfite compounds for E150b, ammonia for E150c, and both for E150d.\n\nThese are the EU regulatory equivalents of the caramel colors used globally. The subclass system exists because different production methods create different chemical byproducts, not all of which carry the same health profile.",
    healthEffects:
      "E150c and E150d (ammonia-processed classes) may contain 4-methylimidazole (4-MEI), a byproduct linked to cancer in National Toxicology Program animal studies. E150a (plain caramel) is generally considered the lowest-risk subclass.\n\nRisk depends on which subclass is used and total consumption of dark-colored products. Daily cola drinkers consuming large volumes of ammonia-processed caramel color have different exposure than occasional users of soy sauce colored with plain caramel.",
    safetyStatus:
      "EFSA has evaluated each E150 subclass individually with specific acceptable daily intakes. E150a has the most favorable toxicology profile. The EU system provides more granular regulation than the U.S., where caramel color is approved as a single category without subclass labeling on consumer packages.\n\nConsumers cannot easily determine which caramel color class is in a product from the label alone. Reducing dark-colored processed beverages and sauces is the most practical exposure reduction strategy.",
    riskLevel: "moderate",
    commonIn: "Colas, sauces, baked goods, and confectionery.",
  }),
  profile({
    name: "Artificial color (E100–133)",
    aliases: ["artificial colors"],
    whatItIs:
      "EU E-number synthetic color additives in the E100–E133 range include curcumin (E100, natural), tartrazine (E102), sunset yellow (E110), allura red (E129), and brilliant blue (E133), among others. Not all E100-series colors are synthetic — E100 is turmeric-derived — but the most commonly used ones in ultra-processed snacks are petroleum-derived azo dyes.\n\nThe E-number system provides specific identification for each color compound, which is more transparent than the U.S. FD&C naming system. However, consumers still need to know which E-numbers raise concerns to make informed choices.",
    healthEffects:
      "The E102 (tartrazine), E110 (sunset yellow), E122 (azorubine), E124 (ponceau 4R), and E129 (allura red) dyes require EU warning labels stating they 'may have an adverse effect on activity and attention in children.' This precautionary labeling follows the Southampton University study linking dye mixtures to hyperactivity.\n\nAzo dyes (the majority of E100–133 synthetics) have also been associated with allergic reactions, hives, and asthma exacerbation in sensitive individuals. They provide no nutritional value and are markers of ultra-processed food categories.",
    safetyStatus:
      "EFSA sets individual acceptable daily intakes for each permitted color additive. The EU permits fewer dyes than the U.S. and requires warning labels on six specific colors. Several E-number dyes permitted in the U.S. are restricted or banned in the EU.\n\nThe regulatory divergence reflects different approaches to children's health protection. Parents seeking to avoid these dyes should look for products sold in EU markets or U.S. brands that have reformulated to natural color alternatives.",
    riskLevel: "high",
    commonIn: "European packaged snacks, candies, and beverages.",
  }),
  profile({
    name: "Sucralose",
    aliases: ["artificial sweeteners"],
    whatItIs:
      "Sucralose is a zero-calorie artificial sweetener sold under the brand name Splenda, made by replacing three hydrogen-oxygen groups on a sucrose molecule with chlorine atoms. The result is a compound roughly 600 times sweeter than sugar that passes through the body mostly unmetabolized.\n\nSucralose appears in diet sodas, protein bars, sugar-free yogurt, tabletop sweeteners, and thousands of 'reduced sugar' products. It was approved by the FDA in 1998 and is now one of the most widely consumed artificial sweeteners globally.",
    healthEffects:
      "Despite having zero calories, sucralose may not deliver the metabolic 'free pass' many consumers expect. Studies have shown it can alter insulin sensitivity and glucose tolerance in some people — potentially because the intense sweetness primes the body for a sugar influx that never arrives, disrupting metabolic signaling.\n\nSucralose may also intensify sweet cravings without providing satiety, leading some people to compensate by eating more calories elsewhere. The sweet taste-calorie dissociation theory suggests artificial sweeteners could undermine the body's ability to regulate energy intake effectively over time.",
    gutHealthNote: "Research shows possible shifts in gut microbiome balance with regular use.",
    safetyStatus:
      "The FDA approved sucralose in 1998 after reviewing over 100 safety studies, and it remains approved with an acceptable daily intake of 5 mg per kg of body weight. EFSA and WHO/JECFA have reached similar conclusions at typical intake levels.\n\nHowever, research published since approval has raised new questions about microbiome effects and glucose metabolism that were not part of the original safety dossier. Regulatory agencies continue to monitor new evidence. People managing blood sugar or wanting to reduce artificial sweetener dependence often transition to unsweetened or lightly naturally sweetened alternatives.",
    riskLevel: "high",
    commonIn: "Diet sodas, protein bars, sugar-free yogurt, and tabletop sweeteners.",
    sensitiveTip: "If diet products cause bloating, try unsweetened versions with whole-food sweetness instead.",
  }),
  profile({
    name: "Aspartame",
    aliases: ["artificial sweeteners"],
    whatItIs:
      "Aspartame is a low-calorie artificial sweetener composed of two amino acids — aspartic acid and phenylalanine — joined together to create a molecule roughly 200 times sweeter than sugar. It is sold as NutraSweet and Equal and appears in diet sodas, sugar-free gum, tabletop sweeteners, and light yogurts.\n\nUnlike sucralose, aspartame is partially metabolized in the body into its component amino acids and methanol. It breaks down when heated, so it is used in cold or room-temperature products rather than baked goods.",
    healthEffects:
      "In 2023, the International Agency for Research on Cancer (IARC) classified aspartame as Group 2B — possibly carcinogenic to humans — while JECFA maintained that acceptable daily intake levels remain protective. This dual assessment reflects genuine scientific uncertainty at high intake levels.\n\nAspartame is also one of the most frequently reported food additives for headaches, migraines, mood changes, and dizziness in sensitive individuals. It may amplify sugar cravings rather than satisfying them. People with phenylketonuria (PKU) — a rare inherited metabolic disorder — must strictly avoid aspartame because they cannot metabolize phenylalanine safely.",
    gutHealthNote: "Some individuals report digestive discomfort alongside headaches.",
    safetyStatus:
      "The FDA approved aspartame in 1981 and reaffirmed its safety after the 2023 IARC review, noting that the classification reflects limited evidence and that typical consumption stays within established ADI limits. EFSA has similarly maintained approval with an ADI of 40 mg per kg of body weight.\n\nProducts containing aspartame must carry a PKU warning label. People who experience headaches from diet soda or sugar-free gum often find relief by eliminating aspartame. The 2023 IARC classification has renewed debate about whether decades-old ADI limits adequately reflect newer long-term consumption patterns.",
    riskLevel: "high",
    commonIn: "Diet sodas, sugar-free gum, tabletop sweeteners, and light yogurts.",
    sensitiveTip: "People who get headaches from diet drinks often react to aspartame.",
  }),
  profile({
    name: "Acesulfame potassium",
    aliases: ["artificial sweeteners", "acesulfame potassium"],
    whatItIs:
      "Acesulfame potassium (Ace-K) is a zero-calorie artificial sweetener roughly 200 times sweeter than sugar, discovered accidentally in 1967. It has a slightly bitter aftertaste on its own, so manufacturers almost always blend it with other sweeteners like sucralose or aspartame in diet sodas, sugar-free desserts, protein powders, and chewing gum.\n\nAce-K is not metabolized by the body — it is absorbed and excreted unchanged. This property made it attractive for calorie-free product formulation, but it also means its long-term effects depend entirely on what it does during transit through the body.",
    healthEffects:
      "Research has associated acesulfame potassium with altered insulin secretion and glucose tolerance in animal and some human studies. Because it is almost never used alone, isolating Ace-K's specific effects from other sweeteners in the same product is methodologically difficult.\n\nSome studies suggest non-nutritive sweeteners as a class may disrupt the body's ability to predict caloric content from sweetness, potentially undermining appetite regulation. Ace-K's contribution to this 'sweet taste confusion' effect is part of ongoing metabolic research.",
    gutHealthNote: "Some studies note changes in gut microbiota composition.",
    safetyStatus:
      "The FDA approved acesulfame potassium in 1988 with an acceptable daily intake of 15 mg per kg of body weight. EFSA has established a similar ADI. It is approved in over 100 countries and remains one of the most widely used artificial sweeteners.\n\nEarly carcinogenicity concerns from rat studies were not confirmed in subsequent reviews, but newer microbiome and metabolic research post-dates the original approval. People reducing artificial sweetener intake should note that Ace-K often appears in products alongside sucralose or aspartame.",
    riskLevel: "high",
    commonIn: "Diet sodas, sugar-free desserts, protein powders, and chewing gum.",
  }),
  profile({
    name: "Saccharin",
    aliases: ["artificial sweeteners"],
    whatItIs:
      "Saccharin was the first commercially available artificial sweetener, discovered in 1879. It is 300–400 times sweeter than sugar and appears in pink packet tabletop sweeteners (Sweet'N Low), some diet drinks, and baked goods. It passes through the body largely unabsorbed.\n\nSaccharin's long history means it has more decades of use data than newer sweeteners, but its safety story has been turbulent — including a brief FDA ban proposal in the 1970s over bladder cancer findings in rats.",
    healthEffects:
      "The rat bladder cancer findings that nearly ended saccharin's commercial use were later determined not to translate to humans — the mechanism was specific to rodent urine chemistry. Saccharin was delisted from U.S. carcinogen lists in 2000.\n\nHowever, newer research has raised different concerns: some studies link regular saccharin use to impaired glucose tolerance, altered insulin response, and changes in gut microbial composition. These metabolic effects were not part of the original safety evaluation and represent the current frontier of artificial sweetener research.",
    gutHealthNote: "May shift gut microbial composition in animal studies.",
    safetyStatus:
      "The FDA permits saccharin with an acceptable daily intake of 15 mg per kg of body weight. It was removed from the U.S. National Toxicology Program's Report on Carcinogens in 2000 after the rodent-human mechanism difference was established. EFSA and WHO/JECFA also permit saccharin within ADI limits.\n\nDespite regulatory clearance, saccharin has largely been displaced by newer sweeteners in mainstream products. It remains in some tabletop sweeteners and niche diet foods. People monitoring blood sugar or gut health may prefer to limit all artificial sweeteners regardless of individual regulatory status.",
    riskLevel: "high",
    commonIn: "Pink packet sweeteners, some diet drinks, and baked goods.",
  }),
  profile({
    name: "Sugar alcohols",
    whatItIs:
      "Sugar alcohols (polyols) — including xylitol, sorbitol, maltitol, mannitol, isomalt, and erythritol — are carbohydrates that resemble sugar chemically but are only partially absorbed by the body. They provide roughly half the calories of sugar and are used in sugar-free gum, protein bars, keto snacks, diabetic candies, and 'reduced sugar' products.\n\nEach polyol has slightly different properties: xylitol is popular in gum for dental claims, erythritol has near-zero calories, and maltitol is commonly used in chocolate-style coatings. They are neither sugars nor artificial sweeteners in the traditional sense, but they occupy a similar functional role.",
    healthEffects:
      "Sugar alcohols have a well-documented laxative effect at higher doses — products exceeding 50g sorbitol per day commonly cause diarrhea. This is a labeled side effect, not a theoretical concern. More recently, a 2023 Cleveland Clinic study linked elevated blood erythritol levels to increased risk of major cardiovascular events (heart attack and stroke), though causation versus correlation remains debated.\n\nXylitol is highly toxic to dogs — even small amounts can cause life-threatening hypoglycemia and liver failure in canines. For humans, the cardiovascular erythritol findings have prompted renewed scrutiny of sugar alcohol safety at the population level, particularly for people already at cardiovascular risk.",
    gutHealthNote: "Poorly absorbed — fermentation in the colon commonly causes gas, bloating, and loose stools.",
    safetyStatus:
      "Individual sugar alcohols are FDA GRAS with established acceptable daily intakes. EFSA has set laxative threshold warnings for sorbitol (20g single dose) and other polyols. The 2023 erythritol cardiovascular study has not yet led to regulatory changes, but research is ongoing.\n\nPeople with IBS, sensitive digestion, or cardiovascular risk factors may want to moderate sugar alcohol intake. 'Sugar-free' and 'keto' products often contain higher polyol concentrations than consumers realize.",
    riskLevel: "high",
    commonIn: "Sugar-free gum, protein bars, keto snacks, and diabetic candies.",
    sensitiveTip: "Start with small amounts if you're new to sugar alcohols — your gut may need time to adjust.",
  }),
  profile({
    name: "High fructose corn syrup",
    whatItIs:
      "High fructose corn syrup (HFCS) is a liquid sweetener produced by enzymatically converting corn starch into glucose and fructose. It comes in varying fructose concentrations (typically 42% or 55% fructose) and is cheaper and easier to blend into beverages and processed foods than granulated sugar.\n\nHFCS became ubiquitous in the American food supply starting in the 1970s and now appears in sodas, fruit drinks, condiments, breads, cereals, and packaged snacks. It is functionally similar to sucrose (table sugar) chemically, but its liquid form and low cost have made it the default sweetener for large-scale food manufacturing.",
    healthEffects:
      "High HFCS intake is one of the most strongly evidenced dietary risk factors for metabolic disease. Large epidemiological studies link it to obesity, type 2 diabetes, non-alcoholic fatty liver disease, and metabolic syndrome. The fructose component is metabolized primarily in the liver, where excess intake promotes fat synthesis and insulin resistance.\n\nHFCS causes rapid blood-sugar spikes followed by crashes that disrupt appetite regulation and energy levels. Unlike glucose, fructose does not trigger the same satiety hormones, which may encourage overeating. Regular soda and sweetened beverage consumption is one of the single largest HFCS exposure sources and is independently associated with cardiovascular mortality in cohort studies.",
    gutHealthNote: "Concentrated fructose can overwhelm normal digestive processing.",
    safetyStatus:
      "The FDA classifies HFCS as GRAS. It is approved for use in food across the U.S. and most countries. Despite GRAS status, major public health organizations — including the American Heart Association and WHO — recommend strict limits on added sugar intake, which encompasses HFCS.\n\nSome countries tax sugar-sweetened beverages specifically to reduce HFCS consumption. Reading labels for HFCS, corn syrup, and other added sweeteners is one of the highest-impact changes a consumer can make. Water, unsweetened beverages, and home-prepared foods eliminate HFCS exposure entirely.",
    riskLevel: "high",
    commonIn: "Sodas, fruit drinks, condiments, breads, and packaged snacks.",
    sensitiveTip: "Checking for HFCS on labels is one of the highest-impact label-reading habits.",
  }),
  profile({
    name: "Maltodextrin",
    whatItIs:
      "Maltodextrin is a white powder made by hydrolyzing starch (usually from corn, rice, or potato) into short carbohydrate chains. Despite being derived from plants, it is a highly processed ingredient with a glycemic index of 85–105 — higher than table sugar (sucrose, GI ~65).\n\nIt appears in sports drinks, protein powders, snack foods, salad dressings, and countless processed products as a filler, thickener, texture agent, and carrier for flavors. Its near-tastelessness and easy digestibility make it a workhorse additive in food manufacturing.",
    healthEffects:
      "Maltodextrin's very high glycemic index means it spikes blood glucose and insulin rapidly — a concern for people with diabetes, insulin resistance, or metabolic syndrome. Unlike whole-food carbohydrates, it provides essentially no fiber, protein, or micronutrients.\n\nSome research suggests maltodextrin may suppress growth of beneficial Bifidobacterium gut bacteria while promoting inflammatory bacterial species — a combination that could affect both metabolic and immune health. Frequent consumption through protein powders, sports drinks, and processed snacks adds up quickly.",
    gutHealthNote: "May suppress beneficial gut bacteria in some studies.",
    safetyStatus:
      "The FDA classifies maltodextrin as GRAS. It is approved globally with no specific controversy around acute toxicity. The health concerns are metabolic and compositional — it is a refined carbohydrate that behaves like sugar in the bloodstream without being labeled as 'sugar' on nutrition panels.\n\nPeople monitoring blood sugar should be aware that maltodextrin is often the first or second ingredient in 'health' products like protein powders and sports nutrition. Choosing products sweetened with whole-food ingredients or lower-GI alternatives reduces maltodextrin exposure.",
    riskLevel: "high",
    commonIn: "Sports drinks, protein powders, snack foods, and salad dressings.",
  }),
  profile({
    name: "MSG",
    aliases: ["flavor enhancers (e621–631)"],
    whatItIs:
      "Monosodium glutamate (MSG) is the sodium salt of glutamic acid, an amino acid that naturally occurs in tomatoes, parmesan cheese, and mushrooms. As an additive, it is produced by fermenting starches or molasses and is used to intensify savory (umami) flavor in processed snacks, soups, frozen dinners, restaurant foods, and seasoning blends.\n\nMSG is one of the most studied food additives in history. It was first isolated from seaweed in 1908 and commercialized as Ajinomoto. Today it is produced at industrial scale and added to foods at concentrations far above what occurs naturally in whole ingredients.",
    healthEffects:
      "MSG can trigger headaches, flushing, chest tightness, sweating, and hives in sensitive individuals — a cluster of symptoms historically called 'Chinese restaurant syndrome,' though clinical reactivity varies widely. Double-blind studies show that some people do react to MSG at doses above 3 grams on an empty stomach, while most tolerate food-level amounts.\n\nBeyond acute sensitivity, MSG increases the palatability of salty, processed foods, which may encourage overeating and contribute to excessive sodium intake — an independent cardiovascular risk factor. Diets high in MSG-containing ultra-processed foods tend to be low in whole-food nutrients.",
    gutHealthNote: "Some sensitive people report nausea or digestive discomfort.",
    safetyStatus:
      "The FDA classifies MSG as GRAS. JECFA, EFSA, and WHO have all reviewed MSG and established an acceptable daily intake of 30 mg per kg of body weight (as free glutamic acid). Large systematic reviews generally find it safe for the general population at typical dietary levels.\n\nDespite regulatory clearance, MSG sensitivity is recognized in clinical practice. People who suspect MSG reactions can test by eliminating processed savory foods and restaurant meals for two weeks. MSG also hides behind labels like 'yeast extract' and 'hydrolyzed protein.'",
    riskLevel: "moderate",
    commonIn: "Processed snacks, soups, frozen dinners, restaurant foods, and seasoning blends.",
    sensitiveTip: "If you react to restaurant meals, ask about MSG or hydrolyzed protein additives.",
  }),
  profile({
    name: "Flavor enhancers (I+G)",
    aliases: ["flavor enhancers (e621–631)"],
    whatItIs:
      "Disodium inosinate and disodium guanylate — collectively called I+G or 'ribonucleotides' — are nucleotide-based flavor enhancers that amplify umami taste when combined with MSG. They appear in instant noodles, chips, soups, and savory snack seasonings where manufacturers want intense savory flavor without adding more salt.\n\nI+G works synergistically with glutamates: together they produce a stronger umami effect than either alone at the same total dose. This synergy allows food companies to create more palatable products at lower ingredient costs.",
    healthEffects:
      "I+G's primary health concern is indirect: by dramatically boosting umami, it makes ultra-processed foods more hyper-palatable and easier to overconsume. Products with I+G are typically also high in sodium, refined carbohydrates, and other additives.\n\nDirect toxicity at food levels has not been a major concern in regulatory reviews. The risk is dietary pattern-level — I+G marks foods designed for maximum taste stimulation rather than nutritional quality.",
    safetyStatus:
      "The FDA classifies both disodium inosinate and disodium guanylate as GRAS. EFSA permits them as E631 and E627 with established acceptable daily intakes. They are typically used at very small concentrations alongside MSG.\n\nRegulatory approval is not controversial for I+G specifically. Consumers focused on reducing ultra-processed food intake will naturally encounter less I+G by eating more whole and home-prepared foods.",
    riskLevel: "moderate",
    commonIn: "Instant noodles, chips, soups, and savory snack seasonings.",
  }),
  profile({
    name: "Hydrolyzed protein / yeast extract",
    whatItIs:
      "Hydrolyzed proteins and yeast extracts are flavor enhancers created by breaking proteins into free amino acids (including glutamic acid) or by concentrating yeast cells. They appear on labels as 'hydrolyzed vegetable protein,' 'hydrolyzed corn protein,' 'autolyzed yeast extract,' or simply 'yeast extract.'\n\nThese ingredients function identically to MSG in terms of flavor enhancement but allow manufacturers to avoid listing 'MSG' on the label. This labeling practice is legal and common in soups, bouillon, chips, frozen meals, and savory sauces.",
    healthEffects:
      "Because hydrolyzed proteins and yeast extracts contain free glutamates, they can trigger the same headaches, flushing, chest tightness, and hives that MSG-sensitive individuals experience. The glutamate content is often comparable to products that list MSG directly.\n\nThese ingredients also contribute to the high sodium content typical of savory processed foods. Diets relying heavily on bouillon, instant soups, and flavored chips get concentrated doses of both free glutamates and sodium — a combination that may affect blood pressure and cardiovascular health over time.",
    gutHealthNote: "May cause similar reactions to MSG in sensitive individuals.",
    safetyStatus:
      "The FDA classifies hydrolyzed proteins and yeast extracts as GRAS. They are not required to be labeled as MSG even when they contain significant free glutamate. EFSA evaluates yeast extract under flavor enhancer categories.\n\nPeople who suspect MSG sensitivity should read labels carefully for 'yeast extract,' 'hydrolyzed vegetable protein,' and 'autolyzed yeast' — these are functionally equivalent flavor enhancers.",
    riskLevel: "moderate",
    commonIn: "Soups, bouillon, chips, frozen meals, and savory sauces.",
    sensitiveTip: "If you're MSG-sensitive, also watch for 'yeast extract' and 'hydrolyzed vegetable protein.'",
  }),
  profile({
    name: "Artificial flavors",
    whatItIs:
      "Artificial flavors are chemically synthesized compounds designed to replicate natural tastes — strawberry, vanilla, barbecue, cheese — without using the actual food ingredient. A single 'artificial flavor' listing on a label can represent a proprietary blend of dozens or hundreds of individual chemical compounds.\n\nThe FDA requires that each individual flavor chemical be GRAS, but the final blend composition is a trade secret. Manufacturers are not required to disclose which specific chemicals make up an 'artificial flavor,' making it impossible for consumers to identify potential sensitivities.",
    healthEffects:
      "The opacity of artificial flavor labeling is itself a health concern: people who react to specific flavor chemicals cannot identify or avoid them. Beyond individual sensitivity, artificial flavors are a hallmark of hyper-palatable ultra-processed foods engineered to maximize taste stimulation and repeat consumption.\n\nDiets dominated by artificially flavored products — candy, sodas, snack foods, ice cream — tend to be high in sugar, refined grains, and synthetic additives while being low in fiber, vitamins, and minerals. The flavor system is designed to drive cravings, not nourish.",
    safetyStatus:
      "The FDA's GRAS program for flavor chemicals evaluates individual compounds, not blends. Thousands of flavor chemicals are approved. The Flavor and Extract Manufacturers Association (FEMA) maintains its own GRAS list used by the industry.\n\nNo major regulatory body requires disclosure of individual flavor chemicals on consumer labels. People seeking transparency can choose products that list specific ingredients (e.g., 'vanilla extract,' 'cocoa') rather than generic 'artificial flavor.'",
    riskLevel: "moderate",
    commonIn: "Candy, sodas, baked goods, ice cream, and snack foods.",
    sensitiveTip: "Products listing specific natural flavors (e.g., 'vanilla extract') are more transparent.",
  }),
  profile({
    name: "Natural flavors",
    whatItIs:
      "Natural flavors are flavoring compounds derived from plant or animal sources, as opposed to petroleum-derived synthetic chemicals. Despite the word 'natural,' these are highly processed extracts, essences, and reaction products — not whole food ingredients. A 'natural flavor' can involve heat processing, solvent extraction, and chemical modification of source materials.\n\nThe FDA defines 'natural flavor' as any flavor compound whose primary function is flavoring and that is derived from a spice, fruit, vegetable, edible yeast, herb, bark, bud, root, leaf, meat, seafood, poultry, eggs, or dairy product. The definition is broad enough to include processes that bear little resemblance to eating the original food.",
    healthEffects:
      "Natural flavors are generally better tolerated than artificial flavors and less associated with behavioral or allergic concerns. However, the composition remains proprietary — a 'natural flavor' listing tells you nothing about what you are actually consuming.\n\nThe health significance is primarily contextual: natural-flavored products are still processed foods. A 'natural blueberry flavor' in a cereal bar is not the same as eating blueberries. Natural flavor is a marker that a product was manufactured rather than prepared from recognizable whole ingredients.",
    safetyStatus:
      "The FDA permits natural flavors using the same GRAS chemical database as artificial flavors, with the additional requirement that source materials be 'natural' by regulatory definition. EFSA regulates natural flavors under food flavoring regulations with individual substance evaluations.\n\n'Natural' on a label does not mean unprocessed, organic, or healthier — it means the flavor chemicals were sourced from biological materials rather than petroleum. Products listing actual food ingredients (e.g., 'strawberry puree') offer more transparency.",
    riskLevel: "low",
    commonIn: "Nearly all packaged foods, beverages, and plant-based products.",
  }),
  profile({
    name: "Carrageenan",
    aliases: ["gums / thickeners"],
    whatItIs:
      "Carrageenan is a polysaccharide extracted from red seaweed (Chondrus crispus and related species), used as a thickener and emulsifier in plant milks, yogurt, ice cream, deli meats, and chocolate milk. It creates a smooth, creamy mouthfeel without adding fat.\n\nThere are two forms: degraded carrageenan (poligeenan), which is a known inflammatory agent and is banned from food, and undegraded carrageenan (food-grade), which is what appears in products. The distinction is critical but poorly communicated to consumers.",
    healthEffects:
      "A significant body of animal research links food-grade carrageenan to intestinal inflammation, immune activation, and glucose intolerance — even at doses approximating normal human consumption. The Cornucopia Institute and some academic researchers have called for re-evaluation of its GRAS status based on this evidence.\n\nHuman data is more limited, but the mechanism of concern is well-established: carrageenan can disrupt the intestinal lining and promote inflammatory signaling. For people with existing inflammatory conditions, IBS, or autoimmune tendencies, carrageenan-containing products may be worth avoiding as a precaution.",
    gutHealthNote: "Shown in studies to irritate the gut lining and increase intestinal permeability.",
    safetyStatus:
      "The FDA classifies undegraded carrageenan as GRAS. The WHO/JECFA has set an acceptable daily intake. However, the European Food Safety Authority noted in a 2018 review that there was insufficient data to establish a safe intake level for carrageenan in infant formula, leading to restrictions in EU infant products.\n\nMany plant milk brands have reformulated to carrageenan-free recipes in response to consumer demand. Checking labels for carrageenan — especially in dairy alternatives and deli meats — is worthwhile for health-conscious consumers.",
    riskLevel: "high",
    commonIn: "Plant milks, yogurt, ice cream, deli meats, and chocolate milk.",
    sensitiveTip: "Many carrageenan-free plant milks are available — check labels if you have IBS.",
  }),
  profile({
    name: "Polysorbates",
    whatItIs:
      "Polysorbates (20, 60, and 80) are synthetic emulsifiers derived from sorbitol and fatty acids, used to blend oil and water in ice cream, baked goods, pickles, vitamins, and some medications. Polysorbate 80 is the most common in food; polysorbate 60 appears frequently in baked goods.\n\nEmulsifiers like polysorbates are essential to modern food manufacturing — they keep products smooth, prevent separation, and extend shelf life. They do not occur in home cooking and are absent from whole, unprocessed foods.",
    healthEffects:
      "Groundbreaking research from Georgia State University's Benoit Chassaing and colleagues demonstrated that polysorbate 80, at doses mimicking processed-food consumption, induced low-grade intestinal inflammation, metabolic syndrome, and weight gain in mice. Follow-up studies linked polysorbate 80 and carboxymethylcellulose to thinning of the protective mucus layer over gut bacteria.\n\nWhile mouse studies do not automatically translate to humans, the consistency of findings across multiple emulsifiers has shifted scientific discourse. Long-term human epidemiological data on emulsifier intake and disease risk is still emerging, but the mechanistic evidence has prompted calls for updated safety reviews.",
    gutHealthNote: "Linked to altered microbiota and thinning of the protective mucus layer in animal studies.",
    safetyStatus:
      "The FDA classifies polysorbates as GRAS at specified use levels. EFSA has established acceptable daily intakes for polysorbate 80 (E433) and related compounds. Approval dates to an era before the microbiome and mucus barrier research existed.\n\nNo major regulatory body has restricted polysorbates based on newer research, but the scientific conversation is active. Choosing ice cream, bread, and sauces with simpler ingredient lists reduces polysorbate exposure. Some 'clean label' brands explicitly avoid synthetic emulsifiers.",
    riskLevel: "high",
    commonIn: "Ice cream, baked goods, pickles, vitamins, and some medications.",
    sensitiveTip: "Emulsifier-free ice cream and simpler-ingredient products reduce polysorbate exposure.",
  }),
  profile({
    name: "Carboxymethyl cellulose",
    aliases: ["gums / thickeners"],
    whatItIs:
      "Carboxymethyl cellulose (CMC), also labeled as cellulose gum, is a semi-synthetic thickener made by chemically modifying plant cellulose. It creates viscosity and stability in ice cream, gluten-free baked goods, sauces, low-fat products, and plant-based alternatives where fat reduction would otherwise compromise texture.\n\nCMC is not found in home cooking — it is an industrial ingredient that enables the texture of modern processed foods. It belongs to the same emulsifier class as polysorbate 80, which has drawn significant research attention for effects on the gut barrier.",
    healthEffects:
      "Research from Georgia State University demonstrated that CMC, at doses mimicking processed-food consumption patterns, induced low-grade inflammation, metabolic syndrome, and altered microbiome composition in mice. CMC was one of the first emulsifiers shown to thin the protective mucus layer separating gut bacteria from the intestinal wall.\n\nThese findings have not yet led to regulatory changes, but they represent a shift in how scientists evaluate emulsifier safety. The concern is not acute toxicity but chronic low-grade inflammatory effects from daily consumption across multiple emulsifier-containing products.",
    gutHealthNote: "Shown to disrupt the gut mucus barrier and alter microbiome composition in animal research.",
    safetyStatus:
      "The FDA classifies CMC as GRAS with established use levels. EFSA permits it as E466 with an acceptable daily intake. Approval predates the microbiome and mucus barrier research that has since raised questions.\n\nNo major regulatory body has restricted CMC, but the research landscape is evolving. People seeking to minimize emulsifier intake should check labels for 'cellulose gum' or 'carboxymethyl cellulose' — especially in gluten-free products and low-fat dressings where it is ubiquitous.",
    riskLevel: "high",
    commonIn: "Ice cream, gluten-free baked goods, sauces, and low-fat products.",
  }),
  profile({
    name: "Mono- and diglycerides",
    aliases: ["emulsifiers (e471–482)"],
    whatItIs:
      "Mono- and diglycerides are emulsifiers made by combining glycerol with fatty acids, used to improve texture, extend shelf life, and prevent staling in bread, margarine, peanut butter, ice cream, and coffee creamers. They help blend water and fat phases that would otherwise separate.\n\nThey are among the most widely used emulsifiers in the food industry. Because they are classified as fats rather than emulsifiers on nutrition labels, their presence is often overlooked by consumers focused on additive avoidance.",
    healthEffects:
      "A significant labeling issue: mono- and diglycerides may contain trace trans fats from their manufacturing process, but products can still claim '0g trans fat' if the amount per serving is under 0.5g. This loophole means trans fat exposure may continue even after the partial hydrogenation ban.\n\nEmerging emulsifier research has linked mono- and diglycerides to gut barrier changes and metabolic effects in animal studies, though they receive less attention than polysorbates or carrageenan. They are a marker of commercially processed baked goods.",
    gutHealthNote: "Associated with gut barrier disruption in some animal studies.",
    safetyStatus:
      "The FDA classifies mono- and diglycerides as GRAS. EFSA permits them as E471 with an acceptable daily intake. They are not required to be listed as trans fats on nutrition panels when present below the 0.5g per serving threshold.\n\nArtisan breads, natural peanut butter (ingredients: peanuts, salt), and home cooking avoid mono- and diglycerides entirely. Checking bread and spread labels is the most common exposure point.",
    riskLevel: "moderate",
    commonIn: "Bread, margarine, peanut butter, ice cream, and coffee creamers.",
  }),
  profile({
    name: "Sodium stearoyl lactylate",
    aliases: ["emulsifiers (e471–482)"],
    whatItIs:
      "Sodium stearoyl lactylate (SSL) is a dough conditioner and emulsifier used in commercial bread, tortillas, and baked goods to strengthen gluten structure, improve volume, and create a softer, more uniform crumb. It is produced by combining stearic acid with lactic acid and sodium hydroxide.\n\nSSL allows industrial bakeries to produce consistent bread quality across large batches and extended distribution chains — properties that artisan bread achieves through technique and fresh baking rather than additives.",
    healthEffects:
      "SSL has limited evidence of direct health harm at food levels. It is not associated with cancer, endocrine disruption, or acute toxicity in available studies. Its primary significance is as an indicator of commercially processed bread rather than freshly baked or artisan products.\n\nPeople eating daily commercial bread, tortillas, and buns accumulate regular SSL exposure as part of the broader emulsifier and additive load in processed grain products.",
    safetyStatus:
      "The FDA classifies SSL as GRAS. EFSA permits it as E481 with an acceptable daily intake. It has been in commercial use since the 1960s without major safety controversies.\n\nFresh bakery bread, sourdough, and frozen dough products without dough conditioners avoid SSL. Checking bread labels is worthwhile for people minimizing additive intake.",
    riskLevel: "low",
    commonIn: "Commercial bread, tortillas, and baked goods.",
  }),
  profile({
    name: "DATEM",
    aliases: ["emulsifiers (e471–482)"],
    whatItIs:
      "DATEM (diacetyl tartaric acid ester of mono- and diglycerides) is an emulsifier and dough strengthener used in commercial bread, baked goods, and coffee whiteners. It improves dough handling, increases volume, and creates a softer crumb in industrial baking operations.\n\nLike mono- and diglycerides, DATEM is produced from glycerol and fatty acids. It is part of the emulsifier toolkit that allows factory-produced bread to match the texture consumers expect from fresh bakery products.",
    healthEffects:
      "DATEM has limited direct evidence of health harm at typical food consumption levels. It is not flagged for cancer, endocrine disruption, or acute toxicity in regulatory reviews. Its presence primarily indicates a commercially processed baked good rather than an artisan or home-baked product.\n\nAs with other emulsifiers, DATEM contributes to the cumulative emulsifier load in diets heavy on commercial bread, pastries, and coffee additives.",
    safetyStatus:
      "The FDA classifies DATEM as GRAS. EFSA permits it as E472e with an acceptable daily intake. It has been in commercial use for decades without major safety controversies, though it receives less individual research attention than more widely consumed emulsifiers.\n\nPeople seeking minimally processed bread can choose artisan loaves, sourdough, or products without dough conditioners and emulsifiers.",
    riskLevel: "low",
    commonIn: "Bread, baked goods, and coffee whiteners.",
  }),
  profile({
    name: "Lecithin",
    whatItIs:
      "Lecithin is a natural emulsifier extracted from soybeans, sunflower seeds, or egg yolks, used to blend fat and water in chocolate, baked goods, margarine, and supplements. It is one of the oldest and most widely used emulsifiers in the food industry, with production dating to the mid-1800s.\n\nSoy lecithin is the most common form in processed foods. Sunflower lecithin has gained popularity as a soy-free alternative. Lecithin also contains phosphatidylcholine, which is sold as a dietary supplement for liver and brain health.",
    healthEffects:
      "Lecithin has one of the strongest safety records of any emulsifier, with extensive toxicology data and decades of uneventful food use. It is not associated with cancer, metabolic disease, or gut barrier disruption at food levels. Some people take lecithin supplements deliberately for perceived health benefits.\n\nThe main concern is soy allergy: soy-derived lecithin can trigger reactions in people with severe soy allergies, though many allergists note that the refining process removes most soy protein. Sunflower lecithin is the alternative for soy-sensitive individuals.",
    safetyStatus:
      "The FDA classifies lecithin as GRAS. EFSA permits it as E322 with no specified ADI limit (considered safe at all food-use levels). It is approved globally without significant controversy and is widely regarded as one of the safest food additives.\n\nAmong emulsifiers, lecithin is the benchmark for safety. Its presence in chocolate and baked goods is generally not considered a health concern by regulatory or academic experts.",
    riskLevel: "low",
    commonIn: "Chocolate, baked goods, margarine, and supplements.",
  }),
  profile({
    name: "Partially hydrogenated oils",
    whatItIs:
      "Partially hydrogenated oils are vegetable oils that have been chemically altered to be solid or semi-solid at room temperature by adding hydrogen atoms to unsaturated fat molecules. This process creates artificial trans fats — a fat configuration that does not occur meaningfully in nature and was the backbone of margarine, shortening, and many fried and baked commercial products for decades.\n\nThe FDA determined in 2015 that partially hydrogenated oils are not GRAS and gave the food industry until 2018 to remove them. They should be rare in current U.S. products, but trace amounts can still form during high-heat processing of refined oils.",
    healthEffects:
      "Artificial trans fats from partially hydrogenated oils are among the most strongly evidenced harmful food components ever studied. They raise LDL ('bad') cholesterol, lower HDL ('good') cholesterol, promote systemic inflammation, and increase risk of coronary heart disease, stroke, and type 2 diabetes. No safe intake level has been identified.\n\nThe WHO has called for global elimination of industrially produced trans fats by 2025. Even small amounts consumed regularly over years contribute to cardiovascular disease risk. The trans fat ban is considered one of the most impactful public health nutrition policies of the 21st century.",
    gutHealthNote: "Trans fats are associated with gut lining damage and inflammatory markers.",
    safetyStatus:
      "The FDA revoked GRAS status for partially hydrogenated oils in 2015, with compliance required by June 2018. Products may still contain up to 0.5g trans fat per serving without labeling it, due to rounding rules — so '0g trans fat' on a label does not guarantee zero.\n\nSome countries still permit limited trans fat use. Consumers should check ingredient lists for 'partially hydrogenated' oil and prefer products listing fully hydrogenated oil, butter, olive oil, or other non-partially-hydrogenated fats.",
    riskLevel: "high",
    commonIn: "Older formulations of margarine, shortening, and some fried foods.",
    sensitiveTip: "Check labels for 'partially hydrogenated' — it should be rare in US products post-2018.",
  }),
  profile({
    name: "Xanthan gum",
    aliases: ["gums / thickeners"],
    whatItIs:
      "Xanthan gum is a polysaccharide produced by fermenting sugars with the bacterium Xanthomonas campestris. It is one of the most widely used food thickeners globally, appearing in salad dressings, gluten-free baked goods, sauces, plant milks, and ice cream to prevent separation and create smooth texture.\n\nIt was discovered in the 1950s and became commercially important because a tiny amount creates significant viscosity. In gluten-free baking, xanthan gum is often essential for structure since gluten's binding properties are absent.",
    healthEffects:
      "Xanthan gum has one of the strongest safety records among food gums, with decades of use and extensive toxicology data. It is not associated with cancer, metabolic disease, or endocrine disruption at food levels. Rare allergic reactions have been reported, typically in people with severe corn, soy, or wheat allergies (depending on fermentation substrate).\n\nThe main practical health consideration is digestive tolerance: xanthan gum can cause bloating, gas, or loose stools in larger amounts or in people with sensitive digestion, though it is generally milder than sugar alcohols.",
    gutHealthNote: "Can cause bloating or loose stools in larger amounts or for sensitive digestion.",
    safetyStatus:
      "The FDA classifies xanthan gum as GRAS. EFSA permits it as E415 with an acceptable daily intake. JECFA has evaluated it favorably. It is approved in virtually all major food markets without significant controversy.\n\nAmong thickeners and gums, xanthan gum is generally considered one of the safest and most well-studied. People with IBS may still want to monitor tolerance, especially when combined with other gums in the same product.",
    riskLevel: "low",
    commonIn: "Salad dressings, gluten-free baking, sauces, and plant milks.",
  }),
  profile({
    name: "Guar gum",
    aliases: ["gums / thickeners"],
    whatItIs:
      "Guar gum is a soluble fiber extracted from guar beans, primarily grown in India and Pakistan. It is used as a thickener and stabilizer in ice cream, yogurt, gluten-free products, sauces, and salad dressings. It is also sold as a standalone dietary fiber supplement and is used in the oil and gas industry as a fracking agent.\n\nIn food, guar gum prevents ice crystal formation in frozen desserts, maintains uniform texture in dairy alternatives, and provides viscosity in low-fat products where removed fat would otherwise reduce mouthfeel.",
    healthEffects:
      "Guar gum has a strong safety record and is one of the few food additives also sold deliberately as a health supplement — it has been studied for cholesterol reduction and blood sugar management. At supplement doses (5–15g), it can lower LDL cholesterol modestly.\n\nAt food additive levels, health concerns are minimal. High doses may slow glucose absorption (beneficial for some, concerning for diabetics on medication) and cause digestive effects. It is generally considered among the safest food gums.",
    gutHealthNote: "Fermentation in the colon can cause gas and bloating at higher doses.",
    safetyStatus:
      "The FDA classifies guar gum as GRAS. EFSA permits it as E412 with an acceptable daily intake. It is approved globally and has been used in food since the 1950s. As a fiber supplement, it is generally recognized as safe at doses up to 15g per day.\n\nGuar gum is one of the better-tolerated thickeners for most people. Those with IBS may still experience bloating at higher intake levels.",
    riskLevel: "low",
    commonIn: "Ice cream, yogurt, gluten-free products, and sauces.",
  }),
  profile({
    name: "Plant gums",
    aliases: ["gums / thickeners"],
    whatItIs:
      "Plant gums — including locust bean gum (from carob seeds), guar gum (from guar beans), gellan gum (from bacterial fermentation), and agar (from seaweed) — are natural polysaccharides used to thicken, gel, and stabilize foods. They appear in plant milks, ice cream, jellies, gluten-free baked goods, and dairy alternatives.\n\nEach gum has different gelling properties: agar creates firm gels, locust bean gum works synergistically with xanthan, and gellan gum provides clear, heat-stable viscosity. Manufacturers often combine multiple gums to achieve desired texture.",
    healthEffects:
      "Plant gums generally have long histories of safe food use with FDA GRAS status for each major type. They are not associated with cancer, endocrine disruption, or metabolic disease at food levels. Allergic reactions are rare but documented, particularly to locust bean gum (related to legume sensitivity).\n\nThe practical health consideration is digestive tolerance: combining multiple plant gums in one product — common in plant milks and gluten-free items — can cause bloating and gas in IBS-prone individuals, even though each gum individually is considered safe.",
    gutHealthNote: "May contribute to bloating for IBS-prone individuals when multiple gums are combined.",
    safetyStatus:
      "Locust bean gum (E410), guar gum (E412), gellan gum (E418), and agar (E406) are all FDA GRAS with EFSA-established acceptable daily intakes. They are approved in all major food markets with long safety records.\n\nAmong food additives, plant gums are generally considered low-risk. People with sensitive digestion should monitor tolerance when products list three or more gums on the ingredient label.",
    riskLevel: "low",
    commonIn: "Plant milks, ice cream, jellies, and gluten-free baked goods.",
  }),
  profile({
    name: "Modified starch",
    whatItIs:
      "Modified starches are created by chemically or physically treating native starch (from corn, potato, wheat, or tapioca) to change its stability, texture, freeze-thaw resistance, and shelf life. They appear in instant soups, sauces, frozen meals, snack foods, and dairy products where unmodified starch would break down or separate during processing.\n\nCommon modification methods include cross-linking, esterification, and pre-gelatinization. The result is an industrial ingredient that behaves predictably in factory conditions but bears little resemblance to the whole grain or vegetable it originated from.",
    healthEffects:
      "Modified starches are rapidly digested and can spike blood glucose more aggressively than unmodified starch or whole-grain carbohydrates. Frequent consumption contributes to the refined carbohydrate load associated with weight gain, insulin resistance, and type 2 diabetes.\n\nUnlike whole foods, modified starches provide no meaningful fiber, protein, or micronutrients. They are caloric fillers that improve factory processing at the expense of nutritional quality. Diets high in instant soups, frozen dinners, and processed sauces get significant modified starch exposure.",
    gutHealthNote: "Offers less fiber and nutritional value than whole-food carbohydrate sources.",
    safetyStatus:
      "The FDA classifies various modified starches as GRAS depending on the modification method. EFSA permits modified starches under E1400–E1451 with subclass-specific evaluations. Acute toxicity is not a concern.\n\nThe health issue is nutritional, not toxicological. Choosing whole grains, legumes, and vegetables over processed products with modified starch improves both glycemic control and overall diet quality.",
    riskLevel: "moderate",
    commonIn: "Instant soups, sauces, frozen meals, and snack foods.",
  }),
  profile({
    name: "Propylene glycol",
    whatItIs:
      "Propylene glycol is a synthetic organic compound used as a humectant (moisture retainer), solvent, and texture agent in salad dressings, baked goods, flavorings, and food colorings. It prevents products from drying out and helps distribute flavors evenly throughout a formulation.\n\nIt is also widely used in pharmaceuticals (as a drug solvent), cosmetics, antifreeze (in a different grade), and e-cigarette liquids. The food-grade form (USP) is distinct from industrial grades, though the chemical is the same.",
    healthEffects:
      "Propylene glycol is GRAS at food use levels with a long safety record. It is metabolized in the body to lactic acid and pyruvic acid — normal metabolic intermediates. Toxic effects (central nervous system depression, lactic acidosis) occur only at doses vastly exceeding food exposure — typically from industrial accidents or inappropriate pharmaceutical use.\n\nAt typical food intake, health concerns are minimal. It adds to the synthetic additive load in ultra-processed foods but is not considered a priority concern by most toxicologists at regulated levels.",
    gutHealthNote: "Large amounts may cause nausea or digestive upset.",
    safetyStatus:
      "The FDA classifies propylene glycol as GRAS. EFSA has set an acceptable daily intake of 25 mg per kg of body weight. It is approved in the EU as E1520. Food-grade propylene glycol has been used safely for decades.\n\nSome airlines have phased out propylene glycol as a de-icing agent in coffee tea brewing systems after crew health complaints, but this involved inhalation exposure at concentrations far above food levels. Dietary exposure from food additives remains well within regulatory limits.",
    riskLevel: "moderate",
    commonIn: "Salad dressings, baked goods, flavorings, and food colorings.",
  }),
  profile({
    name: "Added phosphates",
    whatItIs:
      "Phosphate additives — including sodium phosphate, phosphoric acid, tripolyphosphate, and pyrophosphate — serve multiple functions in processed foods: emulsifying, leavening, moisture retention, and flavor enhancement. They appear in processed meats, cheese, baked goods, cola beverages, and fast food at concentrations far above what occurs naturally in whole foods.\n\nNatural phosphorus in meat, dairy, and legumes is organically bound and absorbed gradually. Added inorganic phosphates are absorbed almost completely and rapidly, creating a fundamentally different physiological exposure than eating whole foods.",
    healthEffects:
      "High phosphate intake is linked to cardiovascular disease, vascular calcification, kidney damage, and bone mineral disorders in people with existing kidney disease or cardiovascular risk. Even in healthy individuals, elevated serum phosphate is an independent risk marker for cardiovascular events in epidemiological studies.\n\nProcessed-food diets can deliver 2–3 times more total phosphorus than whole-food diets, with a growing proportion coming from additives rather than natural sources. Cola beverages (phosphoric acid), processed meats, and cheese products are the largest contributors.",
    gutHealthNote: "May alter gut microbiome composition at high intake levels.",
    safetyStatus:
      "The FDA classifies phosphate additives as GRAS. EFSA has established group acceptable daily intakes for phosphorus from additives and monitors total population exposure. People with chronic kidney disease are typically advised to restrict both natural and added phosphorus.\n\nUnlike many additives where risk is theoretical, elevated phosphate is a clinically monitored biomarker. Reducing cola, processed meat, and fast-food intake is the most impactful way to lower phosphate additive exposure.",
    riskLevel: "moderate",
    commonIn: "Processed meats, cheese, baked goods, and cola beverages.",
    sensitiveTip: "Cola drinks and processed meats are major phosphate sources beyond whole foods.",
  }),
  profile({
    name: "Citrates",
    whatItIs:
      "Citrate salts — including sodium citrate, potassium citrate, and calcium citrate — are used as acidity regulators, emulsifying salts, and buffering agents in cheese, beverages, canned goods, and ice cream. They are derived from citric acid, which occurs naturally in citrus fruits and is a normal intermediate in human metabolism (the Krebs cycle).\n\nIn processed cheese, sodium citrate is essential for creating smooth, melt-able cheese sauces. In beverages, citrates help maintain stable pH and enhance flavor balance.",
    healthEffects:
      "Citrates have one of the longest and safest track records of any food additive class. Citric acid is a normal metabolic intermediate in every human cell. At food additive levels, citrates are not associated with cancer, metabolic disease, allergic reactions, or endocrine disruption.\n\nPotassium citrate is actually prescribed medically to prevent kidney stones and is used as a potassium supplement. The health profile of citrates is notably benign compared to most other additive categories.",
    safetyStatus:
      "The FDA classifies sodium citrate, potassium citrate, and calcium citrate as GRAS. EFSA permits them as E331–E333 with high acceptable daily intakes reflecting their low toxicity. They are approved globally without significant controversy.\n\nCitrates are among the safest food additives by any measure. Their presence on a label is not considered a health concern by regulatory agencies or academic toxicologists.",
    riskLevel: "low",
    commonIn: "Cheese, beverages, canned goods, and ice cream.",
  }),
  profile({
    name: "Food additive (E-code)",
    whatItIs:
      "An E-number (European) or INS number (International Numbering System) is a code assigned to a specific food additive when the ingredient name is not listed in plain language. E-numbers cover colors (E100s), preservatives (E200s), antioxidants (E300s), thickeners (E400s), acidity regulators (E500s), and flavor enhancers (E600s), among others.\n\nWhen a product lists only an E-code without a descriptive name, it can be difficult for consumers to know what they are eating without cross-referencing regulatory databases. This is more common on European and international products than U.S. labels, which tend to use chemical names.",
    healthEffects:
      "Health risk cannot be assessed without identifying the specific E-number, as each code represents a different chemical with its own safety profile. E102 (tartrazine) raises very different concerns than E300 (vitamin C) or E322 (lecithin).\n\nThe general concern with E-code-only labeling is transparency: it signals ultra-processed food containing functional additives, but the specific risk depends entirely on which additives are present. A product with five E-numbers contains five separate additives, each with its own toxicology profile.",
    gutHealthNote: "Look up the specific code to understand digestion-related effects.",
    safetyStatus:
      "The EU requires E-number labeling and EFSA evaluates each permitted additive individually with acceptable daily intakes. The INS system is coordinated internationally through Codex Alimentarius. Not all E-numbered additives are synthetic — E300 is ascorbic acid (vitamin C) and E440 is pectin.\n\nConsumers can look up specific E-numbers on EFSA's food additive database to understand what they are consuming. Apps and websites that decode E-numbers are widely available.",
    riskLevel: "moderate",
    commonIn: "European and international packaged foods.",
    sensitiveTip: "Look up the specific E-number to understand what additive you're consuming.",
  }),
  profile({
    name: "Preservatives (E200–228)",
    aliases: ["preservatives (e200–228)"],
    whatItIs:
      "The E200–E228 range covers EU-regulated preservatives including sorbic acid (E200), sodium benzoate (E211), potassium metabisulfite (E224), and calcium propionate (E282), among others. Each code represents a specific preservative chemical with its own function — antimicrobials, antifungals, and antioxidants that extend shelf life.\n\nThis E-number range is how European ingredient labels identify preservatives. Understanding which E200-series code is present allows consumers to assess the specific preservative rather than reacting generically to 'preservatives.'",
    healthEffects:
      "Health impact varies significantly within the E200–228 range. Sorbates (E200–E202) have strong safety records. Benzoates (E210–E213) may cause headaches and can form trace benzene with vitamin C. Sulfites (E220–E228) trigger asthma and anaphylaxis in sensitive individuals. Propionates (E280–E283) raise metabolic questions in animal research.\n\nAs a class, preservative-containing products tend to be ultra-processed and shelf-stable — a dietary pattern associated with poorer health outcomes independent of any single preservative.",
    gutHealthNote: "Some preservatives can irritate the digestive tract in sensitive people.",
    safetyStatus:
      "EFSA evaluates each E200-series preservative individually with specific acceptable daily intakes. Sorbates, benzoates, sulfites, and propionates all have established ADI limits in the EU. Sulfite labeling requirements are stricter than most preservatives due to known acute sensitivity.\n\nThe EU system provides more granular information than generic 'preservative' labeling. Looking up the specific E-number on EFSA's database reveals the exact compound and its regulatory status.",
    riskLevel: "moderate",
    commonIn: "European packaged foods, beverages, and baked goods.",
  }),
  profile({
    name: "Gums / thickeners",
    aliases: ["gums / thickeners"],
    whatItIs:
      "Plant gums and thickeners — including xanthan gum, guar gum, locust bean gum, gellan gum, and agar — are polysaccharides used to create viscosity, stabilize emulsions, and improve mouthfeel in plant milks, ice cream, sauces, gluten-free products, and jellies. Some are extracted from seeds (guar, locust bean), others produced by bacterial fermentation (xanthan, gellan).\n\nGums are essential to many modern product categories, especially dairy alternatives and gluten-free baking, where they replace the structural properties of gluten or dairy fat.",
    healthEffects:
      "Most common food gums have FDA GRAS status and decades of safe use without associations to cancer, metabolic disease, or endocrine disruption. Xanthan gum and lecithin are among the best-studied and safest additives in this category.\n\nThe main health consideration is digestive: stacking multiple gums in one product (common in plant milks and gluten-free items) can cause bloating, gas, and discomfort in people with IBS or sensitive digestion. Carrageenan, sometimes grouped with gums, has a more controversial safety profile than xanthan or guar.",
    gutHealthNote: "Some people with IBS experience bloating from gum combinations.",
    safetyStatus:
      "Xanthan gum (E415), guar gum (E412), locust bean gum (E410), and gellan gum (E418) are all FDA GRAS with EFSA-established acceptable daily intakes. They are approved in all major markets.\n\nIf one plant milk or gluten-free product causes digestive issues, try brands with fewer gums listed. Carrageenan-free and gum-minimal formulations are increasingly available.",
    riskLevel: "low",
    commonIn: "Plant milks, ice cream, gluten-free products, and sauces.",
    sensitiveTip: "If one plant milk causes bloating, try brands with fewer gums listed.",
  }),
  profile({
    name: "Emulsifiers (E471–482)",
    whatItIs:
      "The E471–E482 range covers EU-regulated emulsifiers including mono- and diglycerides (E471), acetic acid esters (E472a), lactic acid esters (E472b), DATEM (E472e), and sodium stearoyl lactylate (E481). These compounds help blend fat and water in bread, baked goods, ice cream, margarine, and coffee whiteners.\n\nThis E-number group identifies the same emulsifiers that appear on U.S. labels under chemical names. Understanding the specific E-number reveals which emulsifier is present and allows cross-referencing with safety databases.",
    healthEffects:
      "Emerging research since 2015 has linked certain synthetic emulsifiers (particularly polysorbate 80 and carboxymethylcellulose, which are adjacent to but outside this E-range) to gut barrier disruption and metabolic inflammation in animal models. The E471–482 emulsifiers specifically have less dramatic research attention but are part of the cumulative emulsifier load in processed diets.\n\nMono- and diglycerides may contain trace trans fats not disclosed on nutrition labels. The broader concern is that emulsifier-heavy diets correlate with ultra-processed food consumption patterns linked to obesity and cardiovascular disease.",
    gutHealthNote: "As a class, emulsifiers have been linked to gut barrier changes in animal studies.",
    safetyStatus:
      "EFSA has evaluated major E471–482 emulsifiers individually with established acceptable daily intakes. E471 (mono- and diglycerides) is one of the most widely consumed emulsifiers globally. E481 (SSL) and E472e (DATEM) also have favorable safety profiles at food levels.\n\nRegulatory approval predates recent microbiome research. No E471–482 emulsifier has been restricted based on newer studies, but the scientific landscape is evolving. Simpler-ingredient products reduce exposure across all emulsifier types.",
    riskLevel: "moderate",
    commonIn: "Bread, baked goods, ice cream, and margarine.",
  }),
  profile({
    name: "Artificial sweeteners",
    aliases: ["artificial sweeteners"],
    whatItIs:
      "Artificial sweeteners — including sucralose, aspartame, acesulfame potassium, saccharin, and neotame — are synthetic compounds hundreds of times sweeter than sugar, used to deliver sweet taste with minimal or zero calories. They appear in diet sodas, sugar-free desserts, protein bars, tabletop sweeteners, and thousands of 'reduced sugar' products.\n\nEach sweetener has a different chemical structure and metabolic fate, but all share the goal of decoupling sweetness from caloric cost. They are among the most intensely studied food additives, with decades of regulatory review and ongoing scientific debate.",
    healthEffects:
      "As a class, artificial sweeteners have been linked to altered glucose tolerance, disrupted appetite signaling, increased sweet cravings, and possible microbiome changes — despite providing zero or near-zero calories. The 2023 IARC classification of aspartame as possibly carcinogenic at high intake renewed public concern.\n\nThe WHO recommended in 2023 against using non-sugar sweeteners for weight control, citing lack of long-term benefit. The paradox of calorie-free sweeteners potentially promoting metabolic dysfunction is one of the most active areas of nutrition research.",
    gutHealthNote: "May alter gut microbiota composition with regular use.",
    safetyStatus:
      "Each major artificial sweetener is individually FDA-approved with established acceptable daily intakes. EFSA and JECFA have reached broadly similar conclusions at typical intake levels, though the 2023 aspartame IARC classification created regulatory divergence.\n\nOngoing studies on cardiovascular effects (erythritol), microbiome changes (sucralose), and long-term metabolic outcomes may influence future guidelines. Reducing dependence on intense sweetness — artificial or natural — is increasingly recommended.",
    riskLevel: "high",
    commonIn: "Diet sodas, sugar-free products, protein bars, and tabletop sweeteners.",
    sensitiveTip: "If diet products cause digestive issues, try gradually reducing sweetener intake.",
  }),
  profile({
    name: "Flavor enhancers (E621–631)",
    aliases: ["flavor enhancers (e621–631)", "msg"],
    whatItIs:
      "The E621–E631 range covers glutamate-based and nucleotide flavor enhancers used in European food labeling. E621 is monosodium glutamate (MSG), E627 is disodium guanylate, E631 is disodium inosinate, and E635 is the combination (I+G). These compounds intensify umami — the savory fifth taste — in soups, instant noodles, chips, and seasoning blends.\n\nThis E-number group is how EU labels identify the same flavor enhancers that U.S. products list as 'MSG,' 'yeast extract,' or 'hydrolyzed protein.' The functional purpose is identical: making savory processed foods taste richer and more satisfying.",
    healthEffects:
      "MSG (E621) can trigger headaches, flushing, chest tightness, and hives in sensitive individuals, though most people tolerate food-level amounts. Nucleotide enhancers (E627, E631) boost MSG's effect, enabling manufacturers to use less sodium while maintaining taste intensity.\n\nThe broader health concern is dietary: flavor-enhanced products are typically ultra-processed, high in sodium, and designed for maximum palatability. Regular consumption of instant noodles, flavored chips, and bouillon cubes contributes to high sodium intake — an established cardiovascular risk factor.",
    safetyStatus:
      "EFSA and the FDA both consider MSG (E621) safe at typical dietary levels, with an ADI of 30 mg per kg body weight expressed as free glutamic acid. E627 and E631 have separate ADI evaluations. Large systematic reviews support general population safety.\n\nIndividual sensitivity to glutamates is recognized clinically. EU labeling is more specific than U.S. labeling for this additive class, making it easier to identify exactly which enhancer is present.",
    riskLevel: "moderate",
    commonIn: "Instant noodles, chips, soups, and savory seasonings.",
  }),
];

const CATEGORY_FALLBACKS: Record<string, Omit<AdditiveProfile, "name" | "sources">> = {
  preservative: {
    whatItIs:
      "Food preservatives are additives that inhibit microbial growth, oxidation, or spoilage to extend shelf life. They range from well-studied compounds like sorbates to more controversial ones like BHA and nitrites. Their presence on a label indicates a product engineered for storage stability rather than fresh consumption.\n\nPreservatives are not inherently harmful at regulated levels, but they are never found in whole, unprocessed foods. A diet where most calories come from preserved products differs fundamentally from one built on fresh ingredients.",
    healthEffects:
      "Health impact varies dramatically by preservative type. Nitrites in processed meat are classified as carcinogenic by WHO. BHA is a possible human carcinogen per IARC. Sorbates have strong safety records. Sulfites trigger acute reactions in asthmatics.\n\nThe collective pattern matters: preservative-heavy diets tend to be ultra-processed, high in sodium, refined carbohydrates, and low in fiber and micronutrients — an eating pattern independently linked to obesity, cardiovascular disease, and cancer.",
    gutHealthNote: "Some individuals report digestive sensitivity to specific preservatives.",
    safetyStatus:
      "Most common preservatives are FDA GRAS at regulated levels with established acceptable daily intakes. EFSA evaluates preservatives individually under E-number categories. Long-term combined exposure from multiple preservatives in one diet is less studied than individual additive safety.\n\nChoosing fresh or frozen whole foods over shelf-stable packaged products is the most effective way to reduce preservative exposure across the board.",
    riskLevel: "moderate",
    commonIn: "Packaged snacks, beverages, cured meats, and shelf-stable foods.",
    sensitiveTip: "Choosing fresh or minimally processed foods naturally reduces preservative exposure.",
  },
  emulsifier: {
    whatItIs:
      "Emulsifiers are additives that help mix oil and water — two substances that normally separate — creating smooth, stable textures in products like ice cream, bread, plant milks, and sauces. They are essential to modern food manufacturing but absent from traditional home cooking.\n\nCommon emulsifiers include lecithin, mono- and diglycerides, polysorbates, and carrageenan. Each has a different safety profile, but they frequently appear together in the same ultra-processed product.",
    healthEffects:
      "Groundbreaking research since 2015 has linked synthetic emulsifiers (particularly polysorbate 80 and carboxymethylcellulose) to low-grade intestinal inflammation, metabolic changes, and gut barrier disruption in animal models. Human epidemiological data is still emerging.\n\nThe cumulative exposure concern is significant: a single meal of processed foods may contain three or four different emulsifiers, each approved individually but rarely studied in combination.",
    gutHealthNote: "Animal studies suggest possible changes to gut microbiota and mucus layer integrity.",
    safetyStatus:
      "Most food emulsifiers are FDA GRAS with decades of approval history. EFSA has established ADIs for major emulsifier categories. However, much of the safety data predates microbiome science.\n\nRegulatory reviews are slowly incorporating newer research. Consumers can reduce emulsifier intake by choosing products with shorter ingredient lists and fewer processed components.",
    riskLevel: "moderate",
    commonIn: "Ice cream, bread, plant milks, sauces, and processed snacks.",
    sensitiveTip: "Try products with shorter ingredient lists and fewer emulsifiers.",
  },
  color: {
    whatItIs:
      "Food color additives are dyes or pigments added to make products more visually appealing. They range from petroleum-derived synthetic FD&C dyes to natural colors like beet juice, turmeric, and annatto. Their sole purpose is cosmetic — they do not improve nutrition, safety, or flavor.\n\nBrightly colored processed foods — especially those marketed to children — are among the most dye-intensive products in the grocery store.",
    healthEffects:
      "Synthetic food dyes have been linked to hyperactivity and attention problems in children in multiple clinical trials. Allergic reactions including hives and asthma exacerbation are documented for several dyes. Some are classified as possibly carcinogenic.\n\nArtificial colors are a reliable marker of ultra-processed food categories that are independently associated with poor health outcomes. Eliminating dyed products often means eliminating the least nutritious items in the store.",
    safetyStatus:
      "The FDA certifies synthetic dyes individually as safe at current use levels. The EU takes a more precautionary approach, requiring warning labels on six dyes linked to behavioral effects in children. Regulatory philosophies differ significantly between markets.\n\nNatural color alternatives are increasingly available and often indicate a more health-conscious product formulation.",
    riskLevel: "high",
    commonIn: "Candy, cereals, beverages, and children's snacks.",
    sensitiveTip: "Look for products using natural color sources like beet or turmeric.",
  },
  sweetener: {
    whatItIs:
      "Non-sugar sweeteners include artificial sweeteners (aspartame, sucralose, Ace-K), sugar alcohols (erythritol, xylitol, sorbitol), and intense natural sweeteners (stevia, monk fruit). They are added to reduce calories while maintaining sweetness in diet products, sugar-free snacks, and reduced-sugar formulations.\n\nEach sweetener class has a distinct chemical structure and metabolic fate, but all share the goal of delivering sweet taste without sugar's caloric cost.",
    healthEffects:
      "Despite the calorie-free promise, sweeteners may not protect metabolic health. Artificial sweeteners have been linked to altered glucose tolerance, increased sweet cravings, and possible cardiovascular effects (notably erythritol). High-fructose corn syrup and maltodextrin, while not calorie-free, are included in sweetener categories and carry strong metabolic disease associations.\n\nThe broader concern is that sweetener-heavy diets maintain dependence on intense sweetness, making whole foods taste bland by comparison and potentially undermining long-term dietary quality.",
    gutHealthNote: "Sugar alcohols and artificial sweeteners can cause bloating or microbiome shifts.",
    safetyStatus:
      "Regulatory status varies by sweetener. Most artificial sweeteners are FDA-approved with established ADIs. The 2023 IARC classification of aspartame as possibly carcinogenic renewed debate. Erythritol cardiovascular findings are under active investigation.\n\nWHO recently recommended against using non-sugar sweeteners for weight control, citing lack of long-term benefit. Reducing overall sweetener dependence — artificial or natural — is increasingly recommended by public health authorities.",
    riskLevel: "moderate",
    commonIn: "Diet beverages, sugar-free products, protein bars, and candies.",
  },
  flavor_enhancer: {
    whatItIs:
      "Flavor enhancers are additives that intensify or modify taste without providing flavor of their own. The most common are glutamate-based compounds (MSG, yeast extract, hydrolyzed protein) and nucleotide enhancers (I+G). They are used to make savory processed foods taste richer and more satisfying at lower ingredient cost.\n\nFlavor enhancement is a cornerstone of ultra-processed food engineering — it allows manufacturers to create intense taste experiences from inexpensive base ingredients.",
    healthEffects:
      "The primary health concern with flavor enhancers is behavioral and dietary: they make processed foods hyper-palatable, encouraging overconsumption of products that are typically high in sodium, refined carbohydrates, and other additives. MSG and related glutamates can trigger headaches, flushing, and chest tightness in sensitive individuals.\n\nFlavor-enhanced products are rarely nutritious whole foods. Their presence on a label is a strong signal that taste has been engineered in a factory rather than developed through quality ingredients.",
    safetyStatus:
      "MSG, yeast extract, hydrolyzed proteins, and I+G are all FDA GRAS. EFSA and JECFA have established acceptable daily intakes for glutamates. Large systematic reviews generally support safety at typical food levels for the general population.\n\nMSG sensitivity is clinically recognized even if not universally experienced. People who suspect reactions should eliminate savory processed foods and restaurant meals for two weeks as a trial.",
    riskLevel: "moderate",
    commonIn: "Soups, snacks, frozen meals, and restaurant-style packaged foods.",
  },
  stabilizer: {
    whatItIs:
      "Stabilizers and thickeners are additives that maintain texture, prevent separation, and improve mouthfeel in processed foods. They include gums (xanthan, guar, locust bean), modified starches, gelatin, pectin, and agar. Many are derived from natural sources but used at industrial concentrations not found in home cooking.\n\nStabilizers make products like plant milks, ice cream, sauces, and gluten-free baked goods possible at commercial scale. Without them, many modern product categories would not exist in their current form.",
    healthEffects:
      "Most individual stabilizers have long safety records and are not associated with cancer, metabolic disease, or acute toxicity at food levels. The main concerns are digestive tolerance (bloating from gum combinations) and the indirect signal that a product is ultra-processed.\n\nSome stabilizers — particularly carrageenan and carboxymethylcellulose — have drawn research attention for gut barrier effects, though others like xanthan gum and lecithin are considered very safe.",
    gutHealthNote: "Some gums and thickeners may cause bloating in larger amounts or combinations.",
    safetyStatus:
      "The vast majority of food stabilizers are FDA GRAS with established acceptable daily intakes. EFSA evaluates gums and thickeners individually under E-number categories. Safety profiles vary significantly between specific stabilizers.\n\nPeople with IBS or sensitive digestion may want to limit products with long gum lists on the label. Choosing simpler-formulation products reduces stabilizer exposure.",
    riskLevel: "low",
    commonIn: "Ice cream, plant milks, sauces, and gluten-free products.",
  },
  other: {
    whatItIs:
      "This additive falls outside common preservative, emulsifier, color, and sweetener categories but is still a regulated food additive used for functional purposes in processing — such as acidity regulation, anti-caking, or texture modification.\n\nIts presence indicates the product has been industrially formulated rather than prepared from whole ingredients. The specific health profile depends on which additive is involved.",
    healthEffects:
      "Without a specific additive identification, general principles apply: ultra-processed foods with multiple additives may carry cumulative health risks that individual safety evaluations do not capture. The NOVA classification system rates foods by processing level, and additive-containing products consistently score as ultra-processed.\n\nDiets where ultra-processed foods provide the majority of calories are associated with higher all-cause mortality, cardiovascular disease, obesity, and cancer in large cohort studies — independent of any single additive.",
    gutHealthNote: "High additive loads can collectively affect digestion and microbiome balance.",
    safetyStatus:
      "Individual additives are evaluated by FDA and EFSA with acceptable daily intake limits. Combined effects of additive mixtures consumed together in ultra-processed meals are significantly less studied.\n\nPrioritizing whole and minimally processed foods remains the most evidence-backed approach to reducing unknown additive exposure.",
    riskLevel: "moderate",
    commonIn: "Packaged and processed foods across many categories.",
    sensitiveTip: "Prioritizing whole foods is the simplest way to reduce unknown additive exposure.",
  },
};

const CATEGORY_LABEL_TO_KEY: Record<string, keyof typeof CATEGORY_FALLBACKS> = {
  preservative: "preservative",
  emulsifier: "emulsifier",
  color: "color",
  sweetener: "sweetener",
  "flavor enhancer": "flavor_enhancer",
  stabilizer: "stabilizer",
  other: "other",
};

function normalizeKey(name: string): string {
  return name.trim().toLowerCase();
}

const profileIndex = new Map<string, AdditiveProfile>();
for (const p of PROFILES) {
  profileIndex.set(normalizeKey(p.name), p);
  for (const alias of p.aliases ?? []) {
    profileIndex.set(normalizeKey(alias), p);
  }
}

/** Canonical profile names in source order (for Discover grid iteration). */
export function getAllAdditiveProfileNames(): string[] {
  return PROFILES.map((p) => p.name);
}

export function lookupAdditiveProfile(name: string): AdditiveProfile | null {
  const found = profileIndex.get(normalizeKey(name));
  return found ? { ...found, name } : null;
}

export function getAdditiveProfile(name: string, category?: string): AdditiveProfile {
  const key = normalizeKey(name);
  const found = profileIndex.get(key);
  if (found) {
    return { ...found, name };
  }

  const categoryKey =
    CATEGORY_LABEL_TO_KEY[category?.toLowerCase() ?? ""] ?? "other";
  const fallback = CATEGORY_FALLBACKS[categoryKey];

  return {
    name,
    ...fallback,
    sources: [
      { label: "FDA Food Additive Status", url: FDA_ADDITIVES },
      { label: "EFSA Food Additives", url: EFSA_ADDITIVES },
    ],
  };
}

export function getRiskLevelLabel(level: AdditiveRiskLevel): string {
  switch (level) {
    case "high":
      return "High concern";
    case "moderate":
      return "Moderate concern";
    case "low":
      return "Low concern";
  }
}
