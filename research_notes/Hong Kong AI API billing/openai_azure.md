# OpenAI API and Azure OpenAI / Microsoft Foundry: availability and billing for Hong Kong-based developers (as of 26 Nov 2026)

## Is Hong Kong on OpenAI's supported countries list, and what do OpenAI's terms and help center say about use from unsupported regions?

### Takeaway
No. Hong Kong, mainland China and Macau are all missing from OpenAI's supported countries and territories list (Taiwan is on it). OpenAI's Services Agreement (effective 1 Jan 2026) bars customers and end users from accessing or offering access to the API outside that list, on pain of suspension. OpenAI has blocked API traffic from unsupported regions since 9 July 2024.

### Cited Findings
- `platform.openai.com/docs/supported-countries` now 301-redirects to `developers.openai.com/api/docs/supported-countries`. The Asian entries on that page include Japan, South Korea, Singapore, Taiwan, Malaysia, Thailand, Vietnam, the Philippines, Indonesia, India and Mongolia. **Hong Kong, China and Macau are not listed.** The page says that accessing or offering access to OpenAI's services outside the listed countries can bring account consequences. The page shows no date (fetched 26 Nov 2026). — [OpenAI supported countries](https://developers.openai.com/api/docs/supported-countries)
- The OpenAI Services Agreement (Updated 1 Dec 2025, effective 1 Jan 2026) covers the API and ChatGPT business plans:
  - §16.12: the customer and its end users "may not access or offer access to the Services outside of the Supported Countries and Territories".
  - "A violation of this Section 16.12 may result in Services suspension under Section 8."
  - "Supported Countries and Territories" is defined as the places where OpenAI supports API and ChatGPT access, and the list can change.
  - §16.11 adds trade-controls rules: the customer is responsible for complying with trade laws and must not use the Services in embargoed countries. — [OpenAI Services Agreement](https://openai.com/policies/services-agreement/)
- The consumer Terms of Use (rest of world, effective 1 Jan 2026) contain no supported-country list. They do carry the embargo and trade-controls clause. — [OpenAI Terms of Use (RoW)](https://openai.com/policies/row-terms-of-use/)
- OpenAI help center, "ChatGPT and API services in unsupported countries and territories" (shows "Updated: 3 days ago", around late Nov 2026):
  - Accessing or offering access from an unsupported country "may result in your account being blocked or suspended".
  - "Using payment methods outside of our list of supported countries will result in you being blocked from using our services."
  - Users who signed up in a supported country "may have trouble logging in or accessing the services while traveling in an unsupported country or region." — [OpenAI Help 9131992](https://help.openai.com/en/articles/9131992-chatgpt-and-api-services-in-unsupported-countries-and-territories)
- OpenAI also has a Hong Kong-locale (zh-hant-hk) help article titled "Why can't I sign up due to unsupported country". I did not open it. — [OpenAI Help 8983035 (zh-HK)](https://help.openai.com/zh-hant-hk/articles/8983035-why-cant-i-sign-up-due-to-unsupported-country)
- **The 2024 notice.** In June 2024 OpenAI emailed developers in unsupported regions:
  - "Our data shows that your organization has API traffic from a region that OpenAI does not currently support."
  - OpenAI would "block API traffic from regions that are not on our supported countries" starting 9 July 2024.
  - "To continue using OpenAI's services, you will need to access the service in a supported region." — [The Register, 25 Jun 2024](https://www.theregister.com/2024/06/25/openai_unsupported_countries/)
- SCMP reported in June 2024 that the notice went to developers in mainland China and Hong Kong. — [SCMP: OpenAI to further block access by mainland China, Hong Kong-based developers](https://scmp.com/tech/policy/article/3267971/tech-war-openai-further-block-access-mainland-china-hong-kong-based-developers)
- **Effect on hosting infrastructure.** Vercel told customers that OpenAI would not support its Hong Kong function region (hkg1), and advised excluding hkg1. — [Vercel changelog](https://vercel.com/changelog/openai-will-not-support-the-hong-kong-region-hkg1-for-functions)
- Developers have reported 403 errors when cloud IPs geolocate to Hong Kong, for example a GCP asia-northeast3 IP. This is a community report, not official. — [Google Developer forum](https://discuss.google.dev/t/openai-api-403-error-from-gcp-asia-northeast3-region-ip-geolocation-issue/190826)

### Inferences
- Under OpenAI's own terms, a developer based in Hong Kong cannot officially use the OpenAI API from Hong Kong. The ban covers both a developer calling the API from Hong Kong and a developer offering access to end users in Hong Kong.
- OpenAI enforces this on two levels:
  - by where traffic comes from (IP geolocation)
  - by where the payment method was issued
- A server or edge region in Hong Kong (Vercel hkg1, a Cloudflare Worker running in HK) is also treated as unsupported traffic.
- An app shipped to Hong Kong end users would also fall under §16.12 ("offer access"). This matters for consumer apps that call OpenAI from a backend.

### Gaps
- No calendar date is shown on the supported-countries page or the help articles (only "Updated: N days ago").
- I found no official OpenAI statement, from 2025 or 2026, that adds Hong Kong to the list or changes its treatment. Searches turned up only the 2024 coverage.

## What payment methods does OpenAI API billing accept, and does OpenAI accept Hong Kong-issued cards or Hong Kong billing addresses?

### Takeaway
OpenAI requires the payment card to be issued by a bank in a supported country. It does not accept prepaid cards for API credits. A Hong Kong-issued card or bank account therefore cannot officially be used, and using one is itself grounds for blocking. Invoiced billing exists only under an Order Form (enterprise contract), and even then §16.12 still bars Hong Kong use.

### Cited Findings
- From the OpenAI help center article "Why was my credit card declined" ("Updated: 5 days ago", around Nov 2026):
  - "Purchases are only available in our supported countries and regions."
  - "Your payment card must be issued by a bank located in one of those supported regions."
  - "Prepaid cards cannot be used to purchase API credits—only standard credit or debit cards are supported." — [OpenAI Help 7232916](https://help.openai.com/en/articles/7232916-why-was-my-credit-card-declined)
- From the unsupported-countries article: "Using payment methods outside of our list of supported countries will result in you being blocked from using our services." — [OpenAI Help 9131992](https://help.openai.com/en/articles/9131992-chatgpt-and-api-services-in-unsupported-countries-and-territories)
- **Invoicing** exists through Order Forms:
  - "Customer will pay OpenAI invoices on the payment interval set forth in the Order Form."
  - Fees are non-refundable and exclusive of taxes.
  - Invoice disputes must be raised within 30 days.
  - Overdue amounts carry a 1.5% monthly finance charge.
  - OpenAI may suspend service for past-due fees (§6). — [OpenAI Services Agreement](https://openai.com/policies/services-agreement/)
- A search snippet said API credit purchases are "currently limited to USD". OpenAI's multi-currency article (10421635) covers ChatGPT subscriptions and states that wallet support does not extend to API billing. — [OpenAI Help 10421635](https://help.openai.com/en/articles/10421635-multi-currency-billing-faq)
- Community threads describe card declines in other markets (UAE, Canada, Oman). These are anecdotal, not policy. — [OpenAI Community: UAE cards](https://community.openai.com/t/unable-to-add-payment-method-for-api-credits-billing-address-validation-errors-with-uae-cards/1382881)

### Inferences
- OpenAI checks both the card-issuing country and the account's location. A Hong Kong-issued Visa or Mastercard would not be an officially supported payment method.
- A Hong Kong billing address falls outside the supported list.

### Gaps
- No OpenAI page names Hong Kong specifically in a card-decline context. The rule is general: the issuing bank must be in a supported country.
- I did not fetch the full multi-currency article, so the "USD only for API" detail comes from a search snippet and was not read verbatim.
- I found no public OpenAI documentation on bank transfer or ACH for self-serve API accounts.

## Azure: can a Hong Kong customer open an Azure subscription with Hong Kong billing and pay by HK card or invoice, and can they use Azure OpenAI / Foundry OpenAI models?

### Takeaway
Yes, officially:
- **Subscription and payment.** Hong Kong (SAR) is a supported Azure commercial market, billed in USD. Self-serve accounts accept American Express, Mastercard and Visa credit cards. Debit cards are not accepted in Hong Kong. Invoice or wire payment is available on contracted or invoiced billing.
- **Model access.** Microsoft confirmed in June 2024 that it continues to serve eligible Hong Kong customers with Azure OpenAI models hosted in regions outside Hong Kong.

The Azure East Asia region (Hong Kong) does not host Azure OpenAI models.

### Cited Findings
- **Hong Kong payment row.** Microsoft Learn's "Supported payment methods" page (ms.date 23 Sep 2026, updated 26 Nov 2026) lists Hong Kong SAR with American Express, Mastercard and Visa. JCB, UnionPay, Discover and Alipay QR are not listed for Hong Kong (UnionPay and Alipay QR appear only for mainland China). Prepaid and gift cards are not accepted anywhere. The page says cards apply to MCA and MOSP accounts. — [Microsoft Learn: Supported payment methods](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/supported-payment-methods)
- **Free-account terms.** The Azure free account offer terms list Hong Kong as an eligible country billed in US dollars. They state: "Only credit cards are accepted in Hong Kong and Brazil". Other regions also accept non-prepaid debit cards. The page shows no date. — [Azure free account terms (MS-AZR-0044P)](https://azure.microsoft.com/en-us/offers/ms-azr-0044p/)
- A Microsoft Q&A answer gives the same credit-card-only rule for Hong Kong SAR and Brazil. This is community-level, not documentation. — [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/a/12793506)
- **Wire transfer.** Microsoft's "Payment information for Hong Kong" page tells invoiced customers to follow the payment instructions on the invoice and quote the invoice number. It lists HSBC Hong Kong for electronic funds transfer. — [Microsoft Learn: Payment information for Hong Kong](https://learn.microsoft.com/ja-jp/legal/pay/hong-kong)
- **MCA payment rules.** Under the Microsoft Customer Agreement, wire transfer applies to purchases made through a Microsoft representative, and card payments have a USD 50,000 limit. Payment by wire or check needs invoice billing, which is not the default self-serve card setup. — [Microsoft Learn: Pay your bill](https://learn.microsoft.com/en-us/azure/cost-management-billing/understand/pay-bill)
- **Microsoft's June 2024 Hong Kong statement.** Microsoft's Hong Kong office said "There has been no change to our Azure OpenAI service offerings in Hong Kong". It said it continues to provide access to eligible Hong Kong customers through models deployed in regions outside Hong Kong. It added "As an independent company, OpenAI makes its own decisions." — [SCMP, June 2024 (via Yahoo syndication)](https://sg.finance.yahoo.com/news/microsoft-maintains-ai-services-hong-093000823.html); [Digwatch summary](https://dig.watch/?p=175603)
- Microsoft Hong Kong announced general availability of Azure OpenAI Service for Hong Kong businesses on 23 Mar 2023, at Microsoft AI Day Hong Kong. Access then was by application. — [Microsoft News Center Hong Kong](https://news.microsoft.com/en-hk/?p=22637)
- **Eligibility today.** Microsoft Learn's "Limited access to Azure OpenAI in Microsoft Foundry Models" (updated 5 Jun 2026) says:
  - "all Azure customers are eligible for access to Models sold by Azure".
  - No registration form is needed unless the model is designated a Limited Access Service, or the customer wants modified Guardrails (content filters) or abuse monitoring.
  - Those modifications are open only to managed customers or customers in an eligible program.
  - The page has no country restriction and no mention of China or Hong Kong.
  - For models released on or after 1 Nov 2026, Modified Abuse Monitoring will be withdrawn on a date to be announced. — [Microsoft Learn: Limited access](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/limited-access)
- **Region availability.** The Microsoft Learn page "Region availability for Foundry Models sold by Azure" (ms.date 3 Sep 2026, updated 19 Oct 2026) shows the following.
  - Azure OpenAI models appear in these Asia Pacific regions: australiaeast, japaneast, japanwest (in some tables), koreacentral, southeastasia (Singapore) and southindia.
  - **eastasia (Hong Kong) does not appear for Azure OpenAI under any deployment type** on that page (I checked the text of the saved page).
  - In Global Standard, gpt-4.1 / 4.1-mini / 4.1-nano are available in all five APAC regions in the table.
  - Deployment types determine where inference is processed: Global (any region), Data Zone (US, EU or APAC), and Standard/Regional (the deployment region). Data at rest stays in the chosen geography (Asia Pacific). — [Microsoft Learn: Foundry region availability](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure-region-availability)
- **Mainland China contrast.** Microsoft Azure China, run by 21Vianet, closed Azure OpenAI to individual subscribers in mainland China because of "local regulatory requirements". Only enterprise customers there can subscribe. The reports concern mainland China, not Hong Kong, which is served by global Azure. — [SCMP: Microsoft closes Azure subscription for individuals](https://www.scmp.com/tech/big-tech/article/3283259/microsoft-closes-azure-subscription-individuals-access-openai-mainland-china); [Tom's Hardware](https://www.tomshardware.com/tech-industry/artificial-intelligence/microsoft-azure-china-offers-chinese-businesses-a-loophole-to-openais-departure)

### Inferences
- A Hong Kong developer can officially:
  - open a commercial (global) Azure subscription with a Hong Kong billing address
  - pay in USD by a Hong Kong-issued Visa, Mastercard or Amex credit card (not debit, not prepaid)
  - or, under an invoiced or enterprise agreement, pay by wire to Microsoft's HSBC HK account
- They can then deploy OpenAI models in Foundry using:
  - Global Standard
  - APAC Data Zone
  - Standard in a nearby region such as Southeast Asia (Singapore) or Japan East
- This is Microsoft's own sanctioned route. It is distinct from using the OpenAI API directly.
- Because Hong Kong is not in OpenAI's supported list, any OpenAI feature only offered through OpenAI's own API or ChatGPT would remain unavailable. Azure model and feature coverage can lag OpenAI's.

### Gaps
- I found no current, dated Microsoft document that states, for 2025–2026, "Azure OpenAI is available to customers in Hong Kong". The affirmative evidence is:
  - the June 2024 press statement
  - the March 2023 launch
  - general Azure eligibility ("all Azure customers")
  - Hong Kong's inclusion in Azure commercial markets
- I did not review the Microsoft Product Terms (the Universal License Terms for Generative AI Services) for country-specific restrictions.
- The Hong Kong "credit card only" rule comes from the free-account terms. The general Supported payment methods page does not separate credit from debit. In practice, assume credit only.
- I did not confirm whether eastasia hosts any non-OpenAI Foundry models.

## Any 2025–2026 policy changes affecting Hong Kong access?

### Takeaway
I found no 2025–2026 change that grants or restores OpenAI API access in Hong Kong, and no new Microsoft restriction on Hong Kong customers. Hong Kong is still absent from OpenAI's list as of 26 Nov 2026.

What did change:
- OpenAI's contract terms were rewritten (Services Agreement effective 31 May 2025, then a new version effective 1 Jan 2026). The current version writes the supported-countries restriction directly into §16.12.
- Microsoft rebranded Azure OpenAI as "Azure OpenAI in Microsoft Foundry Models", and from Nov 2026 is changing Modified Abuse Monitoring for new models.

### Cited Findings
- The Services Agreement shows "Updated: December 1, 2025", "Effective: January 1, 2026". It includes the §16.12 supported-countries restriction. — [OpenAI Services Agreement](https://openai.com/policies/services-agreement/)
- An earlier version took effect 31 May 2025, per an OpenAI community announcement. — [OpenAI Community: New Services Agreement effective May 31, 2025](https://community.openai.com/t/new-openai-services-agreement-effective-may-31-2025/1249405)
- The RoW Terms of Use are effective 1 Jan 2026 (the previous version was effective 11 Dec 2024). — [OpenAI Terms of Use (RoW)](https://openai.com/policies/row-terms-of-use/)
- The supported-countries page (fetched 26 Nov 2026) still omits Hong Kong, China and Macau. — [OpenAI supported countries](https://developers.openai.com/api/docs/supported-countries)
- Microsoft plans to withdraw Modified Abuse Monitoring for models released on or after 1 Nov 2026. This is not specific to Hong Kong. — [Microsoft Learn: Limited access](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/limited-access)

### Inferences
- The position from mid-2024 still holds:
  - The OpenAI API directly is not officially available in Hong Kong, for use or for payment.
  - Azure OpenAI / Foundry is officially available to eligible Hong Kong Azure customers, with models hosted outside Hong Kong.

### Gaps
- Searches for 2025–2026 Hong Kong-specific news, from OpenAI, Microsoft or the Hong Kong government, returned only 2024 coverage. I could not rule out an unpublicized change.
- I could not access the SCMP originals (403 errors), so I relied on syndicated copies (Yahoo) and summaries for Microsoft's exact wording.
