/**
 * "Where do you shop for groceries?" — asked in onboarding just before diet.
 *
 * The answer is saved with the other onboarding answers (onboarding_country,
 * copied to user_profiles.onboarding.country) and sent to analytics, so we can
 * see which country to add next. Products stay US for everyone until another
 * market exists: see marketForCountry in lib/market.ts.
 */
import { getLocales } from "expo-localization";

export type CountryOption = { code: string; label: string; flag: string };

/** "Somewhere else": a country we don't list. */
export const OTHER_COUNTRY = "OTHER";

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: "US", label: "United States", flag: "🇺🇸" },
  { code: "CA", label: "Canada", flag: "🇨🇦" },
  { code: "GB", label: "United Kingdom", flag: "🇬🇧" },
  { code: "AU", label: "Australia", flag: "🇦🇺" },
  { code: "IN", label: "India", flag: "🇮🇳" },
  { code: OTHER_COUNTRY, label: "Somewhere else", flag: "🌍" },
];

/** The phone's region (ISO 3166 code, e.g. "GB"), or null if it can't be read. */
export function deviceRegion(): string | null {
  try {
    const region = getLocales()[0]?.regionCode;
    return region ? region.toUpperCase() : null;
  } catch {
    return null;
  }
}

/**
 * The option picked before the user taps anything: the phone's region if it's
 * on the list, "Somewhere else" for any other known region, else the US.
 */
export function defaultCountry(region: string | null = deviceRegion()): string {
  if (!region) return "US";
  return COUNTRY_OPTIONS.some((o) => o.code === region) ? region : OTHER_COUNTRY;
}

export function countryLabel(code: string | null | undefined): string | null {
  return COUNTRY_OPTIONS.find((o) => o.code === code)?.label ?? null;
}
