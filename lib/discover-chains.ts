export type DiscoverChainGuideItem = {
  label: string;
  detail: string;
};

export type DiscoverChainGuide = {
  id: string;
  name: string;
  subtitle: string;
  /** Short profile blurb for the chain detail page */
  about?: string;
  orderThis: DiscoverChainGuideItem[];
  limitOrSkip: DiscoverChainGuideItem[];
  featured?: boolean;
  accentColor?: string;
  /** Open Food Facts search terms for packaged brand products */
  searchTerms: string[];
  /** Validated UPC fallbacks when live search returns nothing */
  seedBarcodes: string[];
};

export const DISCOVER_CHAINS: DiscoverChainGuide[] = [
  {
    id: "chipotle",
    name: "Chipotle",
    subtitle: "Build a bowl with cleaner protein and fewer additives",
    about:
      "Fast-casual Mexican chain built around customizable bowls and burritos. In-store ingredients vary by location — scan packaged retail items separately.",
    featured: true,
    accentColor: "#A81612",
    searchTerms: ["Chipotle"],
    seedBarcodes: [],
    orderThis: [
      {
        label: "Chicken or steak bowl",
        detail: "Skip the tortilla and load up on lettuce, fajita veggies, and salsa.",
      },
      {
        label: "Brown rice or lettuce base",
        detail: "Both are simple whole ingredients without extra emulsifiers.",
      },
      {
        label: "Fresh tomato salsa",
        detail: "Short ingredient list — tomatoes, onion, cilantro, lime, salt.",
      },
      {
        label: "Guacamole",
        detail: "Just avocado, lime, cilantro, salt, and onion.",
      },
    ],
    limitOrSkip: [
      { label: "Flour tortilla", detail: "Often contains preservatives and dough conditioners." },
      { label: "Queso", detail: "Processed cheese sauce with multiple additives." },
      { label: "Sour cream", detail: "Check if you are sensitive to thickeners or stabilizers." },
      { label: "Chips", detail: "Fried in refined oils — fine occasionally, not daily." },
    ],
  },
  {
    id: "starbucks",
    name: "Starbucks",
    subtitle: "Coffee and packaged picks with fewer hidden additives",
    about:
      "Coffeehouse chain with in-store drinks and a growing line of packaged retail products sold in grocery stores.",
    featured: true,
    accentColor: "#00704A",
    searchTerms: ["Starbucks", "Starbucks Frappuccino"],
    seedBarcodes: ["012000161155", "052000338010", "082700200123"],
    orderThis: [
      { label: "Cold brew or americano", detail: "No added syrups — just coffee and water." },
      { label: "Oat milk (unsweetened)", detail: "Ask for the plain version without vanilla syrup." },
      { label: "Egg bites", detail: "Higher protein, fewer refined carbs than most pastries." },
      { label: "Banana or nuts", detail: "Whole-food snacks when available." },
    ],
    limitOrSkip: [
      { label: "Flavored lattes", detail: "Syrups add sugar and artificial flavors." },
      { label: "Frappuccinos", detail: "High sugar, emulsifiers, and artificial colors in some varieties." },
      { label: "Pastries", detail: "Often contain TBHQ, artificial colors, and HFCS." },
      { label: "Whipped cream", detail: "Contains carrageenan and added sugar in many locations." },
    ],
  },
  {
    id: "subway",
    name: "Subway",
    subtitle: "Build-your-own sandwiches with simpler toppings",
    featured: false,
    accentColor: "#009743",
    searchTerms: ["Subway"],
    seedBarcodes: ["021000241011"],
    orderThis: [
      { label: "Rotisserie chicken salad", detail: "Skip heavy sauces and opt for oil and vinegar." },
      { label: "Veggie stack", detail: "Load up on vegetables for fiber and micronutrients." },
    ],
    limitOrSkip: [
      { label: "Processed meats", detail: "Deli meats often contain nitrates and phosphates." },
      { label: "Sweet sauces", detail: "Honey mustard and sweet onion can add hidden sugar." },
    ],
  },
  {
    id: "chick-fil-a",
    name: "Chick-fil-A",
    subtitle: "Grilled options and simpler sides",
    about:
      "Chicken-focused quick-service chain known for grilled options and retail sauces sold in grocery stores.",
    featured: true,
    accentColor: "#E51636",
    searchTerms: ["Chick-fil-A", "Chick fil A"],
    seedBarcodes: ["071610000017", "071610000024"],
    orderThis: [
      { label: "Grilled chicken sandwich", detail: "Lower in refined carbs than breaded options." },
      { label: "Side salad", detail: "Adds fiber without fried sides." },
    ],
    limitOrSkip: [
      { label: "Fried chicken", detail: "Fried in refined oils — occasional treat only." },
      { label: "Sauces", detail: "Many contain added sugar and preservatives." },
    ],
  },
  {
    id: "mcdonalds",
    name: "McDonald's",
    subtitle: "Lighter menu picks when eating on the go",
    featured: false,
    accentColor: "#FFC72C",
    searchTerms: ["McDonald's", "McDonalds"],
    seedBarcodes: ["0078742040370", "0078742000010"],
    orderThis: [
      { label: "Apple slices", detail: "Whole fruit side instead of fries." },
      { label: "Grilled chicken wrap", detail: "Better than breaded nuggets for everyday meals." },
    ],
    limitOrSkip: [
      { label: "Fries", detail: "Fried in refined oils with high sodium." },
      { label: "Sugary drinks", detail: "Sodas and sweet tea spike blood sugar." },
    ],
  },
  {
    id: "wendys",
    name: "Wendy's",
    subtitle: "Salads and grilled picks at the drive-through",
    featured: false,
    accentColor: "#E2203D",
    searchTerms: ["Wendy's", "Wendys"],
    seedBarcodes: [],
    orderThis: [
      { label: "Apple pecan salad", detail: "Greens and fruit without fried toppings." },
      { label: "Grilled chicken sandwich", detail: "Plain protein; skip heavy sauce." },
      { label: "Baked potato", detail: "Simple whole food side instead of fries." },
    ],
    limitOrSkip: [
      { label: "Baconator and doubles", detail: "High saturated fat and sodium." },
      { label: "Frosty", detail: "High sugar and emulsifiers." },
      { label: "Fries", detail: "Fried in refined oils." },
    ],
  },
  {
    id: "popeyes",
    name: "Popeyes",
    subtitle: "Blackened and grilled options when available",
    featured: false,
    accentColor: "#FF7C00",
    searchTerms: ["Popeyes"],
    seedBarcodes: [],
    orderThis: [
      { label: "Blackened chicken", detail: "Spiced without breading when on the menu." },
      { label: "Green beans side", detail: "Vegetable side over biscuits or fries." },
    ],
    limitOrSkip: [
      { label: "Fried chicken", detail: "Fried in refined oils — occasional only." },
      { label: "Biscuits", detail: "Refined flour and hydrogenated fats in many locations." },
      { label: "Cajun fries", detail: "High sodium and fried oil load." },
    ],
  },
  {
    id: "in-n-out",
    name: "In-N-Out",
    subtitle: "Simple menu, protein-style burgers",
    featured: false,
    accentColor: "#F7A800",
    searchTerms: ["In-N-Out", "In N Out"],
    seedBarcodes: [],
    orderThis: [
      { label: "Protein-style burger", detail: "Lettuce wrap instead of bun — fewer refined carbs." },
      { label: "Grilled cheese", detail: "Short ingredient list compared to combo meals." },
      { label: "Mustard and ketchup only", detail: "Skip spread for simpler fat profile." },
    ],
    limitOrSkip: [
      { label: "Animal Style fries", detail: "Extra sauce, cheese, and fried load." },
      { label: "Neapolitan shake", detail: "High sugar dairy dessert." },
      { label: "Double-double daily", detail: "High saturated fat for everyday eating." },
    ],
  },
  {
    id: "taco-bell",
    name: "Taco Bell",
    subtitle: "Power bowls and simpler tacos",
    featured: false,
    accentColor: "#702082",
    searchTerms: ["Taco Bell"],
    seedBarcodes: ["041800121003"],
    orderThis: [
      { label: "Power menu bowl", detail: "Skip shell, load lettuce, beans, and protein." },
      { label: "Crunchy taco fresco", detail: "Fresco style swaps cheese and sauce for pico." },
      { label: "Black beans", detail: "Fiber-rich side over refried beans." },
    ],
    limitOrSkip: [
      { label: "Cheesy gordita crunch", detail: "Heavy processed cheese and refined flour." },
      { label: "Freezes and Baja Blast", detail: "High sugar drinks." },
      { label: "Cinnamon twists", detail: "Refined flour and frying oil." },
    ],
  },
  {
    id: "five-guys",
    name: "Five Guys",
    subtitle: "Bunless burgers and fresh toppings",
    featured: false,
    accentColor: "#C8102E",
    searchTerms: ["Five Guys"],
    seedBarcodes: [],
    orderThis: [
      { label: "Bunless little burger", detail: "Lettuce wrap — skip the bun." },
      { label: "Extra veggies", detail: "Mushrooms, peppers, and onions add fiber." },
      { label: "Mustard and hot sauce", detail: "Lower additive load than special sauce." },
    ],
    limitOrSkip: [
      { label: "Large fry portion", detail: "Fried in peanut oil — large calorie load." },
      { label: "Milkshakes", detail: "High sugar and dairy fat." },
      { label: "Bacon cheeseburger combo", detail: "Heavy sodium and saturated fat." },
    ],
  },
  {
    id: "dominos",
    name: "Domino's",
    subtitle: "Thin crust and veggie-forward pies",
    featured: false,
    accentColor: "#006491",
    searchTerms: ["Domino's", "Dominos"],
    seedBarcodes: [],
    orderThis: [
      { label: "Thin crust veggie pizza", detail: "Less refined dough than pan or stuffed crust." },
      { label: "Salad side", detail: "Adds greens alongside a smaller pie." },
    ],
    limitOrSkip: [
      { label: "Stuffed crust", detail: "Extra refined flour and processed cheese." },
      { label: "Garlic parmesan wings", detail: "Breaded and sauced — high sodium." },
      { label: "Bread twists", detail: "Refined flour appetizer." },
    ],
  },
  {
    id: "pizza-hut",
    name: "Pizza Hut",
    subtitle: "Thin 'n Crispy and lighter toppings",
    featured: false,
    accentColor: "#EE3124",
    searchTerms: ["Pizza Hut"],
    seedBarcodes: [],
    orderThis: [
      { label: "Thin 'n Crispy pizza", detail: "Less dough than pan pizza." },
      { label: "Veggie lovers", detail: "More plants, less processed meat." },
    ],
    limitOrSkip: [
      { label: "Pan pizza", detail: "Thicker refined crust and more oil." },
      { label: "Stuffed crust", detail: "Extra cheese and dough." },
      { label: "Breadsticks", detail: "Refined flour and garlic butter." },
    ],
  },
  {
    id: "arbys",
    name: "Arby's",
    subtitle: "Roast beef without heavy sauces",
    featured: false,
    accentColor: "#C8102E",
    searchTerms: ["Arby's", "Arbys"],
    seedBarcodes: [],
    orderThis: [
      { label: "Classic roast beef", detail: "Plain sandwich — skip cheese and sauce." },
      { label: "Side salad", detail: "Greens instead of curly fries." },
    ],
    limitOrSkip: [
      { label: "Curly fries", detail: "Fried in refined oils." },
      { label: "Beef 'n Cheddar", detail: "Processed cheese sauce." },
      { label: "Jamocha shake", detail: "High sugar dessert drink." },
    ],
  },
  {
    id: "dunkin",
    name: "Dunkin'",
    subtitle: "Coffee and retail snacks to scan",
    about:
      "Coffee and donut chain with packaged retail items in grocery aisles alongside fresh in-store bakery products.",
    featured: true,
    accentColor: "#FF671F",
    searchTerms: ["Dunkin", "Dunkin Donuts"],
    seedBarcodes: ["088351087116", "049000028911"],
    orderThis: [
      { label: "Black coffee or cold brew", detail: "No added syrups or sweeteners." },
      { label: "Egg white wrap", detail: "Higher protein breakfast option." },
      { label: "Plain iced tea", detail: "Unsweetened when available." },
    ],
    limitOrSkip: [
      { label: "Flavored lattes", detail: "Syrups add sugar and artificial flavors." },
      { label: "Donuts and munchkins", detail: "Refined flour, sugar, and frying oils." },
      { label: "Frozen coffee drinks", detail: "High sugar and emulsifiers." },
    ],
  },
  {
    id: "burger-king",
    name: "Burger King",
    subtitle: "Whopper Jr and lighter sides",
    featured: false,
    accentColor: "#D62300",
    searchTerms: ["Burger King"],
    seedBarcodes: [],
    orderThis: [
      { label: "Whopper Jr", detail: "Smaller portion — skip mayo for simpler fat." },
      { label: "Side salad", detail: "Greens over onion rings or fries." },
      { label: "Unsweetened iced tea", detail: "Skip soda and sweet tea." },
    ],
    limitOrSkip: [
      { label: "Double and triple stacks", detail: "High saturated fat and sodium." },
      { label: "Onion rings", detail: "Breaded and fried." },
      { label: "Sugary sodas", detail: "Large sugar load with meals." },
    ],
  },
];
