import { pieceCombinations, isRanged, type PlannedMeal, type Recipe } from "@ruokarytmi/core";
import { type PlanRecord, storage } from "../storage";

export interface SavedData {
  recipes: Recipe[];
  plans: PlanRecord[];
}

export async function savedLoader(): Promise<SavedData> {
  const [recipes, plans] = await Promise.all([storage.list("savedRecipes"), storage.list("plans")]);
  return { recipes, plans };
}

/** The recipe at its base grams, with each piece item at its lower-middle option (#12). */
export function baseMeal(recipe: Recipe): PlannedMeal {
  return {
    slot: recipe.slots[0] ?? "snack",
    recipeId: recipe.id,
    pieces: pieceCombinations([{ recipe }], 0)[0]?.[0] ?? {},
    grams: Object.fromEntries(recipe.ingredients.filter(isRanged).map((i) => [i.key, i.baseG])),
  };
}

/** Whether a stored plan has a meal of this recipe; removing it would leave the meal empty. */
export function usedInPlan(plans: PlanRecord[], recipeId: string): boolean {
  return plans.some((p) => p.plan.days.some((d) => d.meals.some((m) => m.recipeId === recipeId)));
}
