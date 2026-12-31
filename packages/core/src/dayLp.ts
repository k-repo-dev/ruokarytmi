import { type LinearProgram, type LpBound, type LpConstraint, solveLp } from "./lp/simplex";
import type { MacroTargets } from "./macros";
import { isRanged, type NutritionLookup, type Recipe } from "./recipe";

export interface DailyTargets extends MacroTargets {
  kcal: number;
}

export interface DayTotals {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbG: number;
}

export interface DayMeal {
  recipe: Recipe;
  /** Chosen piece count per piece ingredient key; must be one of the recipe's options. */
  pieces: Record<string, number>;
}

/**
 * `grams[m]` holds the edible grams of meal m's ranged ingredients, by key; piece and to-taste
 * ingredients are not in it. `totals` includes the pieces. `objective` is the LP objective value,
 * for comparing solutions of the same day (#11).
 */
export type DaySolution =
  | { status: "ok"; grams: Record<string, number>[]; totals: DayTotals; objective: number }
  | { status: "infeasible" };

export interface DayWeights {
  /** Objective cost per gram of protein off target: 3 per kcal. */
  proteinPerG: number;
  /** Objective cost per kcal off target: 2 per kcal. */
  kcalPerKcal: number;
  /** Objective cost per gram of fat off target: 1.33 per kcal. */
  fatPerG: number;
  /** Objective cost per gram of carbs off target: 1 per kcal. */
  carbPerG: number;
  /** Taste weight per gram an ingredient moves from its base amount. */
  baseDistancePerG: number;
}

/**
 * Protein beats kcal, kcal beats fat, and fat beats carbs (P3, revised 25 Dec). Fat outranks
 * carbs because E9 sets fat deliberately and carbs are the remainder, so carbs give way first.
 */
export const DEFAULT_WEIGHTS: DayWeights = {
  proteinPerG: 12,
  kcalPerKcal: 2,
  fatPerG: 12,
  carbPerG: 4,
  baseDistancePerG: 0.5,
};

/** Hard limits of a day plan (D9, P3). */
export const DAY_TOLERANCE = { kcalShare: 0.05, proteinG: 10 } as const;

/** Float error allowed when an LP answer is checked against its limits, in kcal or grams. */
export const LIMIT_SLACK = 1e-6;

interface Variable {
  meal: number;
  key: string;
  baseG: number;
  bound: LpBound;
  per: DayTotals;
}

const perGram = (lookup: NutritionLookup, key: string): DayTotals => {
  const n = lookup(key);
  return { kcal: n.kcalPerG, proteinG: n.proteinPerG, fatG: n.fatPerG, carbG: n.carbPerG };
};

const add = (a: DayTotals, b: DayTotals, grams: number): DayTotals => ({
  kcal: a.kcal + b.kcal * grams,
  proteinG: a.proteinG + b.proteinG * grams,
  fatG: a.fatG + b.fatG * grams,
  carbG: a.carbG + b.carbG * grams,
});

const ZERO: DayTotals = { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 };

/**
 * Solves one day (P1, P3): each ranged ingredient's grams within its range, kcal within ±5% and
 * protein within ±10 g of the targets, minimising the weighted deviations from the targets
 * (`DEFAULT_WEIGHTS`: protein 12/g, kcal 2/kcal, fat 12/g, carbs 4/g) + 0.5 × total distance
 * from the base amounts (g). Piece items are constants (count × piece grams × edible share);
 * to-taste items count as 0.
 *
 * Returns `infeasible` only when the LP is infeasible. Throws if the solver stops at its
 * iteration limit or reports unbounded (a solver bug, not a plan gap), if a piece count is
 * missing or not one of the recipe's options, or if a piece ingredient has no piece weight.
 */
