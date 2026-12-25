import {
  DAY_TOLERANCE,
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
  /** The final check (P6): decides "on target" everywhere else in the app. */
  check: DayCheck;
}

export interface DayCheck {
  kcalOk: boolean;
  proteinOk: boolean;
  /** (kcal − target) ÷ target × 100. */
  kcalDiffPct: number;
  /** protein − target, in grams. */
  proteinDiffG: number;
}

/** At most this many ±5 g moves after rounding (P6). */
export const MAX_REPAIR_STEPS = 6;

/** Checks `totals` against the day tolerances: kcal within ±5%, protein within ±10 g. */
export function checkDay(totals: DayTotals, targets: DailyTargets): DayCheck {
  const kcalDiff = totals.kcal - targets.kcal;
  const proteinDiffG = totals.proteinG - targets.proteinG;
  return {
    kcalOk: Math.abs(kcalDiff) <= targets.kcal * DAY_TOLERANCE.kcalShare,
    proteinOk: Math.abs(proteinDiffG) <= DAY_TOLERANCE.proteinG,
    kcalDiffPct: (kcalDiff / targets.kcal) * 100,
    proteinDiffG,
  };
}

/** The worse of the kcal and protein overshoots, each as a share of its tolerance; 0 = ok. */
function violation(totals: DayTotals, targets: DailyTargets): number {
  const kcalTol = targets.kcal * DAY_TOLERANCE.kcalShare;
  const kcal = Math.max(0, Math.abs(totals.kcal - targets.kcal) - kcalTol) / kcalTol;
  const protein =
    Math.max(0, Math.abs(totals.proteinG - targets.proteinG) - DAY_TOLERANCE.proteinG) /
    DAY_TOLERANCE.proteinG;
  return Math.max(kcal, protein);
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
 * pieces stay as planned. If the rounded day breaks a tolerance, up to 6 repair steps each
 * move one amount by ±5 g, inside its range, choosing the move that shrinks the worst
 * violation most (the first such move on a tie); amounts kept exact by `roundToStep` don't
 * move. `check` is the final verdict. Throws on an infeasible solution.
 */
export function roundDay(
  solution: DaySolution,
  meals: PlannedMealInput[],
  lookup: NutritionLookup,
  targets: DailyTargets,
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

  const movable = meals.flatMap(({ recipe }, m) =>
    recipe.ingredients.flatMap((ing) =>
      isRanged(ing) && Math.ceil(ing.minG / STEP_G) <= Math.floor(ing.maxG / STEP_G)
        ? [{ m, key: ing.key, minG: ing.minG, maxG: ing.maxG }]
        : [],
    ),
  );
  let totals = dayTotals(meals, grams, lookup);
  for (let step = 0; step < MAX_REPAIR_STEPS; step++) {
    const current = violation(totals, targets);
    if (current === 0) break;
    let best: { m: number; key: string; g: number; totals: DayTotals; v: number } | undefined;
    for (const { m, key, minG, maxG } of movable) {
      const now = grams[m]?.[key] ?? 0;
      for (const delta of [-STEP_G, STEP_G]) {
        const g = now + delta;
        if (g < minG || g > maxG) continue;
        const n = lookup(key);
        const moved: DayTotals = {
          kcal: totals.kcal + n.kcalPerG * delta,
          proteinG: totals.proteinG + n.proteinPerG * delta,
          fatG: totals.fatG + n.fatPerG * delta,
          carbG: totals.carbG + n.carbPerG * delta,
        };
        const v = violation(moved, targets);
        if (v < current && (!best || v < best.v)) best = { m, key, g, totals: moved, v };
      }
    }
    if (!best) break;
    const mealGrams = grams[best.m];
    if (mealGrams) mealGrams[best.key] = best.g;
    totals = dayTotals(meals, grams, lookup);
  }
  return { grams, pieces, totals, check: checkDay(totals, targets) };
}
