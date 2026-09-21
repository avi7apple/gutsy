/**
 * On-demand LLM guidance: what to do after consuming an ingredient.
 */

import type { OnboardingProfile } from "@/lib/onboarding-storage";
import type { ProductIngredient } from "@/types/product-scan";

const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY ?? "";
const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_TEXT_MODEL = "llama-3.1-8b-instant";
const TIMEOUT_MS = 10_000;

const SYSTEM_PROMPT = `You are a practical health coach for the Gutsy app. The user ALREADY ate a food containing a specific ingredient. Write 2–3 short sentences on what to do next.

Rules:
- Be calm and non-alarmist unless the ingredient is high-risk.
- Focus on immediate, realistic steps: hydration, watch for symptoms, when to seek care, what to eat next, how to adjust future choices.
- Do NOT diagnose. Do NOT say "you will" get symptoms.
- Do NOT repeat ingredient definitions or long science.
- If risk is low, say one serving is usually fine and what to notice.
- Valid plain text only, no markdown.`;

function buildFallbackGuidance(
  ingredient: ProductIngredient,
  productName?: string,
  profile?: OnboardingProfile | null,
): string {
  const name = ingredient.name;
  const product = productName ? ` from ${productName}` : "";

  if (ingredient.level === "hi") {
    const personal =
      profile?.digestion || profile?.bloating
        ? " If you have a sensitive gut, pay extra attention to bloating or discomfort over the next few hours."
        : "";
    return `You already had ${name}${product}. For most people a single serving isn't an emergency — drink water, eat normally at your next meal, and note any unusual digestion, skin, or energy changes.${personal} If you eat this often, compare labels next time or check alternatives on your scan.`;
  }

  if (ingredient.level === "med" || ingredient.level === "lo") {
    return `A typical serving with ${name}${product} is unlikely to cause problems for most people. Stay hydrated and notice how you feel over the next day — especially if you ate a large portion or several processed foods today. Next time, you can compare a similar product with fewer flagged additives.`;
  }

  return `Having ${name}${product} is generally nothing to worry about for most people. Continue your usual meals and hydration. If this product is part of your regular rotation, you're already making an informed choice by checking the label.`;
}

export async function fetchConsumedGuidance(
  ingredient: ProductIngredient,
  options?: {
    productName?: string;
    brandName?: string;
    profile?: OnboardingProfile | null;
    risks?: string[];
  },
): Promise<string> {
  const fallback = buildFallbackGuidance(
    ingredient,
    options?.productName,
    options?.profile,
  );

  if (!GROQ_API_KEY) return fallback;

  const profileBits = options?.profile
    ? [
        options.profile.goal && `Goal: ${options.profile.goal}`,
        options.profile.trigger && `Trigger: ${options.profile.trigger}`,
        options.profile.digestion && `Digestion: ${options.profile.digestion}`,
        options.profile.bloating && `Bloating: ${options.profile.bloating}`,
      ]
        .filter(Boolean)
        .join(". ")
    : "";

  const userContent = [
    `Ingredient: ${ingredient.name}`,
    `Risk level in this product: ${ingredient.badge || ingredient.level}`,
    options?.productName && `Product: ${options.brandName ? `${options.brandName} ` : ""}${options.productName}`,
    options?.risks?.length && `Known concerns: ${options.risks.join("; ")}`,
    profileBits && `User context: ${profileBits}`,
    "",
    "The user already consumed this. What should they do next?",
  ]
    .filter(Boolean)
    .join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(GROQ_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: GROQ_TEXT_MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        max_tokens: 220,
        temperature: 0.25,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) return fallback;

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text || text.length < 20) return fallback;
    return text.replace(/^["']|["']$/g, "");
  } catch {
    clearTimeout(timeout);
    return fallback;
  }
}
