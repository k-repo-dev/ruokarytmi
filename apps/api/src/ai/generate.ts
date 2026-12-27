import type { GenerateRecipeRequest, NutritionLookup, Recipe } from "@ruokarytmi/core";
import type { Ingredient } from "@ruokarytmi/fooddb";
import { type DraftResult, validateDraft } from "./draft";
import type { RecipeGenerator } from "./generator";
import { usableIngredients } from "./prompt";
import { validateTranslation } from "./translation";

/** One try and one retry (R6). */
const ATTEMPTS = 2;

async function attempt(
  req: GenerateRecipeRequest,
  generator: RecipeGenerator,
  lookup: NutritionLookup,
  catalog: Ingredient[],
): Promise<DraftResult> {
  const draft = validateDraft(await generator.draft(req), req, lookup, catalog);
  if (!draft.ok || req.lang === "en") return draft;
  const translated = await generator.translate(draft.recipe, req.lang);
  return validateTranslation(translated, draft.recipe, req.lang, req.exclusions);
}

/**
 * A validated recipe for the request, with its text also in the request's language; null when
 * there is nothing to build one from, or when both attempts fail.
 */
export async function generateRecipe(
  req: GenerateRecipeRequest,
  generator: RecipeGenerator,
  lookup: NutritionLookup,
  catalog: Ingredient[],
): Promise<Recipe | null> {
  const usable = usableIngredients(req, catalog);
  if (!usable.some((i) => i.role === "protein" || i.role === "carb")) return null;
  for (let i = 0; i < ATTEMPTS; i++) {
    try {
      const result = await attempt(req, generator, lookup, catalog);
      if (result.ok) return result.recipe;
      console.warn("generated recipe rejected:", result.reason);
    } catch (error) {
      console.error("recipe generation failed", error);
    }
  }
  return null;
}
