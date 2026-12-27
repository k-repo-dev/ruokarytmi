import {
  ALLERGENS,
  isRanged,
  MEAL_SLOTS,
  type MealSlot,
  type NutritionLookup,
  type Recipe,
  recipeTags,
  unknownKeys,
} from "@ruokarytmi/core";

export type RecipeLintRule =
  "unknown-key" | "range-step" | "kcal-range" | "coverage" | "allergen-coverage";

export interface RecipeLintIssue {
  /** The recipe id, or the slot for a coverage issue. */
  id: string;
  rule: RecipeLintRule;
  message: string;
}

/** R2: recipes per slot and diet. Vegan recipes count as vegetarian, and every recipe as omnivore. */
export const COVERAGE = {
  main: { perDiet: 5, meatOrFish: 3 },
  snack: { perDiet: 7, meatOrFish: 0 },
} as const;

/** Recipes each diet must keep per slot with any one allergen left out (#57). */
export const MIN_WITHOUT_ALLERGEN = 3;

/** Sensible ranges: the kcal of a portion with every amount at its minimum and at its maximum. */
export const KCAL_BOUNDS = {
  main: { allMinAtMost: 400, allMaxAtLeast: 700 },
  snack: { allMinAtMost: 150, allMaxAtLeast: 300 },
} as const;

const kind = (slot: MealSlot) => (slot === "snack" ? "snack" : "main");

/** A range #11's 5 g rounding can show as is: it holds a multiple of 5, or is one whole number. */
export function roundableRange(minG: number, maxG: number): boolean {
  return Math.ceil(minG / 5) * 5 <= maxG || (minG === maxG && Number.isInteger(minG));
}

/** The kcal of a portion with every ranged amount and piece count at its minimum or maximum. */
export function extremeKcal(recipe: Recipe, lookup: NutritionLookup, at: "min" | "max"): number {
  let kcal = 0;
  for (const ing of recipe.ingredients) {
    const n = lookup(ing.key);
    if (isRanged(ing)) kcal += n.kcalPerG * (at === "min" ? ing.minG : ing.maxG);
    else if ("pieces" in ing) {
      const count = at === "min" ? Math.min(...ing.pieces) : Math.max(...ing.pieces);
      kcal += (n.kcalPerG * count * (n.pieceGrams ?? 0) * n.ediblePct) / 100;
    }
  }
  return kcal;
}

/** What breaks `KCAL_BOUNDS` for each kind of slot the recipe has; empty when it fits (#15). */
export function kcalRangeProblems(recipe: Recipe, lookup: NutritionLookup): string[] {
  const min = extremeKcal(recipe, lookup, "min");
  const max = extremeKcal(recipe, lookup, "max");
  return [...new Set(recipe.slots.map(kind))].flatMap((k) => {
    const { allMinAtMost, allMaxAtLeast } = KCAL_BOUNDS[k];
    if (min <= allMinAtMost && max >= allMaxAtLeast) return [];
    return `${k}: ${min.toFixed(0)}–${max.toFixed(0)} kcal; needs ≤ ${String(allMinAtMost)} to ≥ ${String(allMaxAtLeast)}`;
  });
}

/**
 * The library lint (#15): catalog keys, roundable ranges, sensible kcal ranges per slot, and
 * coverage per slot and diet (R2), also with any one allergen left out (#57). Returns every issue; an empty list means the library passes.
 */
export function lintRecipes(
  recipes: Recipe[],
  known: (key: string) => boolean,
  lookup: NutritionLookup,
): RecipeLintIssue[] {
  const issues: RecipeLintIssue[] = [];
  const valid: Recipe[] = [];
  for (const r of recipes) {
    const fail = (rule: RecipeLintRule, message: string) =>
      issues.push({ id: r.id, rule, message });
    const unknown = unknownKeys(r, known);
    if (unknown.length > 0) {
      fail("unknown-key", `ingredients not in the catalog: ${unknown.join(", ")}`);
      continue;
    }
    valid.push(r);
    for (const ing of r.ingredients) {
      if (isRanged(ing) && !roundableRange(ing.minG, ing.maxG)) {
        fail(
          "range-step",
          `${ing.key} ${String(ing.minG)}–${String(ing.maxG)} g holds no multiple of 5 g`,
        );
      }
    }
    for (const message of kcalRangeProblems(r, lookup)) fail("kcal-range", message);
  }
  // Leaving out an allergen that no recipe has changes nothing, so only the used ones matter.
  const used = new Set(valid.flatMap((r) => recipeTags(r, lookup).allergens));
  for (const slot of MEAL_SLOTS) {
    const inSlot = valid.filter((r) => r.slots.includes(slot)).map((r) => recipeTags(r, lookup));
    const need = COVERAGE[kind(slot)];
    const counts = {
      vegan: inSlot.filter((t) => t.vegan).length,
      vegetarian: inSlot.filter((t) => t.vegetarian).length,
      omnivore: inSlot.length,
      meatOrFish: inSlot.filter((t) => !t.vegetarian).length,
    };
    for (const diet of ["vegan", "vegetarian", "omnivore"] as const) {
      if (counts[diet] < need.perDiet) {
        issues.push({
          id: slot,
          rule: "coverage",
          message: `${String(counts[diet])} ${diet} recipes; needs ${String(need.perDiet)}`,
        });
      }
    }
    for (const diet of ["vegan", "vegetarian", "omnivore"] as const) {
      const fits = diet === "omnivore" ? inSlot : inSlot.filter((t) => t[diet]);
      for (const allergen of ALLERGENS.filter((a) => used.has(a))) {
        const left = fits.filter((t) => !t.allergens.includes(allergen)).length;
        if (left < MIN_WITHOUT_ALLERGEN) {
          issues.push({
            id: slot,
            rule: "allergen-coverage",
            message: `${String(left)} ${diet} recipes without ${allergen}; needs ${String(MIN_WITHOUT_ALLERGEN)}`,
          });
        }
      }
    }
    if (counts.meatOrFish < need.meatOrFish) {
      issues.push({
        id: slot,
        rule: "coverage",
        message: `${String(counts.meatOrFish)} with meat or fish; needs ${String(need.meatOrFish)}`,
      });
    }
  }
  return issues;
}
