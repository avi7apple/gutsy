/** The answers offered in onboarding and in Profile > Your gut profile. One list for both. */
import type { OnboardingChipOption } from "@/components/onboarding/OnboardingChipGrid";
import type { OnboardingRowOption } from "@/components/onboarding/OnboardingRowList";

export const GOALS: OnboardingRowOption[] = [
  {
    id: "bloat",
    label: "Less bloating",
    sublabel: "Gums, sweeteners and other common culprits",
    icon: "water-outline",
  },
  {
    id: "digestion",
    label: "Better digestion",
    sublabel: "Fiber and how processed your food is",
    icon: "leaf-outline",
  },
  {
    id: "energy",
    label: "Steadier energy",
    sublabel: "Added sugar and refined carbs",
    icon: "flash-outline",
  },
  {
    id: "skin",
    label: "Clearer skin",
    sublabel: "Dairy, sugar and seed oils",
    icon: "sparkles-outline",
  },
  {
    id: "clean",
    label: "Fewer additives",
    sublabel: "Dyes, preservatives and emulsifiers",
    icon: "flask-outline",
  },
];

export const ALLERGIES: OnboardingChipOption[] = [
  { id: "milk", label: "Milk" },
  { id: "eggs", label: "Eggs" },
  { id: "peanuts", label: "Peanuts" },
  { id: "treenuts", label: "Tree nuts" },
  { id: "wheat", label: "Wheat" },
  { id: "soy", label: "Soy" },
  { id: "fish", label: "Fish" },
  { id: "shellfish", label: "Shellfish" },
  { id: "sesame", label: "Sesame" },
  { id: "none", label: "None" },
];

export const SENSITIVITIES: OnboardingRowOption[] = [
  {
    id: "lactose",
    label: "Lactose",
    sublabel: "Milk, cream, soft cheese",
    icon: "ice-cream-outline",
  },
  {
    id: "gluten",
    label: "Gluten",
    sublabel: "Celiac or sensitive",
    icon: "pizza-outline",
  },
  {
    id: "fodmap",
    label: "High-FODMAP foods",
    sublabel: "Onion, garlic, beans · common with IBS",
    icon: "nutrition-outline",
  },
  {
    id: "sweeteners",
    label: "Sweeteners",
    sublabel: "Sucralose, sorbitol, erythritol",
    icon: "cube-outline",
  },
  {
    id: "gums",
    label: "Gums and emulsifiers",
    sublabel: "Carrageenan, guar gum, polysorbate 80",
    icon: "flask-outline",
  },
  {
    id: "caffeine",
    label: "Caffeine",
    sublabel: "Coffee, energy drinks, some sodas",
    icon: "cafe-outline",
  },
  {
    id: "unsure",
    label: "Not sure yet",
    sublabel: "You can add these later",
    icon: "help-circle-outline",
  },
];

export const DIETS: OnboardingRowOption[] = [
  { id: "none", label: "No preference", icon: "restaurant-outline" },
  { id: "vegetarian", label: "Vegetarian", icon: "leaf-outline" },
  { id: "vegan", label: "Vegan", icon: "flower-outline" },
  { id: "gluten_free", label: "Gluten-free", icon: "ban-outline" },
  { id: "dairy_free", label: "Dairy-free", icon: "water-outline" },
  { id: "keto", label: "Keto / low-carb", icon: "flash-outline" },
];

/** Tap an answer in a multi-select. `noneId` ("None", "Not sure yet") and real answers exclude each other. */
export function toggleAnswer(picked: string[], id: string, noneId: string): string[] {
  if (picked.includes(id)) return picked.filter((p) => p !== id);
  return id === noneId ? [noneId] : [...picked.filter((p) => p !== noneId), id];
}
