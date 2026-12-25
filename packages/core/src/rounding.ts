import {
  type DailyTargets,
  type DayMeal,
  type DaySolution,
  type DayWeights,
  solveDay,
} from "./dayLp";
import type { NutritionLookup, Recipe } from "./recipe";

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
