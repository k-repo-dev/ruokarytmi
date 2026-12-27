import type { Allergen, Diet, Exclusions } from "@ruokarytmi/core";
import { allergenWords, type WordGroup, type WordList } from "@ruokarytmi/fooddb/allergen-words";

type Lang = "fi" | "sv" | "en";

/** What a diet forbids, besides the user's own allergens. */
const DIET_GROUPS: Record<Diet, WordGroup[]> = {
  omnivore: [],
  vegetarian: ["meat", "fish", "crustaceans", "molluscs"],
  vegan: ["meat", "fish", "crustaceans", "molluscs", "milk", "eggs", "honey"],
};

/** Whole words only; `*` in a word list stands for any letters. */
function matcher(phrases: string[]): RegExp {
  const any = phrases.map((p) => p.replaceAll("*", "\\p{L}*")).join("|");
  return new RegExp(`(?<!\\p{L})(?:${any})(?!\\p{L})`, "gu");
}

function names(text: string, { words, except }: WordList): boolean {
  const rest = except.length > 0 ? text.replace(matcher(except), " | ") : text;
  return matcher(words).test(rest);
}

function scan<G extends WordGroup>(text: string, groups: readonly G[], lang: Lang): G[] {
  const plain = text.normalize("NFC").toLowerCase().replace(/\s+/g, " ");
  return groups.filter((g) => names(plain, allergenWords[g][lang]));
}

/** The allergens of `allergens` that the text names (R9), from the word list for its language. */
export function scanForAllergens(text: string, allergens: Allergen[], lang: Lang): Allergen[] {
  return scan(text, allergens, lang);
}

/** Everything the text names that the user's allergens or diet exclude (D8). */
export function scanForExclusions(text: string, exclusions: Exclusions, lang: Lang): WordGroup[] {
  const groups = new Set([...exclusions.allergens, ...DIET_GROUPS[exclusions.diet]]);
  return scan(text, [...groups], lang);
}
