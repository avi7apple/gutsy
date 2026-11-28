# Claude via cloud partners (Bedrock, Vertex AI, Microsoft Foundry) for Hong Kong-based developers — availability and billing, as of late Nov 2026

## Overall: does Anthropic's own policy allow HK use through cloud partners?

### Takeaway
No. Anthropic's Supported Regions Policy (effective Nov 12, 2026) says Claude models sold "through cloud platforms and authorized resellers" are available only in listed countries and regions. Hong Kong is not listed, and the policy also bars use by people physically in an unsupported region. A Hong Kong card or billing address does not change this. The cloud vendors' own payment rules are a separate question.

### Cited Findings
- Policy effective date is Nov 12, 2026. Claude models offered "through cloud platforms and authorized resellers" are "available only in the countries and regions listed below", and "Any country or region not listed is unsupported." — [Anthropic Supported Regions Policy](https://www.anthropic.com/legal/supported-regions)
- Hong Kong is not on the list. The page names neither Hong Kong nor China. It says territories and dependencies of listed countries are supported, but no listed country covers HK. — [Anthropic Supported Regions Policy](https://www.anthropic.com/legal/supported-regions)
- Three rules make use unsupported. (1) "Use by persons while physically located in an unsupported region", including users and staff of otherwise supported entities. (2) "Use by entities incorporated or headquartered in an unsupported region", wherever their people are. (3) Entities "majority-owned or controlled, directly or indirectly, by persons or entities in unsupported regions". — [Anthropic Supported Regions Policy](https://www.anthropic.com/legal/supported-regions)
- Sept 4, 2025 update: Anthropic's terms barred companies whose ownership puts them under the control of unsupported jurisdictions "like China", "regardless of where they operate". This includes entities "more than 50% owned, directly or indirectly" by companies headquartered in unsupported regions. The 2025 post does not mention cloud partners or resellers. — [Anthropic news, Sept 4 2025](https://anthropic.com/news/updating-restrictions-of-sales-to-unsupported-regions)
- Press at the time said Anthropic had not said how it would enforce the 2025 rule through global cloud resellers. An Anthropic executive told the FT the revenue impact was in the "low hundreds of millions of dollars". — [Tom's Hardware](https://tomshardware.com/tech-industry/anthropic-blocks-chinese-firms-from-claude); [Bloomberg](https://www.bloomberg.com/news/articles/2025-09-05/anthropic-clamps-down-on-ai-services-for-chinese-owned-firms)
- Secondary coverage of the Nov 12, 2026 policy also says mainland China, Hong Kong, Macau and Russia are not supported. It says the policy covers Claude.ai, Claude Code, the API, and cloud/reseller channels, and that Bedrock, Google Cloud and Microsoft users are affected. — [Inside (Taiwan)](https://www.inside.com.tw/article/42880-anthropic-supported-regions-policy-nov-12-location-incorporation-ownership-control); [ud.hk, Nov 3 2026, via search snippet only; full page could not be fetched](https://www.ud.hk/en-US/resources/ai/claude-alternatives-hong-kong-2026-11-03)

### Inferences
- The 2026 policy now covers cloud/reseller channels explicitly. Before, the Sept 2025 post was silent on them. Under Anthropic's terms, a developer physically in HK is not permitted to use Claude through any of the three clouds, whatever the billing country, card, account region or cloud region.
- The ownership rule also reaches a non-HK subsidiary of an HK-headquartered company.

### Gaps
- I found no AWS, Google or Microsoft page that names Hong Kong for Claude. The partner docs defer to Anthropic's terms or to country-of-billing offer lists.
- I did not read an archived pre-Nov-2026 version of Anthropic's policy to confirm exactly when the cloud-platform wording was added.

## AWS: HK account and card; Claude on Bedrock; ap-east-1

### Takeaway
AWS accounts take credit cards entered with a billing address. The AWS docs I read name no country that cannot pay by card, and HK is an AWS region (ap-east-1). Claude on Bedrock is still geo-blocked for requests from HK: the API returns an explicit "unsupported countries" error. ap-east-1 does not appear in the Claude region tables I could read.

### Cited Findings
- A valid payment method is needed to open an AWS account. The docs give special payment sections only for China (CNY), Brazil (PIX), India (AISPL) and AWS Europe. No page lists Hong Kong as restricted. — [AWS Billing: Managing your AWS payments](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/manage-general.html)
- Adding a credit card means entering the card details and the card billing address. The bank may ask for extra verification (a 3-D Secure style redirect). The page lists no country limits on cards. — [AWS Billing: Managing credit cards](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/manage-cc.html)
- AWS lists Hong Kong as one of its Asia Pacific regions. — [AWS Hong Kong news page](https://aws.amazon.com/local/hongkong/aws-hk-news/)
- The Claude tables I could read (first ~100k of ~725k characters) do not list ap-east-1 (Hong Kong) for in-region, geo or global cross-region inference. APAC regions that offer Claude through global cross-region inference: ap-east-2 (Taipei), Tokyo, Seoul, Osaka, Mumbai, Hyderabad, Singapore, Sydney, Jakarta, Melbourne, Malaysia, New Zealand and Thailand. — [Bedrock regional availability by model](https://docs.aws.amazon.com/bedrock/latest/userguide/models-region-compatibility.md)
- AWS blog: Claude in-region inference was added in Seoul and Singapore. HK is not mentioned. — [AWS ML Blog](https://aws.amazon.com/blogs/machine-learning/introducing-anthropic-models-on-amazon-bedrock-for-in-region-inference-in-seoul-and-singapore/)
- Field test (AWS Builder Center community post by Yuuki Yamashita, Aug 23 2026). The account had a Tokyo billing address. Claude Haiku 4.5, Sonnet 5 and Opus 4.5 calls from HK Wi-Fi were blocked in Tokyo, Singapore and Taipei with `ValidationException: "Access to Anthropic models is not allowed from unsupported countries, regions, or territories"`. OpenAI GPT-5.6 calls were blocked the same way. gpt-oss-120b, Kimi K2.5 and Nova Pro worked. The author concludes Bedrock checks where the request comes from, not only the billing address. — [AWS Builder Center](https://builder.aws.com/content/3IKafAdgh3M4UNo5CS2xXWGPuOz/i-tested-bedrock-from-hong-kong-across-4-regions-description)
- The same error text appears in a GitHub issue from a mainland-China user. — [anthropics/claude-code #2656](https://github.com/anthropics/claude-code/issues/2656)
- Anthropic's docs page for Bedrock exists. I did not pull location text from it. — [Claude on Amazon Bedrock](https://platform.claude.com/docs/en/api/claude-on-amazon-bedrock)

### Inferences
- An HK developer can probably open and pay for an AWS account with an HK card. Docs don't confirm it country by country. Other Bedrock models (Nova, open-weight models) appear usable. Claude is not permitted for HK and is technically blocked by request origin. Choosing another AWS region does not make it permitted, because Anthropic's rule follows where the user is, not the region.

### Gaps
- The AWS re:Post Knowledge Center article on accessing Anthropic models (repost.aws/knowledge-center/bedrock-access-anthropic-model) returned HTTP 403. I could not quote AWS's own wording on the geo-block or the Anthropic use-case form.
- I found no official AWS doc listing the countries where Anthropic models are allowed on Bedrock.
- I could not confirm whether Bedrock itself (non-Claude models) runs in ap-east-1. The table was truncated.
- The AWS payment docs I read list no accepted card networks or currencies for HK.

## Google Cloud Vertex AI (Model Garden / Marketplace)

### Takeaway
Google's Claude-on-Vertex doc lists no country limits. It makes Claude subject to "Separate Offerings" terms and Marketplace entitlements, so Anthropic's policy, which excludes HK, governs. I found no official Google statement on HK-billed accounts.

### Cited Findings
- Anthropic models are not Google products. Their availability falls under the "Separate Offerings" terms in Google Cloud's Service Specific Terms and the terms on each model card. Enablement is "project-specific and managed through Google Cloud Marketplace entitlements". The model card shows "Enable"/"Request access" until it is enabled. The page gives no country limits, region list or last-updated date. — [Vertex AI: Claude partner models](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/partner-models/claude)
- Vertex AI lists asia-east2 (Hong Kong) as a location for ML services. This is infrastructure only and does not mean Claude is offered there. — [Vertex AI locations](https://docs.cloud.google.com/vertex-ai/docs/general/locations)
- Secondary: Google Cloud (Agent Platform, formerly Vertex AI) still has to clear Anthropic's supported-regions policy. HK teams on Google Cloud are listed as affected from Nov 12, 2026. — [ud.hk (snippet)](https://www.ud.hk/en-US/resources/ai/claude-alternatives-hong-kong-2026-11-03)

### Inferences
- An HK-billed Google Cloud account may be able to request Marketplace access to Claude. Usage from HK would still be unsupported under Anthropic's terms, which Google incorporates.

### Gaps
- I did not find whether Google blocks the Claude Marketplace subscription by billing country, or whether it geo-blocks requests the way Bedrock does.
- I did not read Google Cloud payment-method docs for HK.
- I could not confirm whether Claude endpoints exist in asia-east2.

## Microsoft Foundry (Azure)

### Takeaway
Claude in Foundry is sold through Azure Marketplace and billed in Claude Consumption Units. Pay-as-you-go needs a billing account in a country where Anthropic made the offer available, and Anthropic's policy excludes HK. Foundry deploys Claude only as Global Standard or Data Zone Standard (US), with no HK-specific region.

### Cited Findings
- Claude models in Foundry are Non-Microsoft Products sold and operated by Anthropic (for the Anthropic-hosted version). They "require an Azure Marketplace subscription and bill through Claude Consumption Units (CCU)". There are two hosting versions, on Anthropic infrastructure or on Azure. Page updated Nov 24, 2026. — [Microsoft Learn: Claude models in Foundry](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/claude-models)
- Deployment types: Global Standard (all Claude models) and Data Zone Standard (US) for some Azure-hosted models. — [same page](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/claude-models)
- Pay-as-you-go for partner models works only if the subscription's billing account is in a country or region where the model provider made the offer available. — [Microsoft Learn: Models from partners (search snippet)](https://learn.microsoft.com/en-my/Azure/foundry-classic/foundry-models/concepts/models-from-partners)
- Ineligible subscription types: Free trial, student, credit-based accounts, Enterprise accounts in South Korea, and Cloud Solution Provider (CSP) subscriptions. — [Microsoft Learn: Use Claude models (search snippet)](https://learn.microsoft.com/en-sg/Azure/foundry/foundry-models/how-to/use-foundry-models-claude)
- Community Q&A reports deployment failures for some billing countries and subscription types (India MCA; Singapore was mentioned). This is not official. — [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/5817540/unable-to-deploy-anthropic-claude-models-in-azure)
- Claude went GA in Foundry in July 2026. — [Redmond Mag, Jul 2 2026](https://redmondmag.com/articles/2026/07/02/anthropic-claude-goes-ga-in-microsoft-foundry.aspx)

### Inferences
- An Azure subscription billed in HK is very likely ineligible for the Claude Marketplace offer, because Anthropic doesn't support HK and the offer follows the provider's country list. Even if a deployment succeeded, use from HK would breach Anthropic's terms.

### Gaps
- I did not see Microsoft's per-offer country list for the Claude Marketplace listing, so HK's absence is inferred from Anthropic's policy and not confirmed in Azure docs.
- I did not read Azure HK payment-method docs.
