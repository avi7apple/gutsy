/**
 * Shared scan result shape for photo and barcode flows.
 * Matches meal_scans columns and UI display.
 */
import type { ProductInsight } from "@/types/product-scan";

import type { ChainAllergen } from "@/lib/discover-menus/types";

export type ScanType = "photo" | "barcode" | "manual" | "chain_menu";

export type ProductPhotoCaptureMethod = "multi_step_product" | "instant_photo";

/**
 * One live camera frame read by the vision model in instant photo mode.
 * Fields are empty when that part of the package isn't visible in the frame.
 */
export interface InstantProductFrame {
  is_product: boolean;
  product_name: string;
  brand?: string;
  /** Flavor / variety as printed on the front, e.g. "Peanut Butter Dark Chocolate". */
  variant?: string;
  ingredients?: string;
  serving_size_g?: number;
  serving_size_display?: string;
  servings_per_container?: number;
  nutrition?: {
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    fiber_g?: number;
    sugar_g?: number;
    sodium_mg?: number;
    saturated_fat_g?: number;
  };
}

/** Instant photo mode: what the frames read so far, plus the frame used as the product photo. */
export interface InstantProductCapturePayload {
  frame: InstantProductFrame;
  image_url?: string;
  /** Set once Open Food Facts had no match for this name, so retries skip the lookup. */
  skip_db_match?: boolean;
}

export interface ProductPhotoCaptureImages {
  front?: string;
  ingredients?: string;
  nutrition?: string;
}

export interface ProductPhotoCapturePayload {
  front_base64: string;
  ingredients_base64: string;
  nutrition_base64: string;
  front_url?: string;
  ingredients_url?: string;
  nutrition_url?: string;
}

/** A chip sheet. `content` is the plain-text version; newer scans also carry the parts (lib/chip-explanations.ts). */
export interface ImpactLearnMore {
  title: string;
  content: string;
  points?: string[];
  balance?: string;
  forYou?: string[];
  tip?: string;
  note?: string;
}

export interface ScanAnalysis {
  summary: string;
  tips: string[];
  confidence?: number;
  /** How it may affect skin (short explanation) */
  skin?: string;
  /** How it may affect digestion/bloating */
  digestion?: string;
  /** How it may affect energy/mood */
  mood?: string;
  /** Detailed personalized descriptions for each impact */
  impactDetails?: {
    skin?: { description: string; learnMore?: ImpactLearnMore & { sensitivity?: string } };
    bloating?: { description: string; learnMore?: ImpactLearnMore & { timing?: string } };
    digestion?: { description: string; learnMore?: ImpactLearnMore };
    energy?: { description: string; learnMore?: ImpactLearnMore };
  };
  /** Bloat-specific AI content */
  bloatDetails?: {
    expectedTime?: string; // e.g., "4-6 hours from now"
    tip?: string; // e.g., "Drink 2 extra glasses of water today"
  };
  /** Goal-specific prediction card */
  goalPrediction?: {
    forecast?: Array<{ time: string; risk: string; description: string }>;
    improvements?: Array<{ action: string; newScore: string; impact: string }>;
  };
  /** Personalized insights */
  personalizedInsights?: Array<{
    type: "trigger" | "quick_win" | "pattern" | "great_choice";
    title: string;
    detail: string;
    tip?: string;
    stat?: string; // e.g., "78% bloat probability"
    swap?: { from: string; to: string; scoreChange: string };
    progress?: { current: number; total: number; unlock?: string };
  }>;
  /** Make it better options */
  improvementOptions?: {
    urgency?: string; // e.g., "You can still modify your order!"
    option1?: {
      title: string;
      time: string;
      skips: string[];
      keeps: string[];
      results: { bloat: string; skin?: string; energy?: string };
    };
    option2?: {
      title: string;
      mealName: string;
      mealImage?: string;
      scores: { bloat: string; skin: string; energy: string };
      testimonial?: string;
    };
  };
  /** Timing insights */
  timingInsights?: {
    currentTime?: string;
    idealTimes?: Array<{ meal: string; time: string; note: string }>;
    currentStatus?: string; // e.g., "1h 47min past ideal"
    whyMatters?: string;
    premiumNote?: string;
  };
  /** Nutrition context */
  nutritionContext?: {
    goalContext?: Array<{ nutrient: string; value: string; status: "high" | "moderate" | "good"; reason: string }>;
    optimalRanges?: Array<{ nutrient: string; range: string }>;
  };
  /** Serving size as displayed on label (e.g. "1 pack (85g)", "1 cup (240ml)") — from vision */
  serving_size_display?: string;
  /** Servings per container — from vision */
  servings_per_container?: number;
  /** Health-focused product scan payload (barcode / packaged product) */
  productInsight?: ProductInsight;
  /** Cached LLM ingredient analysis for Ingredients tab */
  ingredientAnalysis?: {
    items: Array<{
      displayName: string;
      impact: "negative" | "moderate" | "positive" | "neutral";
      whyMatters: string;
      tier?: "main" | "supporting" | "micro";
      estimatedGrams?: number;
    }>;
    redCount: number;
    yellowCount: number;
    greenCount: number;
    tierCounts?: {
      main: number;
      supporting: number;
      micro: number;
    };
  };
}

