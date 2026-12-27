import { type NutritionLookup, parseDecimalInput, type Recipe } from "@ruokarytmi/core";
import { bodyProfile, type Draft, EMPTY_DRAFT } from "../onboarding/draft";
import { type FoodChoice, slotsOf } from "../onboarding/food";
import { chosenGoal, type GoalChoice, goalSchedule } from "../onboarding/goal";
import { allowedWeekGoal, weekTargets } from "../plan";
import { weightText } from "../progress/weight";
import type { PhaseRecord, PlanRecord, ProfileRecord, SettingsRecord } from "../storage";
import { replanFrom, replanRecord } from "../week/week";

/** The three records Settings edits. */
export interface UserRecords {
  profile: ProfileRecord;
  settings: SettingsRecord;
  phase: PhaseRecord;
}

/** The saved profile as onboarding's draft, with numbers as the user would type them. */
export function profileDraft(record: ProfileRecord, language: string): Draft {
  const p = record.profile;
  return {
    ...EMPTY_DRAFT,
    eligibility: record.eligibility,
    body: {
      sex: p.sex,
      age: String(p.ageYears),
      height: weightText(p.heightCm, language),
      weight: weightText(p.weightKg, language),
      activity: p.activity,
    },
  };
}

/**
 * The records with an edited profile; null when it isn't valid. Pregnancy or breastfeeding also
 * sets the goal to maintenance (E6), so that an earlier deficit doesn't come back by itself.
 */
export function withProfile(now: UserRecords, draft: Draft, language: string): UserRecords | null {
  const body = bodyProfile(draft);
  if (!body.ok) return null;
  const old = now.profile.profile;
  const { pregnantOrBreastfeeding } = body.profile;
  // An untouched weight keeps its full precision: the field shows two decimals of an average.
  const same =
    body.profile.weightKg === parseDecimalInput(profileDraft(now.profile, language).body.weight);
  const goal = pregnantOrBreastfeeding ? 0 : now.phase.goal;
  return {
    ...now,
    profile: {
      profile: {
        ...old,
        ...body.profile,
        goal,
        weightKg: same ? old.weightKg : body.profile.weightKg,
      },
      eligibility: {
        isAdult: true,
        pregnantOrBreastfeeding,
        edHistoryOrMedical: draft.eligibility.edHistoryOrMedical === true,
      },
    },
    phase: pregnantOrBreastfeeding
      ? { ...now.phase, goal: 0, schedule: [0], weekIndex: 0 }
      : now.phase,
  };
}

/**
 * The records with a new goal: the schedule runs from this week's goal to it in the chosen style
 * (E4), and its first step applies now. Saving the same goal and style changes nothing.
 */
export function withGoal(now: UserRecords, choice: GoalChoice): UserRecords | null {
  const goal = chosenGoal(choice);
  const schedule = goalSchedule(choice, allowedWeekGoal(now.profile, now.phase));
  if (goal === null || schedule === null) return null;
  if (goal === now.phase.goal && choice.style === now.settings.transitionStyle) return now;
  return {
    profile: { ...now.profile, profile: { ...now.profile.profile, goal } },
    settings: { ...now.settings, transitionStyle: choice.style },
    phase: { ...now.phase, goal, schedule, weekIndex: 0 },
  };
}

/** The records with new meal slots, exclusions and batch cooking. */
export function withFood(now: UserRecords, food: FoodChoice): UserRecords {
  return {
    ...now,
    settings: {
      ...now.settings,
      slots: slotsOf(food),
      exclusions: { allergens: food.allergens, diet: food.diet },
      batchCooking: food.batchCooking,
    },
  };
}

/** What a plan is made from: when it changes, the remaining days no longer fit. */
function planInput({ profile, settings, phase }: UserRecords): string {
  const { slots, exclusions, batchCooking } = settings;
  const allergens = [...exclusions.allergens].sort();
  const targets = weekTargets(profile, phase);
  return JSON.stringify([targets, slots, allergens, exclusions.diet, batchCooking]);
}

/**
 * The stored plans re-planned from `today` for the changed records: every plan with days left,
 * around its eaten and locked meals. Empty when the change doesn't affect plans. Throws when the
 * new records give no macro targets.
 */
export function replanned(
  now: UserRecords,
  next: UserRecords,
  input: {
    plans: PlanRecord[];
    today: string;
    seed: number;
    recipes: Recipe[];
    keptRecipes: Recipe[];
    lookup: NutritionLookup;
  },
): PlanRecord[] {
  const targets = weekTargets(next.profile, next.phase);
  if (!targets) throw new Error("No macro targets for this profile and goal");
  if (planInput(now) === planInput(next)) return [];
  const { plans, today, seed, recipes, keptRecipes, lookup } = input;
  return plans.flatMap((record) => {
    const fromDate = replanFrom(record, today);
    if (fromDate === null) return [];
    const { settings } = next;
    return [
      replanRecord(record, { targets, settings, recipes, keptRecipes, lookup, seed, fromDate }),
    ];
  });
}
