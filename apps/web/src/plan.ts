import {
  allowedGoals,
  bmrKcal,
  type DailyTargets,
  type GoalPercent,
  macroTargets,
  type NutritionLookup,
  planWeek,
  type Recipe,
  targetKcal,
  tdeeKcal,
} from "@ruokarytmi/core";
import type { PhaseRecord, PlanRecord, ProfileRecord, SettingsRecord } from "./storage";

/** This week's goal from the phase: the schedule entry at the week index. */
export function weekGoal(phase: PhaseRecord) {
  return phase.schedule[Math.min(phase.weekIndex, phase.schedule.length - 1)] ?? phase.goal;
}

/**
 * This week's goal, or the nearest one toward maintenance that the profile still allows (E5, E6):
 * a lower weight can put a deficit chosen earlier under the floor.
 */
export function allowedWeekGoal(profile: ProfileRecord, phase: PhaseRecord): GoalPercent {
  const allowed = allowedGoals(profile.profile);
  let goal = weekGoal(phase);
  while (goal !== 0 && !allowed.includes(goal)) {
    goal = (goal + (goal < 0 ? 5 : -5)) as GoalPercent;
  }
  return goal;
}

/** Daily kcal and macro targets for this week (D4, E9), or null when carbs would go negative. */
export function weekTargets(profile: ProfileRecord, phase: PhaseRecord): DailyTargets | null {
  const p = profile.profile;
  const goal = allowedWeekGoal(profile, phase);
  const kcal = targetKcal(tdeeKcal(bmrKcal(p), p.activity), goal);
  const macros = macroTargets({
    kcal,
    weightKg: p.weightKg,
    heightCm: p.heightCm,
    goal,
    ...(p.proteinGPerKg === undefined ? {} : { proteinGPerKg: p.proteinGPerKg }),
  });
  return macros.ok ? { kcal, ...macros.targets } : null;
}

/** The local date as YYYY-MM-DD. */
export function localDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A week plan from `startDate`, for the settings and this week's targets (#12). */
export function planFirstWeek(input: {
  profile: ProfileRecord;
  settings: SettingsRecord;
  phase: PhaseRecord;
  startDate: string;
  seed: number;
  recipes: Recipe[];
  /** Generated recipes to try first, by date. */
  preferred?: Record<string, Recipe>;
  lookup: NutritionLookup;
}): PlanRecord {
  const targets = weekTargets(input.profile, input.phase);
  if (!targets) throw new Error("No macro targets for this profile and goal");
  const plan = planWeek({
    targets,
    slots: input.settings.slots,
    recipes: input.recipes,
    exclusions: input.settings.exclusions,
    batchCooking: input.settings.batchCooking,
    seed: input.seed,
    startDate: input.startDate,
    lookup: input.lookup,
    preferred: input.preferred ?? {},
  });
  return { weekStart: input.startDate, plan, fixed: {} };
}