export interface ScanNutrition {
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
  sugar_g?: number;
  sodium_mg?: number;
  [key: string]: number | undefined;
}

export interface ScanResult {
  scan_type: ScanType;
  food_name: string;
  /** Full product name (e.g. "Lay's Classic Potato Chips") for barcode scans */
  product_name?: string;
  /** Brand/manufacturer (e.g. "Frito-Lay") for barcode scans */
  manufacturer?: string;
  identified_foods: string[];
  /** Overall gut-health score 0–100 (for display as "Gut score") */
  gut_score?: number;
  bloat_score: number; // 0-10 (higher = less bloating)
  skin_score: number; // 0-10
  energy_score: number; // 0-10
  digestion_score: number; // 0-10
  analysis: ScanAnalysis;
  nutrition: ScanNutrition;
  ai_confidence?: number;
  /** Score reliability: high = full nutrition + ingredients; medium/low = limited data */
  confidence?: "high" | "medium" | "low";
  barcode?: string;
  /** Curated chain menu identity when scan_type is chain_menu */
  chain_id?: string;
  menu_item_id?: string;
  /** Official nutrition/ingredient page for chain menu items */
  source_url?: string;
  /** Official allergen flags from chain menu data */
  chain_allergens?: ChainAllergen[];
  image_url?: string;
  image_storage_path?: string;
  /** All captured label photos for multi-step product scans */
  image_urls?: ProductPhotoCaptureImages;
  /** How the photo scan was captured */
  capture_method?: ProductPhotoCaptureMethod;
  /** Parsed ingredients list (e.g. from barcode product data) */
  ingredients?: string[];
  /** Not finished yet: the score, flags and ingredients are final, some text may still be loading. */
  analysis_pending?: boolean;
  /** With `analysis_pending`: which rows of the product card still show a loading state. */
  analysis_waiting?: AnalysisWaiting;
}

/** The parts of a product page that come from outside services and can arrive after the rest. */
export type AnalysisWaiting = { summary: boolean; recall: boolean };

/** Request body for analyze-scan */
export interface AnalyzeScanRequest {
  scan_type: "photo" | "barcode" | "chain_menu";
  image_url?: string;
  /** Base64 image when not uploading to storage (legacy single-image; unused) */
  image_base64?: string;
  /** Multi-step packaged product photo capture */
  productPhotoCapture?: ProductPhotoCapturePayload;
  /** Instant (no-button) photo capture — takes priority over productPhotoCapture */
  productInstantCapture?: InstantProductCapturePayload;
  barcode?: string;
  /** Built ahead of time (lib/preload): lets anything the user is waiting on go first. */
  background?: boolean;
  /** Curated Discover product identity — pins name/brand when barcode maps to the wrong OFF item */
  curated_product?: {
    name: string;
    brand: string;
  };
  /** Pinned display from Discover list — keeps score + image identical to browse UI */
  curated_display?: {
    imageUrl?: string;
    gutScore?: number;
    bloatScore?: number;
    skinScore?: number;
    digestionScore?: number;
    energyScore?: number;
    confidence?: "high" | "medium" | "low";
  };
  /** Curated chain menu identity (Discover Menu tab) */
  chain_id?: string;
  menu_item_id?: string;
}

export type PhotoWizardStep = 1 | 2 | 3;

export type PhotoStepValidationResult = {
  valid: boolean;
  warning?: string;
};
