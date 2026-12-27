import {
  ACTIVITY_FACTOR,
  allowedGoals,
  bmrKcal,
  DEFICIT_FLOOR_KCAL,
  DEFAULT_PROTEIN_G_PER_KG,
  type GoalPercent,
  macroTargets,
  type MacroTargets,
  previousPhaseToGoal,
  type Profile,
  targetKcal,
  tdeeKcal,
  transitionSchedule,
  type TransitionStyle,
} from "@ruokarytmi/core";

export type Direction = "lose" | "gain" | "maintain" | "unsure";
export type Pace = "comfortable" | "faster";
export type RecentEating = Parameters<typeof previousPhaseToGoal>[0];

export interface GoalChoice {
  direction: Direction | null;
  pace: Pace;
  recent: RecentEating | null;
  style: TransitionStyle;
}

export const EMPTY_GOAL: GoalChoice = {
  direction: null,
  pace: "comfortable",
  recent: null,
  style: "gradual",
};

/** Lose or gain 5% (comfortable) or 10% (faster); maintain and "not sure yet" are 0 (E3). */
export function goalPercent(direction: Direction, pace: Pace): GoalPercent {
  const step = pace === "comfortable" ? 5 : 10;
  if (direction === "lose") return step === 5 ? -5 : -10;
  if (direction === "gain") return step === 5 ? 5 : 10;
  return 0;
}

/** Why an option is not offered: an i18n key and its values, or null when it is. */
export type Unavailable = { key: string; values?: Record<string, number> } | null;

/**
 * Which goal options the profile allows (E5, E6): pregnancy or breastfeeding allows only
 * maintenance; a deficit whose target is below the floor is not offered.
 */
export function goalAvailability(profile: Profile): {
  direction: Record<Direction, Unavailable>;
  pace: Record<Pace, Unavailable>;
} {
  const allowed = allowedGoals(profile);
  const pregnant = { key: "onboarding.goal.pregnantReason" };
  const floor = {
    key: "onboarding.goal.floorReason",
    values: { kcal: DEFICIT_FLOOR_KCAL[profile.sex] },
  };
  const reason = (goal: GoalPercent): Unavailable =>
    allowed.includes(goal) ? null : profile.pregnantOrBreastfeeding ? pregnant : floor;
  return {
    direction: {
      lose: reason(-5) && reason(-10),
      gain: reason(5) && reason(10),
      maintain: null,
      unsure: null,
    },
    pace: { comfortable: reason(-5), faster: reason(-10) },
  };
}

/** The goal the choices give, or null while a needed answer is missing. */
export function chosenGoal(choice: GoalChoice): GoalPercent | null {
  return choice.direction === null ? null : goalPercent(choice.direction, choice.pace);
}

/** The step's i18n error key, or null when the user may continue. */
export function checkGoal(choice: GoalChoice, profile: Profile, from?: GoalPercent): string | null {
  const goal = chosenGoal(choice);
  if (goal === null || startGoal(choice, from) === null) return "onboarding.goal.unanswered";
  return allowedGoals(profile).includes(goal) ? null : "onboarding.goal.unavailable";
}

/** The choices that give a goal, for changing it in Settings; the start is known there. */
export function choiceOf(goal: GoalPercent, style: TransitionStyle): GoalChoice {
  return {
    direction: goal < 0 ? "lose" : goal > 0 ? "gain" : "maintain",
    pace: Math.abs(goal) === 10 ? "faster" : "comfortable",
    recent: null,
    style,
  };
}

/** Where the transition starts: `from` when known, else how the user has been eating. */
function startGoal(choice: GoalChoice, from?: GoalPercent): GoalPercent | null {
  if (from !== undefined) return from;
  return choice.recent === null ? null : previousPhaseToGoal(choice.recent);
}

/** Weekly goals from `from`, or from how the user has been eating, to the chosen goal (E4). */
export function goalSchedule(choice: GoalChoice, from?: GoalPercent): GoalPercent[] | null {
  const goal = chosenGoal(choice);
  const start = startGoal(choice, from);
  if (goal === null || start === null) return null;
  return transitionSchedule(start, goal, choice.style);
}

/** The transition style matters only when the start is more than one 5-point step away. */
export function transitionMatters(choice: GoalChoice, from?: GoalPercent): boolean {
  const goal = chosenGoal(choice);
  const start = startGoal(choice, from);
  if (goal === null || start === null) return false;
  return Math.abs(goal - start) > 5;
}

export interface Estimate {
  bmrKcal: number;
  activityFactor: number;
  tdeeKcal: number;
  goal: GoalPercent;
  targetKcal: number;
  proteinGPerKg: number;
  macros: MacroTargets | null;
}

/** The estimate panel's numbers (D4, E9) for a profile at a goal. */
export function estimate(profile: Profile, goal: GoalPercent): Estimate {
  const bmr = bmrKcal(profile);
  const tdee = tdeeKcal(bmr, profile.activity);
  const kcal = targetKcal(tdee, goal);
  const result = macroTargets({
    kcal,
    weightKg: profile.weightKg,
    heightCm: profile.heightCm,
    goal,
  });
  const protein =
    goal < 0
      ? DEFAULT_PROTEIN_G_PER_KG.deficit
      : goal > 0
        ? DEFAULT_PROTEIN_G_PER_KG.surplus
        : DEFAULT_PROTEIN_G_PER_KG.maintenance;
  return {
    bmrKcal: bmr,
    activityFactor: ACTIVITY_FACTOR[profile.activity],
    tdeeKcal: tdee,
    goal,
    targetKcal: kcal,
    proteinGPerKg: protein,
    macros: result.ok ? result.targets : null,
  };
}
