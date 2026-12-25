import {
  type DailyTargets,
  type DayMeal,
  type DaySolution,
  type DayTotals,
  type DayWeights,
  solveDay,
} from "./dayLp";
import { isRanged, type NutritionLookup, type Recipe } from "./recipe";

/** A planned meal: the recipe and its chosen piece counts. */
export type PlannedMealInput = DayMeal;

/** Above this many piece combinations, each piece item takes its middle option (P6). */
export const MAX_PIECE_COMBINATIONS = 16;

/**
 * Every combination of the day's piece options (P6). A combination holds one pieces record per
 * meal, ready to use as that meal's `pieces`, in meal order. With more than `cap` combinations,
 * the only combination returned gives each piece item its lower-middle option ([2, 3] → 2).
 */
export function pieceCombinations(
  meals: { recipe: Recipe }[],
  cap = MAX_PIECE_COMBINATIONS,
): Record<string, number>[][] {
  const slots = meals.flatMap(({ recipe }, meal) =>
    recipe.ingredients.flatMap((i) =>
      "pieces" in i ? [{ meal, key: i.key, options: i.pieces }] : [],
    ),
  );
  const empty = () => meals.map((): Record<string, number> => ({}));
  const count = slots.reduce((n, s) => n * s.options.length, 1);
  if (count > cap) {
    const middle = empty();
    for (const s of slots) {
      const m = middle[s.meal];
      if (m) m[s.key] = s.options[Math.floor((s.options.length - 1) / 2)] ?? 0;
    }
    return [middle];
  }
  let combos = [empty()];
  for (const s of slots) {
    combos = combos.flatMap((combo) =>
      s.options.map((option) =>
        combo.map((p, m) => (m === s.meal ? { ...p, [s.key]: option } : p)),
      ),
    );
  }
  return combos;
}

/**
 * Solves the day once per piece combination and keeps the solution with the lowest objective
 * (P6); the first combination wins a tie. `pieces` is the winning combination, or the first one
 * when every combination is infeasible.
 */
export function solveDayWithPieces(
  targets: DailyTargets,
  meals: { recipe: Recipe }[],
  lookup: NutritionLookup,
  weights?: DayWeights,
): { solution: DaySolution; pieces: Record<string, number>[] } {
  const combos = pieceCombinations(meals);
  let best: { solution: DaySolution; pieces: Record<string, number>[] } = {
    solution: { status: "infeasible" },
    pieces: combos[0] ?? [],
  };
  for (const pieces of combos) {
    const planned = meals.map(({ recipe }, m) => ({ recipe, pieces: pieces[m] ?? {} }));
    const solution = solveDay(targets, planned, lookup, weights);
    if (solution.status !== "ok") continue;
    if (best.solution.status !== "ok" || solution.objective < best.solution.objective) {
      best = { solution, pieces };
    }
  }
  return best;
}

/** Rounding step for weighed amounts (P6). */
export const STEP_G = 5;

/**
 * Rounds `g` to the nearest multiple of 5, halves up (2.5 → 5, 7.4 → 5), and keeps it inside
 * `[minG, maxG]` by taking the nearest multiple that is. A range with no multiple of 5 (e.g.
 * 12–12 or 21–24) keeps `g` as it is.
 */
export function roundToStep(g: number, minG: number, maxG: number): number {
  const lo = Math.ceil(minG / STEP_G) * STEP_G;
  const hi = Math.floor(maxG / STEP_G) * STEP_G;
  if (lo > hi) return g;
  return Math.min(hi, Math.max(lo, Math.round(g / STEP_G) * STEP_G));
}

export interface RoundedDay {
  /** Edible grams of each meal's ranged ingredients, by key, as in `DaySolution`. */
  grams: Record<string, number>[];
  /** Piece counts per meal, as planned. */
  pieces: Record<string, number>[];
  /** Totals recomputed from the rounded grams and the pieces. */
  totals: DayTotals;
}

/** Day totals from grams and pieces, the same way `solveDay` counts them. */
export function dayTotals(
  meals: PlannedMealInput[],
  grams: Record<string, number>[],
  lookup: NutritionLookup,
): DayTotals {
  const totals: DayTotals = { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 };
  const add = (key: string, g: number) => {
    const n = lookup(key);
    totals.kcal += n.kcalPerG * g;
    totals.proteinG += n.proteinPerG * g;
    totals.fatG += n.fatPerG * g;
    totals.carbG += n.carbPerG * g;
  };
  meals.forEach(({ recipe, pieces }, m) => {
    for (const ing of recipe.ingredients) {
      if (isRanged(ing)) add(ing.key, grams[m]?.[ing.key] ?? 0);
      else if ("pieces" in ing) {
        const { pieceGrams = 0, ediblePct } = lookup(ing.key);
        add(ing.key, ((pieces[ing.key] ?? 0) * pieceGrams * ediblePct) / 100);
      }
    }
  });
  return totals;
}

/**
 * Rounds an `ok` day to amounts people can weigh (P6): each ranged amount with `roundToStep`;
 * pieces stay as planned. Throws on an infeasible solution.
 */
export function roundDay(
  solution: DaySolution,
  meals: PlannedMealInput[],
  lookup: NutritionLookup,
): RoundedDay {
  if (solution.status !== "ok") throw new Error("roundDay needs an ok day solution");
  const grams = meals.map(({ recipe }, m) => {
    const rounded: Record<string, number> = {};
    for (const ing of recipe.ingredients) {
      if (!isRanged(ing)) continue;
      const g = solution.grams[m]?.[ing.key] ?? ing.baseG;
      rounded[ing.key] = roundToStep(g, ing.minG, ing.maxG);
    }
    return rounded;
  });
  const pieces = meals.map((meal) => ({ ...meal.pieces }));
  return { grams, pieces, totals: dayTotals(meals, grams, lookup) };
}
