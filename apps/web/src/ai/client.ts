import {
  eligibleRecipes,
  type GenerateRecipeRequest,
  type NutritionLookup,
  type Recipe,
  RecipeSchema,
} from "@ruokarytmi/core";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { z } from "zod";
import { rememberLeft } from "./generations";

/**
 * What came of a request: a recipe; `none`, when this one failed but another may work; or
 * `unavailable`, when asking again now is pointless (offline, timed out, or no quota left).
 */
export type Answer =
  { kind: "recipe"; recipe: Recipe } | { kind: "none" } | { kind: "unavailable" };

const AnswerSchema = z.object({ recipe: RecipeSchema });

/** Whether the recipe is what was asked for; the diet and allergens are checked again (D8). */
function answers(recipe: Recipe, req: GenerateRecipeRequest, lookup: NutritionLookup): boolean {
  const allowed = new Set(req.allowedIngredientKeys);
  return (
    recipe.source === "generated" &&
    recipe.id.startsWith("generated-") &&
    recipe.ingredients.every((i) => allowed.has(i.key)) &&
    eligibleRecipes([recipe], req.slot, req.exclusions, lookup).length > 0
  );
}

/** Asks the API for one recipe (S6, R6). Never throws: every failure means "use the library". */
export async function requestRecipe(
  req: GenerateRecipeRequest,
  signal: AbortSignal,
): Promise<Answer> {
  if (!navigator.onLine) return { kind: "unavailable" };
  try {
    const res = await fetch("/api/recipes/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal,
    });
    rememberLeft(res.headers.get("X-Generations-Left"));
    if (!res.ok) return { kind: "unavailable" };
    const body = AnswerSchema.safeParse(await res.json());
    return body.success && answers(body.data.recipe, req, nutritionLookup)
      ? { kind: "recipe", recipe: body.data.recipe }
      : { kind: "none" };
  } catch {
    return { kind: "unavailable" };
  }
}
