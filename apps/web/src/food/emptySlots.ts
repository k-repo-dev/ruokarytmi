import {
  type DayPlan,
  eligibleRecipes,
  type Exclusions,
  type MealSlot,
  type Recipe,
  type WeekPlan,
} from "@ruokarytmi/core";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { libraryRecipes } from "../today/data";

/** The plan's empty slots that `day` really lacks: an eaten or earlier meal can still be there. */
export function emptySlotsOn(plan: WeekPlan, day: DayPlan): MealSlot[] {
  return plan.emptySlots.filter((slot) => !day.meals.some((m) => m.slot === slot));
}

/**
 * The slots a plan with these choices would leave empty, before there is one: the planner's
 * eligibility check on the recipes it picks from. Each slot once, as in `WeekPlan.emptySlots`.
 */
export function slotsWithoutRecipe(
  slots: MealSlot[],
  exclusions: Exclusions,
  recipes: Recipe[] = libraryRecipes(),
): MealSlot[] {
  return [...new Set(slots)].filter(
    (slot) => eligibleRecipes(recipes, slot, exclusions, nutritionLookup).length === 0,
  );
}
