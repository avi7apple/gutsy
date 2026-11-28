# Google Gemini for Hong Kong-based developers: availability and billing (researched 2026-11-26)

## Q1. Is Hong Kong on the Gemini API / Google AI Studio available-regions list, and what do the Gemini API Additional Terms say about unsupported regions?

### Takeaway
No. Hong Kong is **not** on the Google AI Studio / Gemini API available-regions list as of 2026-11-26. The Gemini API Additional Terms (effective 2026-03-23) say you may only use the service, or make API clients available to users, "within an available region". Google's own regions page points users outside those regions to the Gemini API in Gemini Enterprise Agent Platform (formerly Vertex AI).

### Cited Findings
- `ai.google.dev/gemini-api/docs/available-regions` now 301-redirects to `aistudio.google.com/docs/available-regions`. Fetched 2026-11-26, the list has no Hong Kong, Macau or Mainland China. Asian entries that are listed include Japan, Singapore, South Korea, Taiwan, India, Malaysia, Philippines, Thailand, Vietnam and Indonesia. The page shows no last-updated date. — [Available regions for Google AI Studio and Gemini API](https://aistudio.google.com/docs/available-regions)
- The same page says "If you reached this page while trying to open Google AI Studio, your region may not be supported." It sends users outside the listed regions to the "Gemini API in Gemini Enterprise Agent Platform". — [Available regions](https://aistudio.google.com/docs/available-regions)
- For Colab, the page says region restrictions depend on where the Colab instance runs, not where the user is. — [Available regions](https://aistudio.google.com/docs/available-regions)
- Gemini API Additional Terms of Service, effective **March 23, 2026**: "You may only access the Services (or make API Clients available to users) within an available region." The page links to the regions list. — [Gemini API Additional Terms of Service](https://aistudio.google.com/docs/terms) (ai.google.dev/gemini-api/terms redirects here)
- Those Terms also say Gemini API usage is a "Paid Service" only when accessed through a Cloud project with an active billing account, and that "Billing and payments for Paid Services are handled by Cloud Billing in the Google Cloud Platform." — [Gemini API Additional Terms](https://aistudio.google.com/docs/terms)
- A third-party review dated April 27, 2026, and a Hong Kong-focused blog updated November 17, 2026, both say Hong Kong, Macau and Mainland China are still not listed for AI Studio / Gemini API. — [hongkongaipodcast.com](https://hongkongaipodcast.com/blog/gemini-hong-kong); [DEV Community guide](https://dev.to/tobin_price_5d8e29bf002eb/gemini-unavailable-in-your-region-2026-guide-for-hong-kong-macau-59io) (secondary)
- On Google's developer forum, a reply says AI Studio is not available in Hong Kong and suggests the Gemini API on Vertex AI instead. The reply is undated. — [discuss.ai.google.dev thread](https://discuss.ai.google.dev/t/api-access-issue-from-server-in-hong-kong/73147)
- A forum question asked whether an app hosted in Japan can serve users physically in Hong Kong. The reply pointed to the Additional Terms and the regions list. — [discuss.ai.google.dev thread](https://discuss.ai.google.dev/t/can-a-japan-hosted-gemini-api-application-be-used-by-users-physically-located-in-hong-kong/184016)
- Developers report AI Studio errors from unsupported regions: "PERMISSION_DENIED / Region not supported". — [discuss.ai.google.dev](https://discuss.ai.google.dev/t/ai-studio-ui-loads-but-generation-and-project-creation-fail-with-permission-denied-region-not-supported/180604)

### Inferences
- A developer in Hong Kong cannot officially use AI Studio or the Gemini API (ai.google.dev / generativelanguage endpoint), on the free or paid tier. The Terms bind on access location and on the users an API client is made available to, not just on billing country. Hosting the backend in a supported country does not clearly make use compliant if the developer or end users are in Hong Kong.
- Google's own redirect for unsupported regions is Gemini on Gemini Enterprise Agent Platform (Vertex AI). That is the officially sanctioned route.

### Gaps
- The regions page has no "last updated" date, so I could not pin down when the list last changed.
- No official Google statement explains why Hong Kong is excluded from the Gemini API, or gives a timeline for adding it.

## Q2. Gemini API paid tier: payment methods, billing country, and whether Hong Kong cards and accounts are accepted

### Takeaway
Gemini API paid-tier billing is an ordinary Google Cloud Billing account, either Prepay (new from 2026-03-23) or Postpay. Neither the AI Studio billing doc nor the terms list countries or card brands. In practice the question is moot for Hong Kong: even a Hong Kong Cloud Billing account (which Google Cloud does support) does not make the AI Studio / Gemini API service available in Hong Kong.

### Cited Findings
- AI Studio billing setup: "You'll be asked to select your country to agree to the Terms of Service," then "fill in or confirm your contact information and payment method." No country or payment-method list is given, and no last-updated date. — [Gemini API billing](https://aistudio.google.com/docs/billing) (ai.google.dev/gemini-api/docs/billing redirects here)
- Prepay rules:
  - Minimum $5, maximum $5,000.
  - Credits are "strictly locked to Gemini API usage."
  - At a $0 balance, all API keys on that billing account stop working.
  - You can switch from Postpay to Prepay, but not back.
  - Prepay and Postpay are not available for Invoiced (Offline) accounts.
  - Bank transfers "may take several days to clear."

  — [Gemini API billing](https://aistudio.google.com/docs/billing)
- Prepay/Postpay took effect March 23, 2026. Google Cloud Welcome credits on accounts opened after March 2, 2026 can't be used for the Gemini API. — [Gemini API billing](https://aistudio.google.com/docs/billing)
- Billing "may be blocked" if the billing account type or status is "not eligible for the Paid Tier in AI Studio." — [Gemini API billing](https://aistudio.google.com/docs/billing)
- Tiers, rate limits and spend caps are set per billing account. — [Gemini API billing](https://aistudio.google.com/docs/billing)

### Inferences
- A Hong Kong-country Cloud Billing account paid with a Hong Kong Visa/Mastercard appears technically creatable (see Q3). But the Gemini API Terms still restrict use to available regions, and Hong Kong is not one. Using a Hong Kong billing account does not make AI Studio or Gemini API use from Hong Kong permitted.

### Gaps
- I found no official statement on whether AI Studio blocks paid-tier setup when the billing account's country is Hong Kong. It's plausible, given the "not eligible" language, but not confirmed.
- No AI Studio doc mentions UnionPay or Hong Kong bank accounts.

## Q3. Google Cloud Billing in Hong Kong: is Hong Kong a supported country, and which payment methods are accepted?

### Takeaway
Yes. Hong Kong is a listed Cloud Billing country with **HKD** currency. The only payment method listed for Hong Kong is **credit/debit card**. Accepted card brands are Visa, Mastercard and Amex, plus debit cards with a Visa or Mastercard logo. UnionPay is not listed. Bank-account direct debit is available only "if supported in your country", and Hong Kong's row doesn't list it. Invoiced (offline) billing is a separate route through Google sales or a reseller.

### Cited Findings
- The Cloud Billing local-currency table row reads "| Hong Kong | HKD | credit/debit card |".
  - For comparison: Taiwan is TWD/credit/debit card, and Singapore is SGD/credit/debit card. Mainland China and Macau are not listed.
  - If a country isn't listed, the page says "this might indicate that your country or region's currency is not supported for Google Cloud charges… your Cloud Billing account might incur charges in USD."
  - No last-updated date is shown.

  — [Cloud Billing: Local currency / payment methods by country](https://docs.cloud.google.com/billing/docs/resources/currency) (support.google.com/cloud/answer/6224682 redirects here)
- Each Cloud Billing account has one currency, which can't be changed after the account is created. — [Cloud Billing currency doc](https://docs.cloud.google.com/billing/docs/resources/currency) (as summarized in search results)
- Accepted self-serve payment methods:
  - Cards: American Express, MasterCard, Visa, and debit cards with the Visa or MasterCard logo. Discover is US-only. JCB is Japan and US only. Visa Electron is outside the US only.
  - Bank account (direct debit/ACH): only "[i]f supported in your country". It needs established billing history to be the primary method and can't be a backup method.
  - PayPal: Spain, Italy and Mexico only.
  - Country-specific extras: Boleto and Pix (Brazil), UPI (India), JCB (Japan).

  — [Cloud Billing: Payment methods](https://docs.cloud.google.com/billing/docs/how-to/payment-methods)
- Not accepted:
  - Prepaid cards
  - Debit cards that require two-factor authentication
  - Bank accounts that only support disbursements
  - Wire transfer for Prepay or Postpay threshold-billing accounts

  The page suggests a local reseller or invoiced billing if no supported method works. It does not mention Hong Kong or UnionPay. — [Cloud Billing: Payment methods](https://docs.cloud.google.com/billing/docs/how-to/payment-methods)
- A general Google payments page says Hong Kong accounts can pay in HKD or USD by credit/debit card. It covers Google services in general, not Cloud specifically. — [Payment options in my country (Google Workspace help)](https://support.google.com/a/answer/2380700?hl=en)

### Inferences
- A Hong Kong-issued Visa or Mastercard credit card, or a Visa/Mastercard debit card without mandatory 2FA, should be acceptable on a Hong Kong (HKD) Cloud Billing account. A UnionPay-only card would likely not be, since UnionPay isn't a listed brand.
- A Hong Kong bank account (direct debit) does not appear to be an option, because Hong Kong's row lists only cards.
- Larger customers can pursue invoiced billing through Google Cloud sales or a Hong Kong reseller.

### Gaps
- No official doc explicitly confirms or denies UnionPay co-branded cards (UnionPay plus Visa/Mastercard) for Hong Kong.
- Invoiced-billing eligibility criteria for Hong Kong weren't retrieved.

## Q4. Is Gemini on Vertex AI / Gemini Enterprise Agent Platform available to Hong Kong-billed customers? Which models are in asia-east2 or on the global endpoint, and are there HK/China restrictions?

### Takeaway
Yes, this is the officially sanctioned route. Google's AI Studio regions page points unsupported-region users to it, and the Google Cloud Service Specific Terms' Generative AI section contains no customer-country restriction. There is a Hong Kong region, **asia-east2**, but it serves almost no Gemini generative models. Only embeddings are marked there: gemini-embedding-001, Embeddings for Text, and Embeddings for Multimodal. Current Gemini models, including Gemini 4 Neon/Carbon/Argon/Hydrogen, Gemini 3.x, 2.5 Pro/Flash and Gemini Embedding 2, are served on the **global endpoint**, with some in Singapore and Tokyo.

### Cited Findings
- The generative AI locations page is now branded "Gemini Enterprise Agent Platform", and the name "Vertex AI" no longer appears on it. It is marked "Last updated 2026-11-24 UTC". Its Asia Pacific table has a "Hong Kong (asia-east2)" column. — [Gemini Enterprise Agent Platform: Google model endpoint locations](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations)
- In the asia-east2 column, the only rows marked "Supported" are gemini-embedding-001, Embeddings for Text and Embeddings for Multimodal. No Gemini text, image, Veo, Chirp, Anthropic, Mistral, Grok or open-model MaaS row is marked for Hong Kong. (I parsed the page's `aria-label="Supported"` cells on 2026-11-26.) — [Locations](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations)
- Nearby regional availability on the same page:

  | Region | Models marked "Supported" |
  |---|---|
  | Singapore (asia-southeast1) | gemini-4-argon, gemini-3.5-flash, gemini-2.5-flash, embeddings |
  | Tokyo (asia-northeast1) | gemini-3.8-flash, gemini-3.5-flash, gemini-2.5-pro, gemini-2.5-flash |
  | Taiwan (asia-east1) | Embeddings only |

  — [Locations](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations)
- Models on the global endpoint include gemini-4-neon, -hydrogen, -carbon and -argon (plus cyber variants), gemini-3.8-flash, 3.7/3.6/3.5 Flash, 3.5 Flash-Lite, 3.1 Flash-Lite, 3.1 Pro preview, 3 Flash preview, 2.5 Pro/Flash/Flash-Lite, image models (3 Pro Image, 3.1 Flash Image, Nano Banana 2.1, 2.5 Flash Image), Omni Flash, TTS models and gemini-embedding-2. Not on global: 3.8 Live, Live 2.5 native audio, Veo 3.1 and gemini-embedding-001. — [Locations](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations)
- The page says the global endpoint can "improve overall availability and reduce resource exhausted (429) errors" but warns "Don't use the global endpoint if you have ML processing requirements." It also says "Endpoints don't guarantee data residency or in-region ML processing." — [Locations](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations)
- Google's general ML locations page lists asia-east2 (Hong Kong) as a region with Agent Platform features such as custom training, AutoML tabular and Vector Search. — [Locations for machine learning services](https://docs.cloud.google.com/gemini-enterprise-agent-platform/machine-learning/general/locations) (search snippet)
- Google Cloud Service Specific Terms, Generative AI section (§20; renumbered "as of February 18, 2026"):
  - No restriction by customer country or territory was found in the portion read.
  - The geographic language found was the Grounding with Google Maps ban on distributing apps "in any Prohibited Territory as defined in the Documentation."
  - Other restrictions: no services directed to under-18s, no clinical use, and the Generative AI Prohibited Use Policy.
  - The General Terms say services "do not limit the locations from which Customer or Customer End Users may access Customer Data."
  - The last ~44k characters of the page were not read.

  — [Google Cloud Service Specific Terms](https://cloud.google.com/terms/service-terms)
- A Hong Kong-focused blog (updated 2026-11-17) calls Vertex AI "the official route for Hong Kong developers." It says global-endpoint pricing matches Gemini API pricing and regional endpoints cost about 10% more. It's a secondary source. — [hongkongaipodcast.com](https://hongkongaipodcast.com/blog/gemini-hong-kong)

### Inferences
- A Hong Kong developer with a Hong Kong (HKD) Cloud Billing account and a Visa/Mastercard card can officially call Gemini on Gemini Enterprise Agent Platform. They would use the `global` endpoint, or asia-southeast1 / asia-northeast1 for regional processing. The Hong Kong region itself is only useful for embeddings.
- For a mobile app like Gutsy, that means calling Gemini through a backend on Agent Platform with a service account, not the AI Studio API key.
- Using the global endpoint means data may be processed outside Hong Kong.

### Gaps
- I found no official Google page that explicitly says "Gemini on Agent Platform is available to customers in Hong Kong." The conclusion rests on there being no restriction in the Service Specific Terms, Hong Kong being a supported billing country, and the AI Studio regions page redirecting there.
- The truncated tail of the Service Specific Terms wasn't checked for partner-model (e.g., Anthropic) territorial clauses.
- The "Prohibited Territory" list for Maps grounding wasn't retrieved.

## Q5. 2025–2026 policy changes affecting Hong Kong access to Gemini

### Takeaway
The main change is consumer-side. On 2026-03-16 Google opened the **Gemini web app** to all Hong Kong users, and the Gemini help center now lists Hong Kong and Macau. The developer-side Gemini API / AI Studio exclusion has **not** changed. Separately, the Gemini API moved to Prepay/Postpay billing under new Additional Terms (effective 2026-03-23), and Vertex AI was renamed Gemini Enterprise Agent Platform.

### Cited Findings
- On Monday, March 16, 2026, Google announced it was opening the Gemini web app to all Hong Kong users, with mobile to follow. Michael Yue, Google Hong Kong GM of sales and operations, was quoted. The report does not mention the API, AI Studio or Vertex. — [Caixin Global, 2026-03-17](https://www.caixinglobal.com/2026-03-17/google-to-open-gemini-to-all-users-in-hong-kong-102423987.html)
- The Gemini app's supported-countries list includes "Hong Kong" and "Macau", and lists "Mainland China (Workspace only)". — [Gemini Apps Help: where Gemini is available](https://support.google.com/gemini/answer/13575153)
- The Gemini API Additional Terms took effect March 23, 2026, with Prepay/Postpay billing from the same date. — [Gemini API Additional Terms](https://aistudio.google.com/docs/terms); [Gemini API billing](https://aistudio.google.com/docs/billing)
- The AI Studio / Gemini API regions list still excludes Hong Kong as of 2026-11-26. — [Available regions](https://aistudio.google.com/docs/available-regions)
- Vertex AI docs are now branded "Gemini Enterprise Agent Platform", and the locations page was updated 2026-11-24. — [Locations](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations)
- On Google's forum, Hong Kong Workspace users complained about AI exclusion (earlier period). — [discuss.ai.google.dev](https://discuss.ai.google.dev/t/is-hong-kong-workspace-account-being-discriminated-for-using-ai/112867)

### Inferences
- The consumer opening doesn't carry over to the Gemini API. Developers shouldn't read the March 2026 news as permission to use AI Studio from Hong Kong.

### Gaps
- No official Google blog post on the March 2026 Hong Kong opening was retrieved; Caixin is the source.
- I found no announced timeline for adding Hong Kong to the Gemini API regions.
