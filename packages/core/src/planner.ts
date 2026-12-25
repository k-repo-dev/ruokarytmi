import { DAY_TOLERANCE, type DailyTargets, type DaySolution, type DayTotals } from "./dayLp";
import {
  type Allergen,
  isRanged,
  type MealSlot,
  type NutritionLookup,
  type Recipe,
  recipeTags,
} from "./recipe";
import { type DayCheck, pieceCombinations, roundDay, solveDayWithPieces } from "./rounding";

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

export type DayStatus =
  { kind: "onTarget" } | { kind: "gap"; kcalDiffPct: number; proteinDiffG: number };

/** One meal of a planned day: weighed, rounded amounts (#11). */
export interface PlannedMeal {
  slot: MealSlot;
  recipeId: string;
  pieces: Record<string, number>;
  grams: Record<string, number>;
}

export interface DayPlan {
  date: string;
  meals: PlannedMeal[];
  totals: DayTotals;
  status: DayStatus;
}

/** Attempts per day before the closest one is kept as a gap (P7). */
export const MAX_DAY_ATTEMPTS = 20;

export interface DayInput {
  targets: DailyTargets;
  slots: MealSlot[];
  /** Eligible recipes per slot (`eligibleRecipes`); a slot with none is skipped. */
  eligible: Partial<Record<MealSlot, Recipe[]>>;
  lookup: NutritionLookup;
  rng: () => number;
}

interface Attempt {
  meals: PlannedMeal[];
  totals: DayTotals;
  check: DayCheck;
}

/** How far a day misses: the worse overshoot past tolerance, as a share of it; 0 = on target. */
function gapScore(check: DayCheck): number {
  const kcalTolPct = DAY_TOLERANCE.kcalShare * 100;
  return Math.max(
    Math.max(0, Math.abs(check.kcalDiffPct) - kcalTolPct) / kcalTolPct,
    Math.max(0, Math.abs(check.proteinDiffG) - DAY_TOLERANCE.proteinG) / DAY_TOLERANCE.proteinG,
  );
}

/**
 * Solves, rounds and checks one choice of recipes (#10, #11). If the LP is infeasible, the base
 * amounts are rounded and repaired instead, with each piece item at its lower-middle option.
 */
function evaluate(
  picks: { slot: MealSlot; recipe: Recipe }[],
  targets: DailyTargets,
  lookup: NutritionLookup,
): Attempt {
  const { solution, pieces } = solveDayWithPieces(targets, picks, lookup);
  let solved: DaySolution = solution;
  let chosen = pieces;
  if (solved.status !== "ok") {
    chosen = pieceCombinations(picks, 0)[0] ?? [];
    const grams = picks.map(({ recipe }) =>
      Object.fromEntries(recipe.ingredients.filter(isRanged).map((i) => [i.key, i.baseG])),
    );
    const totals = { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 };
    solved = { status: "ok", grams, totals, objective: Infinity };
  }
  const meals = picks.map(({ recipe }, m) => ({ recipe, pieces: chosen[m] ?? {} }));
  const rounded = roundDay(solved, meals, lookup, targets);
  return {
    meals: picks.map(({ slot, recipe }, m) => ({
      slot,
      recipeId: recipe.id,
      pieces: rounded.pieces[m] ?? {},
      grams: rounded.grams[m] ?? {},
    })),
    totals: rounded.totals,
    check: rounded.check,
  };
}

/**
 * Plans one day (P5, P7): up to 20 attempts, each picking one eligible recipe per slot at random,
 * then solving and rounding. The first on-target attempt is kept; otherwise the closest one
 * (smallest overshoot past tolerance; the earliest on a tie) with a `gap` status.
 */
export function planDay(input: DayInput): Omit<DayPlan, "date"> {
  const { targets, slots, eligible, lookup, rng } = input;
  const attempt = (): Attempt => {
    const picks = slots.flatMap((slot) => {
      const list = eligible[slot] ?? [];
      const recipe = list[Math.floor(rng() * list.length)];
      return recipe ? [{ slot, recipe }] : [];
    });
    return evaluate(picks, targets, lookup);
  };
  const onTarget = (a: Attempt) => a.check.kcalOk && a.check.proteinOk;

  let best = attempt();
  let bestScore = gapScore(best.check);
  for (let i = 1; i < MAX_DAY_ATTEMPTS && !onTarget(best); i++) {
    const next = attempt();
    const score = gapScore(next.check);
    if (onTarget(next) || score < bestScore) {
      best = next;
      bestScore = score;
    }
  }
  const { meals, totals, check } = best;
  if (onTarget(best)) return { meals, totals, status: { kind: "onTarget" } };
  const { kcalDiffPct, proteinDiffG } = check;
  return { meals, totals, status: { kind: "gap", kcalDiffPct, proteinDiffG } };
}
