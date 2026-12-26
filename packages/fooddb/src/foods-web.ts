import type { FoodsFile } from "./food";
import type { Ingredient } from "./ingredient";

/** The browser's food data must stay under this size (#16). */
export const WEB_FOODS_MAX_BYTES = 200_000;

/**
 * The Fineli foods the catalog maps to, for the browser: recipes use only catalog keys, so the
 * web build never needs the whole `foods.json`. Sorted by id.
 */
export function webFoods(file: FoodsFile, catalog: Ingredient[]): FoodsFile {
  const ids = new Set(catalog.map((i) => i.fineliId));
  return {
    release: file.release,
    foods: file.foods.filter((f) => ids.has(f.id)).sort((a, b) => a.id - b.id),
  };
}
