import type { PhaseRecord, ProfileRecord, SettingsRecord } from "../storage";
import { bodyProfile, checkEligibility, type Draft } from "./draft";
import { checkFood, slotsOf } from "./food";
import { checkGoal, chosenGoal, goalSchedule } from "./goal";

export interface OnboardingRecords {
  profile: ProfileRecord;
  settings: SettingsRecord;
  phase: PhaseRecord;
}

/** The records a finished onboarding saves (#17); throws if a step isn't complete. */
export function onboardingRecords(draft: Draft): OnboardingRecords {
  const body = bodyProfile(draft);
  if (checkEligibility(draft) !== null || !body.ok) throw new Error("Onboarding is incomplete");
  const goal = chosenGoal(draft.goal);
  const schedule = goalSchedule(draft.goal);
  if (checkGoal(draft.goal, body.profile) !== null || goal === null || schedule === null) {
    throw new Error("Onboarding is incomplete");
  }
  if (checkFood(draft.food) !== null) throw new Error("Onboarding is incomplete");
  const e = draft.eligibility;
  return {
    profile: {
      profile: { ...body.profile, goal },
      eligibility: {
        isAdult: e.isAdult === true,
        pregnantOrBreastfeeding: e.pregnantOrBreastfeeding === true,
        edHistoryOrMedical: e.edHistoryOrMedical === true,
      },
    },
    settings: {
      slots: slotsOf(draft.food),
      exclusions: { allergens: draft.food.allergens, diet: draft.food.diet },
      batchCooking: draft.food.batchCooking,
      transitionStyle: draft.goal.style,
    },
    phase: { goal, schedule, weekIndex: 0 },
  };
}
