import type { DayPlan, MealSlot, WeekPlan } from "@ruokarytmi/core";

/** The plan's empty slots that `day` really lacks: an eaten or earlier meal can still be there. */
export function emptySlotsOn(plan: WeekPlan, day: DayPlan): MealSlot[] {
  return plan.emptySlots.filter((slot) => !day.meals.some((m) => m.slot === slot));
}
