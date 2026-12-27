import type { DailyTargets } from "./dayLp";
import {
  type DayPlan,
  eligibleRecipes,
  type Exclusions,
  gapScore,
  pinRecipe,
  type SolvedMeals,
  solveMeals,
  type WeekPlan,
} from "./planner";
import type { NutritionLookup, Recipe } from "./recipe";

/** What rebalancing and swapping need besides the day itself. */
export interface PlanContext {
  targets: DailyTargets;
  recipes: Recipe[];
  exclusions: Exclusions;
  lookup: NutritionLookup;
  /** More recipes that planned meals may use; swaps are picked from `recipes` only. */
  keptRecipes?: Recipe[];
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

/** The recipe of each meal, from the context's `recipes` and `keptRecipes`. Throws on an unknown recipe id. */
export function recipesOf(day: DayPlan, ctx: PlanContext): Recipe[] {
  const byId = new Map([...(ctx.keptRecipes ?? []), ...ctx.recipes].map((r) => [r.id, r]));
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

/**
 * The day with the meal at `mealIndex` replaced by `recipe` and re-solved around the fixed
 * meals. The swapped meal loses its batch link. Throws when the index is not a meal of the day
 * or the meal is locked or eaten.
 */
export function swapIn(
  day: DayPlan,
  mealIndex: number,
  recipe: Recipe,
  fixed: FixedMeals,
  ctx: PlanContext,
): { day: DayPlan; solved: SolvedMeals } {
  checkIndex(day, mealIndex, "meal");
  for (const i of [...fixed.locked, ...fixed.eaten]) checkIndex(day, i, "fixed meal");
  const set = new Set([...fixed.locked, ...fixed.eaten]);
  if (set.has(mealIndex)) throw new Error(`meal ${String(mealIndex)} is locked or eaten`);
  const recipes = recipesOf(day, ctx).map((r, i) => (i === mealIndex ? recipe : r));
  const isFixed = (i: number) =>
    i !== mealIndex && (set.has(i) || day.meals[i]?.batchWith !== undefined);
  return resolveDay(day, recipes, isFixed, ctx);
}

/** A recipe that could replace a meal, with the day re-solved around it. */
export interface SwapCandidate {
  recipe: Recipe;
  day: DayPlan;
}

export const MAX_SWAP_CANDIDATES = 5;

/**
 * Up to `limit` recipes that could replace the meal at `mealIndex` (P8): eligible for its slot
 * and the exclusions, other than its current recipe, each with the day re-solved around the
 * fixed meals. If some keep the day on target, only those are returned, lowest LP objective
 * first; otherwise the closest ones, smallest gap first. Library order breaks ties.
 */
export function swapCandidates(
  day: DayPlan,
  mealIndex: number,
  fixed: FixedMeals,
  ctx: PlanContext,
  limit: number = MAX_SWAP_CANDIDATES,
): SwapCandidate[] {
  checkIndex(day, mealIndex, "meal");
  const meal = day.meals[mealIndex];
  if (!meal) return [];
  const options = eligibleRecipes(ctx.recipes, meal.slot, ctx.exclusions, ctx.lookup)
    .filter((r) => r.id !== meal.recipeId)
    .map((recipe) => ({ recipe, ...swapIn(day, mealIndex, recipe, fixed, ctx) }));
  const onTarget = options.filter((o) => o.day.status.kind === "onTarget");
  const ranked =
    onTarget.length > 0
      ? onTarget.sort((a, b) => a.solved.objective - b.solved.objective)
      : options.sort((a, b) => gapScore(a.solved.check) - gapScore(b.solved.check));
  return ranked.slice(0, Math.max(0, limit)).map(({ recipe, day: d }) => ({ recipe, day: d }));
}

/**
 * Replaces the meal at `mealIndex` with `recipe` and re-solves the day around the locked, eaten
 * and batch-linked meals (P8, D10). The new meal has no batch link; use `swapMealInWeek` to
 * unlink its partner too. Throws when the recipe is not eligible for the meal's slot and the
 * exclusions (D8), or the meal is locked or eaten.
 */
export function swapMeal(
  day: DayPlan,
  mealIndex: number,
  recipe: Recipe,
  fixed: FixedMeals,
  ctx: PlanContext,
): DayPlan {
  checkIndex(day, mealIndex, "meal");
  const slot = day.meals[mealIndex]?.slot;
  if (!slot || eligibleRecipes([recipe], slot, ctx.exclusions, ctx.lookup).length === 0) {
    throw new Error(`recipe ${recipe.id} is not eligible for meal ${String(mealIndex)}`);
  }
  return swapIn(day, mealIndex, recipe, fixed, ctx).day;
}

/**
 * `swapMeal` on day `dayIndex` of a week. Swapping one meal of a batch pair (P9) unlinks the
 * pair: the partner day keeps its meal and amounts, without the link.
 */
export function swapMealInWeek(
  week: WeekPlan,
  dayIndex: number,
  mealIndex: number,
  recipe: Recipe,
  fixed: FixedMeals,
  ctx: PlanContext,
): WeekPlan {
  const day = week.days[dayIndex];
  if (!Number.isInteger(dayIndex) || !day) {
    throw new Error(`day ${String(dayIndex)} is not a day of the week`);
  }
  const partner = day.meals[mealIndex]?.batchWith;
  const swapped = swapMeal(day, mealIndex, recipe, fixed, ctx);
  const days = week.days.map((d, i) => {
    if (i === dayIndex) return swapped;
    if (d.date !== partner) return d;
    return {
      ...d,
      meals: d.meals.map((m) => {
        if (m.batchWith !== day.date) return m;
        const { slot, recipeId, pieces, grams } = m;
        return { slot, recipeId, pieces, grams };
      }),
    };
  });
  return { ...week, days };
}
