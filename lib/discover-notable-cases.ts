export type DiscoverNotableCaseCategory =
  | "outbreak"
  | "lawsuit"
  | "settlement"
  | "regulatory"
  | "investigation";

export type DiscoverNotableCaseStatus = "ongoing" | "resolved" | "settled";

export type DiscoverNotableCase = {
  id: string;
  entityId: string;
  title: string;
  summary: string;
  year: string;
  category: DiscoverNotableCaseCategory;
  status: DiscoverNotableCaseStatus;
  sourceLabel: string;
  sourceUrl: string;
  whatItMeans: string;
};

const NOTABLE_CASES: DiscoverNotableCase[] = [
  {
    id: "chipotle-ecoli-2015",
    entityId: "chipotle",
    title: "Multi-state E. coli outbreaks (2015)",
    summary:
      "CDC and state health departments linked multiple E. coli O26 outbreaks to Chipotle restaurants across several states in late 2015, prompting temporary closures and menu safety overhauls.",
    year: "2015",
    category: "outbreak",
    status: "resolved",
    sourceLabel: "CDC",
    sourceUrl: "https://www.cdc.gov/ecoli/2015/o26-11-15/index.html",
    whatItMeans:
      "Foodborne illness outbreaks at restaurants are usually tied to specific ingredients or suppliers, not every menu item. Outbreak investigations help identify what went wrong so practices can change.",
  },
  {
    id: "chipotle-doj-settlement-2020",
    entityId: "chipotle",
    title: "DOJ food-safety settlement (2020)",
    summary:
      "Chipotle agreed to pay a $25 million criminal fine and enhance food-safety programs after federal prosecutors cited the company’s role in foodborne illness cases linked to adulterated food served to customers.",
    year: "2020",
    category: "settlement",
    status: "settled",
    sourceLabel: "U.S. Department of Justice",
    sourceUrl:
      "https://www.justice.gov/usao-cdca/pr/chipotle-agrees-pay-25-million-fine-adulterated-food-sickening-customers",
    whatItMeans:
      "A settlement is not a finding of guilt on every allegation, but it reflects serious regulatory concern about how food safety was managed at the time.",
  },
  {
    id: "starbucks-allergen-2023",
    entityId: "starbucks",
    title: "Undeclared allergen recalls (packaged items)",
    summary:
      "FDA enforcement records have listed Starbucks-branded packaged foods for undeclared allergens such as milk or nuts. These recalls affect specific retail SKUs, not every drink made in-store.",
    year: "2023",
    category: "regulatory",
    status: "resolved",
    sourceLabel: "FDA",
    sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    whatItMeans:
      "Packaged Starbucks products sold in grocery stores follow different labeling rules than custom drinks at the counter. Always check labels if you have allergies.",
  },
  {
    id: "starbucks-labor-settlement-2022",
    entityId: "starbucks",
    title: "New York labor-practices settlement (2022)",
    summary:
      "Starbucks agreed to pay $20 million to resolve a New York Attorney General investigation into alleged labor-law violations affecting store employees, including scheduling and sick-leave practices.",
    year: "2022",
    category: "settlement",
    status: "settled",
    sourceLabel: "New York Attorney General",
    sourceUrl:
      "https://ag.ny.gov/press-release/2022/attorney-general-james-secures-20-million-starbucks-illegal-labor-practices",
    whatItMeans:
      "Labor settlements address workplace practices, not food ingredients. They are included here because consumers often want a fuller picture of brand accountability.",
  },
  {
    id: "chickfila-antibiotics-pledge",
    entityId: "chick-fil-a",
    title: "No antibiotics ever chicken standard",
    summary:
      "Chick-fil-A publicly committed to serving chicken raised without antibiotics, a policy shift widely reported in food-industry and business press as consumer demand for cleaner sourcing grew.",
    year: "2019",
    category: "regulatory",
    status: "resolved",
    sourceLabel: "Chick-fil-A Press",
    sourceUrl:
      "https://www.chick-fil-a.com/press-room/2019/chick-fil-a-announces-no-antibiotics-ever-commitment",
    whatItMeans:
      "Corporate sourcing pledges affect what goes into your meal, but implementation can vary by supplier and region. Scan packaged retail items separately for additives.",
  },
  {
    id: "chickfila-sauce-recall",
    entityId: "chick-fil-a",
    title: "Retail sauce recall (undeclared allergen)",
    summary:
      "FDA records have included Chick-fil-A retail sauces recalled for undeclared allergens. These actions apply to bottled grocery products, not sauce packets served in restaurants.",
    year: "2024",
    category: "regulatory",
    status: "resolved",
    sourceLabel: "FDA",
    sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    whatItMeans:
      "A recall on a bottled retail sauce does not mean every in-store condiment is affected. Match lot codes on the package when FDA publishes them.",
  },
  {
    id: "dunkin-nut-allergen",
    entityId: "dunkin",
    title: "Retail donut and bakery allergen recalls",
    summary:
      "Packaged Dunkin’ retail items sold outside stores have appeared in FDA enforcement reports for undeclared tree nuts, soy, or other allergens.",
    year: "2023",
    category: "regulatory",
    status: "resolved",
    sourceLabel: "FDA",
    sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    whatItMeans:
      "Grocery-aisle Dunkin’ products are manufactured separately from fresh donuts at the counter. If you have allergies, treat them as distinct products.",
  },
  {
    id: "dunkin-spyware-settlement",
    entityId: "dunkin",
    title: "Data-security class settlement (2022)",
    summary:
      "Dunkin’ Brands agreed to pay $1.25 million and improve security practices to settle a New York lawsuit over a reported data breach affecting DD Perks accounts.",
    year: "2022",
    category: "settlement",
    status: "settled",
    sourceLabel: "New York Attorney General",
    sourceUrl:
      "https://ag.ny.gov/press-release/2022/attorney-general-james-secures-125-million-dunkin-stop-hacking-attempts-customer",
    whatItMeans:
      "This case concerns customer data security, not food safety. It is listed for transparency about corporate accountability beyond the menu.",
  },
  {
    id: "trader-joes-recalls",
    entityId: "trader-joes",
    title: "Recurring private-label FDA recalls",
    summary:
      "Trader Joe’s private-label foods have been subject to multiple FDA recalls in recent years, often for undeclared allergens or possible contamination in specific lots of frozen, prepared, or snack items.",
    year: "2024",
    category: "regulatory",
    status: "ongoing",
    sourceLabel: "FDA",
    sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    whatItMeans:
      "Private-label products can be recalled just like national brands. Scan barcodes in Gutsy and check lot codes when FDA lists affected batches.",
  },
  {
    id: "trader-joes-prop65",
    entityId: "trader-joes",
    title: "Prop 65 lead-in-chocolate settlement (2022)",
    summary:
      "Trader Joe’s agreed to reformulate or provide warnings on certain dark-chocolate products after a California Prop 65 notice alleged lead and cadmium levels required disclosure.",
    year: "2022",
    category: "settlement",
    status: "settled",
    sourceLabel: "California Attorney General",
    sourceUrl:
      "https://oag.ca.gov/news/press-releases/attorney-general-bonta-announces-settlement-trader-joes-over-alleged-failure-warn",
    whatItMeans:
      "Prop 65 settlements focus on California warning requirements for certain chemicals. They do not mean every chocolate bar is unsafe, but they highlight heavy-metal scrutiny in cocoa products.",
  },
  {
    id: "costco-kirkland-recalls",
    entityId: "costco",
    title: "Kirkland Signature recall history",
    summary:
      "Costco and its Kirkland Signature line appear regularly in FDA enforcement data for recalls of frozen fruit, prepared foods, and supplements — often tied to specific suppliers and lot codes.",
    year: "2024",
    category: "regulatory",
    status: "ongoing",
    sourceLabel: "FDA",
    sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    whatItMeans:
      "Warehouse-size packaging does not reduce recall risk. Bulk buyers should still verify lot numbers when FDA publishes affected codes.",
  },
  {
    id: "costco-opioids-settlement",
    entityId: "costco",
    title: "Pharmacy opioid monitoring settlement (2022)",
    summary:
      "Costco agreed to a $7.75 million settlement with the DEA over alleged recordkeeping failures at pharmacy counters related to controlled-substance dispensing.",
    year: "2022",
    category: "settlement",
    status: "settled",
    sourceLabel: "U.S. Department of Justice",
    sourceUrl:
      "https://www.justice.gov/usao-wdwa/pr/costco-wholesale-corporation-agrees-pay-775-million-resolve-alleged-violations-controlled",
    whatItMeans:
      "This settlement concerns pharmacy operations, not Kirkland food items. It is included because Costco profiles often mix grocery and pharmacy under one brand.",
  },
  {
    id: "whole-foods-recalls",
    entityId: "whole-foods",
    title: "365 and prepared-foods recalls",
    summary:
      "Whole Foods and its 365 private label have been named in FDA recalls for undeclared allergens, listeria concerns in prepared foods, and supplier-linked contamination in specific lots.",
    year: "2024",
    category: "regulatory",
    status: "ongoing",
    sourceLabel: "FDA",
    sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    whatItMeans:
      "“Organic” or “natural” labels do not exempt products from recalls. Prepared foods and store brands still need lot-level checks.",
  },
  {
    id: "whole-foods-overcharging",
    entityId: "whole-foods",
    title: "New York overcharging settlement (2018)",
    summary:
      "Whole Foods paid $500,000 to settle New York City allegations that some stores overcharged customers on pre-packaged foods due to inaccurate weights on labels.",
    year: "2018",
    category: "settlement",
    status: "settled",
    sourceLabel: "NYC Department of Consumer Affairs",
    sourceUrl:
      "https://www.nyc.gov/site/dca/about/whole-foods-market-settlement.page",
    whatItMeans:
      "Pricing settlements are about labeling accuracy at the register, not ingredient safety. They still reflect oversight of how store-packaged foods are sold.",
  },
  {
    id: "target-good-gather-recalls",
    entityId: "target",
    title: "Good & Gather allergen recalls",
    summary:
      "Target’s Good & Gather and other private-label foods have been listed in FDA recalls for undeclared milk, soy, wheat, or other allergens in specific SKUs sold nationwide.",
    year: "2024",
    category: "regulatory",
    status: "ongoing",
    sourceLabel: "FDA",
    sourceUrl: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    whatItMeans:
      "Store brands sold at Target follow the same FDA recall process as national labels. Scan barcodes to see ingredient and recall context for your package.",
  },
  {
    id: "target-data-breach",
    entityId: "target",
    title: "Consumer data breach settlement (2017)",
    summary:
      "Target paid $18.5 million to settle state investigations into its 2013 payment-card data breach, one of the largest retail cybersecurity incidents of the decade.",
    year: "2017",
    category: "settlement",
    status: "settled",
    sourceLabel: "State Attorneys General",
    sourceUrl: "https://www.ncdoj.gov/News-and-Alerts/News-Releases-and-Advisories/2017/Multistate-18-5-Million-Settlement-with-Target-Corporation.aspx",
    whatItMeans:
      "This case is about payment data security, not food ingredients. It appears here for a fuller accountability picture of the retailer.",
  },
];

const CASES_BY_ID = new Map(NOTABLE_CASES.map((c) => [c.id, c]));

export function getNotableCasesForEntity(entityId: string): DiscoverNotableCase[] {
  return NOTABLE_CASES.filter((c) => c.entityId === entityId);
}

export function getNotableCaseById(caseId: string): DiscoverNotableCase | undefined {
  return CASES_BY_ID.get(caseId);
}

export function getCategoryLabel(category: DiscoverNotableCaseCategory): string {
  switch (category) {
    case "outbreak":
      return "Outbreak";
    case "lawsuit":
      return "Lawsuit";
    case "settlement":
      return "Settlement";
    case "regulatory":
      return "Regulatory";
    case "investigation":
      return "Investigation";
  }
}
