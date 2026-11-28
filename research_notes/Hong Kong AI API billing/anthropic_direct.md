# Anthropic Claude API (direct, Claude Console / platform.claude.com): availability and billing for a Hong Kong-based developer

Research date: 2026-11-26. Official Anthropic pages were fetched directly unless noted. Some news sites (SCMP, Inside, technology.org) returned HTTP 403, so their content comes from search snippets or secondary summaries and is marked as such.

## Is Hong Kong a supported region, and what do Anthropic's terms say about use from unsupported regions (including the 2025 China-ownership rule)?

### Takeaway
No. Hong Kong (and mainland China and Macau) is not on Anthropic's Supported Regions list. Under the current policy (effective Nov 12, 2026), anyone physically located in Hong Kong, and any entity incorporated or headquartered there, is barred from using Claude products, the API included. The policy never names Hong Kong; it is covered by the rule "Any country or region not listed is unsupported". A Hong Kong-based developer therefore cannot officially use the Claude API directly, whatever card or bank account they pay with.

### Cited Findings
- The Supported Regions page lists no Hong Kong, China or Macau. Supported Asian entries include Japan, Singapore, South Korea, Taiwan, India, Malaysia, Philippines, Thailand and Vietnam. The page says "Any country or region not listed is unsupported." It is marked "Effective Nov 12, 2026" and links to a version history. — [Anthropic Supported Regions Policy](https://www.anthropic.com/supported-countries); same content at [anthropic.com/legal/supported-regions](https://www.anthropic.com/legal/supported-regions)
- The policy applies three tests: (1) "Use by persons while physically located in an unsupported region"; (2) "Use by entities incorporated or headquartered in an unsupported region", even if their staff sit in a supported region; (3) entities "majority-owned or controlled, directly or indirectly, by persons or entities in unsupported regions". The current page says "majority-owned", with no specific percentage. — [Anthropic Supported Regions Policy](https://www.anthropic.com/legal/supported-regions)
- The Sept 4, 2025 announcement "Updating restrictions of sales to unsupported regions" bars companies "more than 50% owned, directly or indirectly, by companies headquartered in unsupported regions". China is named as an example, citing national-security and data-sharing risks for companies under the control of authoritarian regions. The post does not mention Hong Kong. — [Anthropic news, Sep 4, 2025](https://www.anthropic.com/news/updating-restrictions-of-sales-to-unsupported-regions)
- On Oct 8, 2026 Anthropic published a Usage Policy update, effective Nov 12, 2026. It says last year's majority-ownership rule is now being "clarified" and restates the three tests (physical location, incorporation/HQ, majority ownership or control). It names no specific regions and does not mention Hong Kong or China. — [Anthropic news, 2026 Usage Policy update](https://www.anthropic.com/news/2026-usage-policy-update)
- The Usage Policy (effective Nov 12, 2026) has no country list of its own. Under "Do Not Abuse Our Platform" it prohibits providing access "in violation of our Supported Regions Policy". — [Anthropic Usage Policy](https://www.anthropic.com/legal/aup)
- The Commercial Terms (page metadata date Jun 17, 2025), which govern API/Console customers, require Customer and its Users to comply with the Supported Regions Policy (sections D.2(b) and M.9). A D.2 violation can lead to suspension (I.3.a). Section M.8 bars export of, or access to, the Services where U.S. or other applicable law prohibits it. Anthropic may suspend if providing the Services is unlawful, or terminate immediately with Notice (I.2.c). — [Anthropic Commercial Terms](https://www.anthropic.com/legal/commercial-terms)
- The help article "Where is the Claude API supported?" (dated Mar 16, 2026) says only that the API is supported in "a number of locations" and links to the supported-countries list. It does not mention Hong Kong. — [Claude Help Center 8116515](https://support.claude.com/en/articles/8116515-where-is-the-claude-api-supported)
- Secondary summary (not official): the Nov 12, 2026 policy puts Claude.ai, Claude Code, Cowork, the API, cloud platforms and authorized resellers under one country list. It adds "controlled" beside "majority-owned", drops the earlier "reserves the right" wording, and adds DR Congo, removing no country. It also says Anthropic may require identity verification (Persona, government photo ID plus selfie) during "routine platform integrity checks". — [enjoy.dev blog, Nov 12, 2026](https://enjoy.dev/blog/claude-supported-regions-november-12/), citing [Claude Help Center: identity verification](https://support.claude.com/en/articles/14328960-identity-verification-on-claude)

### Inferences
- A sole developer living and working in Hong Kong fails the physical-location test. A company incorporated or headquartered in Hong Kong fails the incorporation/HQ test. Either way, direct Claude API use is not permitted, and paying with a non-Hong Kong card or entity would not make it compliant.
- The China-ownership rule (2025, restated 2026) is mainly about entities outside China that are majority-owned or controlled from unsupported regions. Hong Kong is covered as an unsupported region in its own right, not because the rule names it. Neither the 2025 post nor the 2026 post names Hong Kong.
- The scope summary (API, cloud platforms such as Bedrock and Vertex, resellers) comes from a secondary source. It fits the policy's general wording, but the report writer should treat cloud and reseller coverage as reported rather than confirmed verbatim from Anthropic.

### Gaps
- The version history on the Supported Regions page was not readable through the fetch tool, so it is unconfirmed whether Hong Kong was ever listed in earlier versions. No source suggests it was. A secondary report says Anthropic stated Claude was "never officially supported" in Hong Kong, but no primary Anthropic statement was found.
- No official Anthropic statement names Hong Kong specifically.

## What payment methods does Anthropic API billing accept, and are there rules on billing address/country or cards from unsupported regions?

### Takeaway
API billing in the Console runs on prepaid credits bought by card (with optional auto-reload), or monthly invoicing (Stripe invoice) for organizations with a Sales arrangement. No official page found says anything about Hong Kong-issued cards. That question doesn't matter in practice, because the account holder's location and incorporation must be in a supported region whatever the card.

### Cited Findings
- API payment options: (1) prepaid credits bought on the Console Billing page (Admin or Billing role required), available immediately; (2) auto-reload when the balance falls below a set threshold; (3) monthly invoicing, only for organizations with an arrangement through Anthropic Sales, billed in arrears and paid through a Stripe invoice; (4) monthly API credits included with Max, Ultra and Team plans when a Console org is linked. Credits are non-refundable and expire one year after purchase. API access stops when credits run out. The article does not state accepted card types, currency, or billing address/country rules. — [Claude Help Center 8977456](https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-api-usage)
- The help center's Team plan billing FAQ lists accepted methods as credit, debit or prepaid cards and says ACH bank transfers are not accepted. This is from a search snippet of a plan (not API) article, so it may not apply exactly to API billing. — [Claude Help Center 12997503](https://support.claude.com/en/articles/12997503-team-plan-billing-faqs)
- The Commercial Terms do not list payment methods. Anthropic "may require prepayment in credits", subject to the Supplemental Credits Terms. Fees exclude taxes, and the Customer must gross up for any withholding tax (H.1 to H.3). — [Anthropic Commercial Terms](https://www.anthropic.com/legal/commercial-terms)
- Unofficial: public GitHub issues report card declines at platform.claude.com's billing layer, for example from a Philippines user, with no documented fix. — [GitHub issue #65984](https://github.com/anthropics/claude-code/issues/65984), [GitHub issue #81345](https://github.com/anthropics/claude-code/issues/81345)

### Inferences
- Paying directly by bank account looks unavailable for self-serve API use: it is card-funded prepaid credits, and invoicing needs a Sales contract. Sales would not contract with an entity in an unsupported region.
- Whether a Hong Kong-issued Visa or Mastercard would technically clear Stripe is irrelevant to compliance. The Supported Regions Policy turns on the user's location and the entity's incorporation and control, not on the card's issuing country.

### Gaps
- No official help-center article was found on billing address or country requirements, accepted card networks, billing currency, or cards issued in unsupported regions.
- Third-party blogs about getting around card or region checks were deliberately left out, as they promote evasion.

## What 2025-2026 policy changes or events affect Hong Kong access?

### Takeaway
Anthropic tightened its rules in two steps: Sept 2025 (blocking majority-owned subsidiaries of entities in unsupported regions) and Oct 8, 2026, announced and effective Nov 12, 2026 (explicit physical-location, incorporation and control tests across all products). Reporting in 2026 shows active enforcement touching Hong Kong. Goldman Sachs cut Claude access for its Hong Kong staff in April 2026, and Hong Kong users reported account suspensions after using VPNs, per SCMP in Oct 2026.

### Cited Findings
- Sep 4, 2025: majority-ownership restriction (more than 50%) for entities headquartered in unsupported regions such as China. — [Anthropic news](https://www.anthropic.com/news/updating-restrictions-of-sales-to-unsupported-regions); coverage: [SCMP](https://www.scmp.com/tech/tech-war/article/3324504/tech-war-us-start-anthropic-blocks-chinese-firms-subsidiaries-worldwide-ai-access), [The Decoder](https://the-decoder.com/anthropic-bans-companies-majority-controlled-by-china-russia-iran-and-north-korea-from-claude/)
- Oct 8, 2026 announcement, effective Nov 12, 2026: Usage Policy and Supported Regions Policy update that restates and clarifies the location, incorporation and ownership/control tests. — [Anthropic news](https://www.anthropic.com/news/2026-usage-policy-update); [Supported Regions Policy](https://www.anthropic.com/legal/supported-regions)
- Apr 29, 2026: Bloomberg (following the FT) reported that Goldman Sachs staff in Hong Kong lost access to Claude. The block is location-based and covers overseas staff visiting Hong Kong. Other AI tools stayed available. Goldman declined to comment, and Anthropic did not immediately respond. The reason given (the contract not covering the territory) comes from secondary outlets citing Bloomberg. — [Bloomberg](https://bloomberg.com/news/articles/2026-04-29/goldman-staff-in-hong-kong-lose-access-to-anthropic-s-claude); [The Standard HK (Reuters)](https://www.thestandard.com.hk/finance/article/330603/Goldman-Sachs-bars-Hong-Kong-bankers-from-using-Anthropic-AI-source-says)
- Oct 2026: SCMP reported that Hong Kong users were "caught off guard" as Anthropic tightened VPN-based access, with account suspensions. The article could not be fetched (403); the headline and date come from search results and the enjoy.dev summary. — [SCMP](https://scmp.com/tech/tech-war/article/3369526/hong-kong-users-caught-offguard-anthropic-tightens-vpn-access-claude)

### Inferences
- The trend from 2025 to 2026 is stricter, with no sign of Hong Kong being added. There is no indication that official Hong Kong support is coming.
- Officially permitted routes for someone in Hong Kong appear limited to cases where the user is physically in a supported region, working for an entity incorporated, headquartered and controlled in a supported region. A Hong Kong resident developing from Hong Kong does not qualify.

### Gaps
- No Anthropic statement on whether Hong Kong might be added in future.
- The full SCMP Oct 2026 article and full Anthropic comments on Hong Kong enforcement could not be retrieved.
- It was not confirmed from a primary Anthropic source whether access to Claude via cloud providers (AWS Bedrock, Google Vertex AI) from Hong Kong is covered by the same list. Secondary sources say it is.
