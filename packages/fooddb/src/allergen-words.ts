import { ALLERGENS, type Allergen, type Langs } from "@ruokarytmi/core";
import { z } from "zod";
import allergenWordsJson from "../data/allergen-words.json" with { type: "json" };

/** The allergens, and the two other things a diet forbids: meat (vegetarian) and honey (vegan). */
export type WordGroup = Allergen | "meat" | "honey";

/**
 * Whole words or phrases that name something; `*` stands for any letters, so `*mjölk*` matches
 * "lättmjölken". `except` lists phrases that contain a word but don't mean it: "coconut milk".
 * Never a free-from claim ("gluten-free"): the AI text must not make one.
 */
export interface WordList {
  words: string[];
  except: string[];
}

export type AllergenWords = Record<WordGroup, Langs<WordList>>;

const phrase = z.string().regex(/^[\p{Ll}*]+(?:[ -][\p{Ll}*]+)*$/u);
const WordListSchema = z.strictObject({
  words: z.array(phrase).min(1),
  except: z.array(phrase),
});

/** Validates `data/allergen-words.json`: every group, in every language. */
export const AllergenWordsSchema: z.ZodType<AllergenWords> = z.record(
  z.enum([...ALLERGENS, "meat", "honey"]),
  z.strictObject({ fi: WordListSchema, sv: WordListSchema, en: WordListSchema }),
);

/** The words that name each allergen, meat and honey. Not in the index: the web app has no use for it. */
export const allergenWords = AllergenWordsSchema.parse(allergenWordsJson);