export function solveDay(
  targets: DailyTargets,
  meals: DayMeal[],
  lookup: NutritionLookup,
  weights: DayWeights = DEFAULT_WEIGHTS,
): DaySolution {
  const vars: Variable[] = [];
  let fixed = ZERO;
  meals.forEach(({ recipe, pieces }, meal) => {
    for (const ing of recipe.ingredients) {
      if (isRanged(ing)) {
        const bound = { lower: ing.minG, upper: ing.maxG };
        vars.push({ meal, key: ing.key, baseG: ing.baseG, bound, per: perGram(lookup, ing.key) });
      } else if ("pieces" in ing) {
        const count = pieces[ing.key];
        if (count === undefined || !ing.pieces.includes(count)) {
          throw new Error(
            `${recipe.id}: piece count for ${ing.key} must be one of ${ing.pieces.join(", ")}`,
          );
        }
        const { pieceGrams, ediblePct } = lookup(ing.key);
        if (pieceGrams === undefined) throw new Error(`${ing.key} has no piece weight`);
        fixed = add(fixed, perGram(lookup, ing.key), (count * pieceGrams * ediblePct) / 100);
      }
    }
  });

  // Columns: k grams, then k distances from base, then carb, fat, protein and kcal deviation.
  const k = vars.length;
  const dc = 2 * k;
  const df = dc + 1;
  const dp = dc + 2;
  const dk = dc + 3;
  const row = (entries: [number, number][], op: LpConstraint["op"], rhs: number) => {
    const coeffs = new Array<number>(2 * k + 4).fill(0);
    for (const [j, v] of entries) coeffs[j] = (coeffs[j] ?? 0) + v;
    return { coeffs, op, rhs };
  };
  const sum = (f: (p: DayTotals) => number): [number, number][] =>
    vars.map((v, j) => [j, f(v.per)]);

  const kcal = sum((p) => p.kcal);
  const protein = sum((p) => p.proteinG);
  const carb = sum((p) => p.carbG);
  const fat = sum((p) => p.fatG);
  const neg = (e: [number, number][]) => e.map(([j, v]): [number, number] => [j, -v]);
  const { kcalShare, proteinG } = DAY_TOLERANCE;

  const lp: LinearProgram = {
    objective: [
      ...new Array<number>(k).fill(0),
      ...new Array<number>(k).fill(weights.baseDistancePerG),
      weights.carbPerG,
      weights.fatPerG,
      weights.proteinPerG,
      weights.kcalPerKcal,
    ],
    constraints: [
      row(kcal, ">=", targets.kcal * (1 - kcalShare) - fixed.kcal),
      row(kcal, "<=", targets.kcal * (1 + kcalShare) - fixed.kcal),
      row(protein, ">=", targets.proteinG - proteinG - fixed.proteinG),
      row(protein, "<=", targets.proteinG + proteinG - fixed.proteinG),
      row([[dc, 1], ...neg(carb)], ">=", fixed.carbG - targets.carbG),
      row([[dc, 1], ...carb], ">=", targets.carbG - fixed.carbG),
      row([[df, 1], ...neg(fat)], ">=", fixed.fatG - targets.fatG),
      row([[df, 1], ...fat], ">=", targets.fatG - fixed.fatG),
      row([[dp, 1], ...neg(protein)], ">=", fixed.proteinG - targets.proteinG),
      row([[dp, 1], ...protein], ">=", targets.proteinG - fixed.proteinG),
      row([[dk, 1], ...neg(kcal)], ">=", fixed.kcal - targets.kcal),
      row([[dk, 1], ...kcal], ">=", targets.kcal - fixed.kcal),
      ...vars.flatMap((v, j) => [
        row(
          [
            [k + j, 1],
            [j, -1],
          ],
          ">=",
          -v.baseG,
        ),
        row(
          [
            [k + j, 1],
            [j, 1],
          ],
          ">=",
          v.baseG,
        ),
      ]),
    ],
    bounds: [
      ...vars.map((v) => v.bound),
      ...new Array<LpBound>(k + 4).fill({ lower: 0, upper: Infinity }),
    ],
  };

  const result = solveLp(lp);
  if (result.status === "infeasible") return { status: "infeasible" };
  if (result.status !== "optimal") throw new Error(`day LP solver failed: ${result.status}`);

  const within = (x: number, low: number, high: number) =>
    x >= low - LIMIT_SLACK && x <= high + LIMIT_SLACK;
  const inRange = vars.every((v, j) => within(result.x[j] ?? NaN, v.bound.lower, v.bound.upper));

  const grams: Record<string, number>[] = meals.map(() => ({}));
  let totals = fixed;
  vars.forEach((v, j) => {
    const g = Math.min(v.bound.upper, Math.max(v.bound.lower, result.x[j] ?? v.baseG));
    const mealGrams = grams[v.meal];
    if (mealGrams) mealGrams[v.key] = g;
    totals = add(totals, v.per, g);
  });
  const onTarget =
    within(totals.kcal, targets.kcal * (1 - kcalShare), targets.kcal * (1 + kcalShare)) &&
    within(totals.proteinG, targets.proteinG - proteinG, targets.proteinG + proteinG);
  if (!inRange || !onTarget) return { status: "infeasible" };
  return { status: "ok", grams, totals, objective: result.objective };
}
