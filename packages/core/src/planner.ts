import {
  type Allergen,
  type MealSlot,
  type NutritionLookup,
  type Recipe,
  recipeTags,
} from "./recipe";

/**
 * Mulberry32: a small, fast seeded generator (P10). The same seed always gives the same
 * sequence of numbers in [0, 1); the seed is taken as an unsigned 32-bit integer.
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Diet = "omnivore" | "vegetarian" | "vegan";

export interface Exclusions {
  allergens: Allergen[];
  diet: Diet;
}

/**
 * The recipes a slot may use (D8): the slot matches, no excluded allergen is in the recipe's
 * derived tags, and the diet fits (vegan needs a vegan recipe, vegetarian a vegetarian one).
 * Keeps the library's order.
 */
export function eligibleRecipes(
  recipes: Recipe[],
  slot: MealSlot,
  exclusions: Exclusions,
  lookup: NutritionLookup,
): Recipe[] {
  return recipes.filter((recipe) => {
    if (!recipe.slots.includes(slot)) return false;
    const tags = recipeTags(recipe, lookup);
    if (tags.allergens.some((a) => exclusions.allergens.includes(a))) return false;
    if (exclusions.diet === "vegan") return tags.vegan;
    if (exclusions.diet === "vegetarian") return tags.vegetarian;
    return true;
  });
}
