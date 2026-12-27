import {
  type DailyTargets,
  type FixedMeals,
  type NutritionLookup,
  type PlanContext,
  type Recipe,
  swapMealInWeek,
} from "@ruokarytmi/core";
import type { PlanRecord, SettingsRecord } from "../storage";

/** The locked and eaten meals of a date; none when the day has no entry. */
export function fixedOf(record: PlanRecord, date: string): FixedMeals {
  return record.fixed[date] ?? { locked: [], eaten: [] };
}

/** Marks or unmarks a meal as eaten or locked (D10, D11). */
export function setFixed(
  record: PlanRecord,
  date: string,
  kind: keyof FixedMeals,
  mealIndex: number,
  on: boolean,
): PlanRecord {
  const current = fixedOf(record, date);
  const others = current[kind].filter((i) => i !== mealIndex);
  const next = { ...current, [kind]: (on ? [...others, mealIndex] : others).sort((a, b) => a - b) };
  return { ...record, fixed: { ...record.fixed, [date]: next } };
}

/** What swaps need: `recipes` to pick from, and `keptRecipes` that the planned meals may use. */
export function planContext(
  targets: DailyTargets,
  settings: SettingsRecord,
  recipes: Recipe[],
  lookup: NutritionLookup,
  keptRecipes: Recipe[] = [],
): PlanContext {
  return { targets, recipes, exclusions: settings.exclusions, lookup, keptRecipes };
}

/**
 * Swaps a meal for a chosen candidate's recipe (P8). Always through `swapMealInWeek`, never by
 * storing the candidate's day: only it also unlinks a batch-cooked partner (#13).
 */
export function applySwap(
  record: PlanRecord,
  dayIndex: number,
  mealIndex: number,
  recipe: Recipe,
  ctx: PlanContext,
): PlanRecord {
  const day = record.plan.days[dayIndex];
  if (!day) throw new Error(`day ${String(dayIndex)} is not in the plan`);
  const plan = swapMealInWeek(
    record.plan,
    dayIndex,
    mealIndex,
    recipe,
    fixedOf(record, day.date),
    ctx,
  );
  return { ...record, plan };
}
