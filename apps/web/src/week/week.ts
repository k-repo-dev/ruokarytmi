import {
  DAY_TOLERANCE,
  type DailyTargets,
  type DayPlan,
  type DayStatus,
  type NutritionLookup,
  type Recipe,
  replanWeek,
} from "@ruokarytmi/core";
import type { PlanRecord, SettingsRecord } from "../storage";

/** The day chosen on the phone: the given date when the plan has it, else the first day. */
export function chosenDay(record: PlanRecord, date: string): DayPlan | undefined {
  return record.plan.days.find((d) => d.date === date) ?? record.plan.days[0];
}

/** What a gap day misses by: only the parts outside the day tolerances (D9). */
export function gapParts(
  status: DayStatus,
): { kcalDiffPct: number | null; proteinDiffG: number | null } | null {
  if (status.kind !== "gap") return null;
  const kcalOff = Math.abs(status.kcalDiffPct) > DAY_TOLERANCE.kcalShare * 100;
  const proteinOff = Math.abs(status.proteinDiffG) > DAY_TOLERANCE.proteinG;
  const both = kcalOff === proteinOff;
  return {
    kcalDiffPct: kcalOff || both ? status.kcalDiffPct : null,
    proteinDiffG: proteinOff || both ? status.proteinDiffG : null,
  };
}

/** Which half of a batch-cooked pair a meal is: 1 cooks, 2 eats the leftovers (P9). */
export function batchPart(day: DayPlan, batchWith: string | undefined): 1 | 2 | null {
  if (batchWith === undefined) return null;
  return batchWith > day.date ? 1 : 2;
}

/** The first day a re-plan changes: today, or the plan's first day if it starts later. */
export function replanFrom(record: PlanRecord, today: string): string | null {
  return record.plan.days.find((d) => d.date >= today)?.date ?? null;
}

/** Eaten or locked meals on the days from `fromDate` on: they stay through a re-plan. */
export function keptMeals(record: PlanRecord, fromDate: string): number {
  return record.plan.days
    .filter((d) => d.date >= fromDate)
    .reduce((sum, d) => {
      const fixed = record.fixed[d.date];
      return sum + new Set([...(fixed?.locked ?? []), ...(fixed?.eaten ?? [])]).size;
    }, 0);
}

/** The plan re-planned from `fromDate` with a new seed, around its eaten and locked meals. */
export function replanRecord(
  record: PlanRecord,
  input: {
    targets: DailyTargets;
    settings: SettingsRecord;
    recipes: Recipe[];
    /** More recipes that kept meals may use. */
    keptRecipes?: Recipe[];
    /** Generated recipes to try first, by date. */
    preferred?: Record<string, Recipe>;
    lookup: NutritionLookup;
    seed: number;
    fromDate: string;
  },
): PlanRecord {
  const { targets, settings, recipes, lookup, seed, fromDate } = input;
  const { plan, fixed } = replanWeek({
    targets,
    slots: settings.slots,
    recipes,
    exclusions: settings.exclusions,
    batchCooking: settings.batchCooking,
    seed,
    lookup,
    week: record.plan,
    fromDate,
    fixed: record.fixed,
    keptRecipes: input.keptRecipes ?? [],
    preferred: input.preferred ?? {},
  });
  return { weekStart: record.weekStart, plan, fixed };
}
