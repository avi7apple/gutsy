/**
 * Who owns a brand, for the "Owned by …" line on the scan card. No AI: the AI's
 * answer was an unchecked guess. A brand not listed here shows no owner line.
 *
 * Only long-standing ownerships are listed. Brands mid-sale or recently sold
 * (Kellogg's / Kellanova, WK Kellogg, Tropicana, Yoplait US, Horizon Organic,
 * Ben & Jerry's, Nestlé's US waters, Sabra, Green Giant…) and bare words other
 * brands share ("Simply", "One", "Core", "Extra") are left out on purpose.
 * Kraft Heinz announced a split into two companies: update its brands when that
 * closes. Last checked
 * 2026-11. When a deal closes, update the entry or remove it.
 */

const OWNERS: Record<string, string[]> = {
  PepsiCo: [
    "frito-lay", "frito lay", "doritos", "lay's", "lays", "cheetos", "fritos", "tostitos", "ruffles", "sunchips",
    "sun chips", "smartfood", "rold gold", "funyuns", "quaker", "gatorade", "pepsi", "mountain dew", "mug",
    "rice-a-roni", "pearl milling company", "bubly", "propel", "stacy's", "popcorners", "cap'n crunch", 
    "siete", "muscle milk", 
  ],
  "The Coca-Cola Company": [
    "coca-cola", "coca cola", "coke", "sprite", "fanta", "dasani", "smartwater", "vitaminwater", "minute maid",
    "powerade", "fairlife", "topo chico", "gold peak", "simply orange", "bodyarmor",
  ],
  "Keurig Dr Pepper": [
    "dr pepper", "7up", "7 up", "canada dry", "snapple", "a&w", "sunkist", "mott's", "motts", "hawaiian punch",
    "bai", "squirt", "clamato", "green mountain coffee", 
  ],
  "Mondelēz International": [
    "oreo", "chips ahoy", "chips ahoy!", "ritz", "triscuit", "wheat thins", "nabisco", "belvita", "cadbury",
    "toblerone", "sour patch kids", "swedish fish", "trident", "halls", "honey maid", "nutter butter",
    "teddy grahams", "clif", "clif bar", "tate's bake shop", "milka", "good thins", "newtons",
  ],
  "The Kraft Heinz Company": [
    "kraft", "heinz", "oscar mayer", "philadelphia", "velveeta", "jell-o", "jello", "kool-aid", "capri sun",
    "lunchables", "ore-ida", "maxwell house", "grey poupon", "classico", "jet-puffed", "claussen",
    "primal kitchen", "bagel bites", "lea & perrins", "kraft heinz",
  ],
  "General Mills": [
    "cheerios", "lucky charms", "cinnamon toast crunch", "wheaties", "chex", "trix", "kix", "cocoa puffs",
    "golden grahams", "nature valley", "fiber one", "betty crocker", "pillsbury", "totino's", "totinos",
    "old el paso", "annie's", "annies", "progresso", "larabar", "bisquick", "gold medal", "muir glen",
    "cascadian farm", "general mills", "bugles", "gushers", "fruit by the foot", "fruit roll-ups",
  ],
  "Conagra Brands": [
    "birds eye", "healthy choice", "marie callender's", "banquet", "slim jim", "orville redenbacher's",
    "act ii", "duncan hines", "hunt's", "hunts", "chef boyardee", "reddi-wip", "pam", "vlasic",
    "hebrew national", "snack pack", "swiss miss", "angie's", "boomchickapop", "gardein",
    "conagra",
  ],
  "The Campbell's Company": [
    "campbell's", "campbells", "pepperidge farm", "goldfish", "milano", "v8", "prego", "pace", "swanson",
    "snyder's of hanover", "snyder's", "lance", "cape cod", "kettle brand", "late july", "pop secret", "rao's", "rao's homemade",
    "michael angelo's", "pacific foods", "chunky",
  ],
  "The Hershey Company": [
    "hershey's", "hersheys", "hershey", "reese's", "reeses", "jolly rancher", "twizzlers", "ice breakers",
    "skinnypop", "skinny pop", "dot's", "dots homestyle pretzels", "pirate's booty", "almond joy", "heath",
    "brookside", "whoppers", "payday", 
  ],
  Mars: [
    "m&m's", "m&ms", "snickers", "twix", "skittles", "starburst", "milky way", "3 musketeers", "dove chocolate",
    "ben's original", "combos", "orbit", "doublemint", "juicy fruit", "kind", "nature's bakery",
    "altoids", "life savers", "lifesavers", "mars", "seeds of change",
  ],
  "Nestlé": [
    "nescafe", "nescafé", "coffee mate", "coffee-mate", "nesquik", "stouffer's", "lean cuisine", "digiorno",
    "hot pockets", "toll house", "gerber", "perrier", "s.pellegrino", "san pellegrino", 
    "natural bliss", "carnation", "nestle", "nestlé",
  ],
  "Hormel Foods": [
    "hormel", "spam", "skippy", "planters", "jennie-o", "applegate", "justin's", "wholly guacamole",
    "dinty moore", "corn nuts",
  ],
  "Tyson Foods": ["tyson", "jimmy dean", "hillshire farm", "ball park", "state fair", "aidells"],
  "The J.M. Smucker Co.": [
    "smucker's", "smuckers", "jif", "folgers", "uncrustables", "hostess", "twinkies", "cafe bustelo",
    "café bustelo", "voortman",
  ],
  "Post Holdings": [
    "post", "honey bunches of oats", "pebbles", "fruity pebbles", "grape-nuts", "great grains", "malt-o-meal",
    "peter pan", "bob evans",
  ],
  Danone: [
    "dannon", "oikos", "activia", "silk", "so delicious", "international delight", "evian", "light + fit",
    "two good", "danone", "happy family organics", "stok",
  ],
  Lactalis: [
    "stonyfield", "siggi's", "siggis", "president", "président", "galbani", "breakstone's", "knudsen",
    "cracker barrel",
  ],
  Ferrero: [
    "nutella", "ferrero rocher", "ferrero", "kinder", "tic tac", "butterfinger", "baby ruth", "keebler",
    "famous amos", "mother's", "fannie may", "blue bunny", 
  ],
  "Flowers Foods": ["nature's own", "dave's killer bread", "wonder", "canyon bakehouse", "simple mills"],
  "Grupo Bimbo": [
    "thomas'", "entenmann's", "arnold", "oroweat", "brownberry", "sara lee", "bimbo", "marinela",
    "ball park buns",
  ],
  "Utz Brands": ["utz", "zapp's", "boulder canyon", "on the border", "golden flake", ],
  "The Simply Good Foods Company": ["quest", "atkins", "owyn"],
  "McCormick & Company": ["mccormick", "french's", "frank's redhot", "cholula", "lawry's", "old bay"],
  "Lamb Weston": ["lamb weston", "alexia", "grown in idaho"],
};

/** "Ben's Original®" → "ben's original" */
function key(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[®™©]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

let index: Map<string, string> | null = null;
function load(): Map<string, string> {
  if (index) return index;
  index = new Map();
  for (const [owner, brands] of Object.entries(OWNERS)) {
    for (const b of brands) index.set(key(b), owner);
  }
  return index;
}

/**
 * The parent company for a product's brand field ("Doritos, Frito-Lay"), or
 * undefined when no listed brand matches. Never returns the brand itself.
 */
export function lookupParentCompany(brandField: string | undefined): string | undefined {
  if (!brandField?.trim()) return undefined;
  const idx = load();
  for (const part of brandField.split(/[,;/]/)) {
    const k = key(part);
    const owner = idx.get(k) ?? idx.get(k.replace(/^the /, ""));
    if (owner && key(owner) !== k) return owner;
  }
  return undefined;
}
