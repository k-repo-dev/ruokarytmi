import type { Exclusions, Recipe } from "@ruokarytmi/core";
import { z } from "zod";
import { type DraftResult, parseAnswer, recipeTextShape } from "./draft";
import type { TranslationLang } from "./generator";
import { scanForExclusions } from "./scan";

const TranslationSchema = z.object(recipeTextShape);

/**
 * Checks an AI translation and puts it in the recipe (R7): the shape, a translated text for each
 * step, and no excluded food named in the new language (R9). The language stays unreviewed.
 */
export function validateTranslation(
  raw: unknown,
  recipe: Recipe,
  lang: TranslationLang,
  exclusions: Exclusions,
): DraftResult {
  const answer = TranslationSchema.safeParse(parseAnswer(raw));
  if (!answer.success) return { ok: false, reason: "invalid_translation" };
  const { title, steps } = answer.data;
  const source = recipe.steps.en;
  if (steps.length !== source.length || steps.some((s, i) => s === source[i])) {
    return { ok: false, reason: "invalid_translation" };
  }
  if (scanForExclusions([title, ...steps].join("\n"), exclusions, lang).length > 0) {
    return { ok: false, reason: "excluded_text" };
  }
  return {
    ok: true,
    recipe: {
      ...recipe,
      names: { ...recipe.names, [lang]: title },
      steps: { ...recipe.steps, [lang]: steps },
    },
  };
}
