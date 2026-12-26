export const LANGUAGES = ["fi", "sv", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Where the chosen language is kept between visits (U4). */
export const LANGUAGE_STORAGE_KEY = "ruokarytmi.language";

const isLanguage = (value: string | null): value is Language => LANGUAGES.some((l) => l === value);

/**
 * The UI language (U4): the saved choice if valid, else the first browser language that is fi, sv
 * or en (region ignored: "sv-FI" → sv), else English.
 */
export function pickLanguage(saved: string | null, browser: readonly string[]): Language {
  if (isLanguage(saved)) return saved;
  for (const tag of browser) {
    const base = tag.toLowerCase().split("-")[0] ?? "";
    if (isLanguage(base)) return base;
  }
  return "en";
}
