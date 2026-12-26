import type { CatalogLookup, NutritionLookup } from "@ruokarytmi/core";
import type { Food } from "./food";
import type { Ingredient } from "./ingredient";

/**
 * The `NutritionLookup` core's planner uses, from the catalog and Fineli: nutrients per edible
 * gram (a food without data counts as 0, F12; values Fineli gives per weighed gram are divided by
 * the edible share), the ingredient's tags, Fineli's edible share and the piece weight. Throws on
 * a key that is not in the catalog.
 */
export function createNutritionLookup(catalog: Ingredient[], foods: Food[]): NutritionLookup {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const entries = new Map(
    catalog.map((ing) => {
      const food = byId.get(ing.fineliId);
      if (!food) throw new Error(`${ing.key}: Fineli id ${String(ing.fineliId)} not found`);
      const n = food.per100g;
      const per = ing.nutrientBasis === "asWeighed" ? food.ediblePct : 100;
      const entry = {
        kcalPerG: (n?.kcal ?? 0) / per,
        proteinPerG: (n?.proteinG ?? 0) / per,
        fatPerG: (n?.fatG ?? 0) / per,
        carbPerG: (n?.carbG ?? 0) / per,
        tags: { allergens: ing.allergens, vegan: ing.vegan, vegetarian: ing.vegetarian },
        ediblePct: food.ediblePct,
        ...(ing.piece && { pieceGrams: ing.piece.grams }),
      };
      return [ing.key, entry] as const;
    }),
  );
  return (key) => {
    const entry = entries.get(key);
    if (!entry) throw new Error(`unknown ingredient key ${key}`);
    return entry;
  };
}

/**
 * The `CatalogLookup` core's shopping list uses: the ingredient's store section and staple flag,
 * Fineli's edible share and the piece weight as bought. Throws on a key not in the catalog.
 */
export function createCatalogLookup(catalog: Ingredient[], foods: Food[]): CatalogLookup {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const entries = new Map(
    catalog.map((ing) => {
      const food = byId.get(ing.fineliId);
      if (!food) throw new Error(`${ing.key}: Fineli id ${String(ing.fineliId)} not found`);
      const entry = {
        section: ing.section,
        staple: ing.staple,
        ediblePct: food.ediblePct,
        ...(ing.piece && { pieceGrams: ing.piece.grams }),
      };
      return [ing.key, entry] as const;
    }),
  );
  return (key) => {
    const entry = entries.get(key);
    if (!entry) throw new Error(`unknown ingredient key ${key}`);
    return entry;
  };
}
