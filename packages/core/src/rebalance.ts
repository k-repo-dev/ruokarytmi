import type { DailyTargets } from "./dayLp";
import { type DayPlan, type Exclusions, pinRecipe, type SolvedMeals, solveMeals } from "./planner";
import type { NutritionLookup, Recipe } from "./recipe";

/** What rebalancing and swapping need besides the day itself. */
export interface PlanContext {
  targets: DailyTargets;
  recipes: Recipe[];
  exclusions: Exclusions;
  lookup: NutritionLookup;
}

/** Meals that keep their exact amounts, by index in the day (a day can have two snacks). */
export interface FixedMeals {
  locked: number[];
  eaten: number[];
}

function checkIndex(day: DayPlan, index: number, what: string): void {
  if (!Number.isInteger(index) || index < 0 || index >= day.meals.length) {
    throw new Error(`${what} ${String(index)} is not a meal index of ${day.date}`);
  }
}

/**
 * Re-solves `day` with the recipes given per meal index, keeping fixed meals exact: they enter
 * the LP as constants and come back unchanged. Returns the solved meals and the new day.
 */
export function resolveDay(
  day: DayPlan,
  recipes: Recipe[],
  isFixed: (index: number) => boolean,
  ctx: PlanContext,
): { day: DayPlan; solved: SolvedMeals } {
  const picks = day.meals.map((meal, i) => {
    const recipe = recipes[i];
    if (!recipe) throw new Error(`no recipe for meal ${String(i)} of ${day.date}`);
    return { slot: meal.slot, recipe: isFixed(i) ? pinRecipe(recipe, meal) : recipe };
  });
  const solved = solveMeals(picks, ctx.targets, ctx.lookup);
  const meals = solved.meals.map((m, i) => {
    const original = day.meals[i];
    return original && isFixed(i) ? original : m;
  });
  const { kcalOk, proteinOk, kcalDiffPct, proteinDiffG } = solved.check;
  const status: DayPlan["status"] =
    kcalOk && proteinOk ? { kind: "onTarget" } : { kind: "gap", kcalDiffPct, proteinDiffG };
  return { day: { date: day.date, meals, totals: solved.totals, status }, solved };
}

/** The recipe of each meal, from the context's library. Throws on an unknown recipe id. */
export function recipesOf(day: DayPlan, ctx: PlanContext): Recipe[] {
  const byId = new Map(ctx.recipes.map((r) => [r.id, r]));
  return day.meals.map((m) => {
    const recipe = byId.get(m.recipeId);
    if (!recipe) throw new Error(`unknown recipe ${m.recipeId}`);
    return recipe;
  });
}

/**
 * Re-solves one day around its fixed meals (P8, D10): locked, eaten and batch-linked meals keep
 * their exact grams and pieces and enter the LP as constants; the other meals keep their recipes
 * and are solved, rounded and checked again (#10, #11). A day that can't be brought on target
 * comes back as a `gap` with numbers. Throws on an index that is not a meal of the day.
 */
export function rebalanceDay(day: DayPlan, fixed: FixedMeals, ctx: PlanContext): DayPlan {
  for (const i of [...fixed.locked, ...fixed.eaten]) checkIndex(day, i, "fixed meal");
  const set = new Set([...fixed.locked, ...fixed.eaten]);
  const isFixed = (i: number) => set.has(i) || day.meals[i]?.batchWith !== undefined;
  return resolveDay(day, recipesOf(day, ctx), isFixed, ctx).day;
}
