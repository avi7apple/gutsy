# Onboarding Flow

This document describes the **scan-first** onboarding flow in the Gutsy app: screen order, data collected, and where it is stored.

## Entry point

- **App index** (`app/index.tsx`) redirects new users to `/onboarding/welcome`.
- On cold start, `app/index.tsx` also captures marketing scan deep links (see "Ad deep links" below) before routing.
- Onboarding screens live under `app/onboarding/` and use a **Stack** layout with no header and slide-from-right animation.

---

## Screen flow (order)

```
welcome → scan-primer → scan → (scan result) → personalize-intro
    → goal → triggers → bloating → processed-food → profile-ready
    → /try-free → reminder-promise → trial-timeline → create-account / paywall
```

The first product **scan happens up front** (step 2). The 4-question profile block runs **after** the user has seen a real scan result, then leads into the existing paywall funnel.

| Step | Screen | Route | What it does |
|------|--------|--------|--------------|
| 1 | **Welcome** | `/onboarding/welcome` | Entry: logo, tagline “Scan any product. Know what’s really in it.”, **Get Started** → scan-primer, **Sign in** sheet. If a marketing scan deep link is pending, replaces straight to `/onboarding/scan`. |
| 2 | **Scan primer** | `/onboarding/scan-primer` | One-screen education: animated scanner + 3 value props (scan barcode, decode ingredients, personal impact). **Scan a product** → scan. |
| 3 | **Scan** | `/onboarding/scan` | `ScanScreenContent` (variant `onboarding`). Reads optional `barcode` / `hookIngredient` params. After result, **Continue** or **Skip for now** → personalize-intro. |
| 4 | **Personalize intro** | `/onboarding/personalize-intro` | Bridge after the scan wow-moment. **Continue** → goal. |
| 5 | **Goal** (1/4) | `/onboarding/goal` | One primary goal: Reduce bloating, Clear skin, More energy, Better digestion, Eat cleaner. Saves **goal**, then → triggers. |
| 6 | **Triggers** (2/4) | `/onboarding/triggers` | Multi-select (with “Not sure yet”). Saves **trigger** (first selected), then → bloating. |
| 7 | **Bloating** (3/4) | `/onboarding/bloating` | Frequency single-choice. Saves **bloating**, then → processed-food. |
| 8 | **Processed food** (4/4) | `/onboarding/processed-food` | Frequency single-choice. Saves **processedFood**, then → profile-ready. |
| 9 | **Profile ready** | `/onboarding/profile-ready` | Recap card (goal, trigger, bloating, processed) + benefits. **Continue** → `/try-free` (saves funnel step). |

After `profile-ready`, the existing paywall funnel runs unchanged: `try-free → reminder-promise → trial-timeline → create-account / paywall`.

**Completion marker:** onboarding is considered complete once `onboarding_goal` is saved (read by `app/index.tsx` and `lib/auth.ts` `finalizePostAuth`).

---

## Ad deep links

Marketing CTAs can deep link directly to a product scan:

```
gutsy://onboarding/scan?barcode=028400090000&hookIngredient=Red%2040
gutsy://scan?barcode=028400090000&hookIngredient=Red%2040
```

- `app/index.tsx` parses the URL (`lib/pending-deeplink.ts`) and stores it.
- `app/onboarding/welcome.tsx` consumes it on mount and replaces to `/onboarding/scan` with the params (skipping the primer).
- `app/onboarding/scan.tsx` forwards `barcode` (auto-scan) and `hookIngredient` to `ScanScreenContent`.
- `hookIngredient` flows to `ProductInfoCard`, which (via `lib/scan-hook-highlight.ts`) shows a lead callout naming the ingredient if it appears in the product — so the scan result confirms exactly what the ad said.

---

## Stored profile (`lib/onboarding-storage.ts`)

The active scan-first flow persists (AsyncStorage):

| Key | Set on screen | Example value |
|-----|----------------|----------------|
| `onboarding_goal` | goal | `"Reduce bloating"` |
| `onboarding_trigger` | triggers | `"Dairy products"` |
| `onboarding_bloating` | bloating | `"Several times a week"` |
| `onboarding_processed_food` | processed-food | `"A few times a week"` |

`getOnboardingProfile()` still returns all profile fields (including legacy `skinConcern`, `skinType`, `water`, `skinFeel`, `digestion`, `energyMood`) used by the scan flow for scores and insights; the scan-first flow simply collects fewer of them.

---

## UI details

- **Shared components:** `components/onboarding/OnboardingScreenLayout.tsx` (header + progress + animated title/body + sticky footer) and `components/onboarding/OnboardingOptionCard.tsx` (selectable card with haptics) back the profile screens.
- **Progress bar:** Shown on the 4 profile screens (goal/triggers/bloating/processed-food) as step X of `ONBOARDING_TOTAL_STEPS` (= 4 in `constants/theme.ts`).
- **Palette:** `#FAF8F3` background, `#325C3A` primary, `#8EB66D` accent, Manrope fonts via `rf()`/`rs()`.
- **Animations:** Each screen uses staggered Reanimated entrances.

---

## Cut from the active flow (files kept for reference)

`analyze-first`, `skin-feel`, `digestion`, `energy-mood`, `success`, `gender`, `age`, `activity`, `skin-concerns`, `water`, `skin-type`, `creating-profile`, `all-set`, plus `app/gut-score.tsx` and `app/improve-gut.tsx` are no longer routed in the scan-first funnel.

---

## File reference

| File | Purpose |
|------|--------|
| `app/index.tsx` | Startup router + scan deep-link capture |
| `app/onboarding/_layout.tsx` | Stack, no header, slide animation |
| `app/onboarding/welcome.tsx` | Entry + Get Started / Sign in + deep-link consume |
| `app/onboarding/scan-primer.tsx` | Pre-scan education → scan |
| `app/onboarding/scan.tsx` | Scan (forwards barcode/hookIngredient) |
| `app/onboarding/personalize-intro.tsx` | Bridge after scan → goal |
| `app/onboarding/goal.tsx` | Primary goal → save goal, push triggers |
| `app/onboarding/triggers.tsx` | Triggers (multi) → save trigger, push bloating |
| `app/onboarding/bloating.tsx` | Bloating frequency → save bloating, push processed-food |
| `app/onboarding/processed-food.tsx` | Processed-food frequency → save, push profile-ready |
| `app/onboarding/profile-ready.tsx` | Recap + benefits → `/try-free` |
| `components/onboarding/OnboardingScreenLayout.tsx` | Shared screen scaffold |
| `components/onboarding/OnboardingOptionCard.tsx` | Shared selectable option card |
| `lib/pending-deeplink.ts` | Parse/store/consume marketing scan deep links |
| `lib/scan-hook-highlight.ts` | Hook-ingredient lead sentence for scan results |
| `lib/onboarding-storage.ts` | AsyncStorage read/write for profile fields |
