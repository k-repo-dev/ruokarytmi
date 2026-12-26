import {
  dayTotals,
  type DayTotals,
  isRanged,
  type NutritionLookup,
  type PlannedMeal,
  type Recipe,
} from "@ruokarytmi/core";
import type { Ingredient, Names } from "@ruokarytmi/fooddb";
import type { Language } from "../language";

/**
 * Whether a card says "AI-translated" (R4): only for the Finnish and Swedish texts, which are
 * translated from English, until they are reviewed. The English texts are the originals.
 */
export function showsAiTranslated(recipe: Recipe, lang: Language): boolean {
  return lang !== "en" && !recipe.reviewed[lang];
}

/** A meal's kcal and macros, counted the way the planner counts them. */
export function mealTotals(meal: PlannedMeal, recipe: Recipe, lookup: NutritionLookup): DayTotals {
  return dayTotals([{ recipe, pieces: meal.pieces }], [meal.grams], lookup);
}

export type Amount =
  { kind: "grams"; grams: number } | { kind: "pieces"; count: number } | { kind: "toTaste" };

export type Note =
  { kind: "cooked"; grams: number } | { kind: "edible" } | { kind: "bought"; grams: number };

export interface IngredientRow {
  key: string;
  names: Names;
  amount: Amount;
  note: Note | null;
}

/**
 * The rows of a meal card: each ingredient's name, amount and note. Grams are raw or dry and
 * edible (R10); a cooked weight is shown for dry goods, rounded to 10 g; pieces show what they
 * weigh as bought.
 */
export function ingredientRows(
  meal: PlannedMeal,
  recipe: Recipe,
  catalog: ReadonlyMap<string, Ingredient>,
  lookup: NutritionLookup,
): IngredientRow[] {
  return recipe.ingredients.map((ing) => {
    const item = catalog.get(ing.key);
    if (!item) throw new Error(`unknown ingredient ${ing.key}`);
    const { ediblePct, pieceGrams } = lookup(ing.key);
    if (isRanged(ing)) {
      const grams = meal.grams[ing.key] ?? 0;
      const note: Note | null =
        item.cookedFactor !== undefined
          ? { kind: "cooked", grams: Math.round((grams * item.cookedFactor) / 10) * 10 }
          : ediblePct < 100
            ? { kind: "edible" }
            : null;
      return { key: ing.key, names: item.names, amount: { kind: "grams", grams }, note };
    }
    if ("pieces" in ing) {
      const count = meal.pieces[ing.key] ?? 0;
      const note: Note | null =
        pieceGrams === undefined ? null : { kind: "bought", grams: Math.round(count * pieceGrams) };
      return { key: ing.key, names: item.names, amount: { kind: "pieces", count }, note };
    }
    return { key: ing.key, names: item.names, amount: { kind: "toTaste" }, note: null };
  });
}
