import type {
  Exclusions,
  FixedMeals,
  GoalPercent,
  MealSlot,
  Profile,
  Recipe,
  TransitionStyle,
  WeekPlan,
} from "@ruokarytmi/core";

/** The answers to "who it's for" (E6), as `eligibility` (#4) takes them. */
export interface EligibilityAnswers {
  isAdult: boolean;
  pregnantOrBreastfeeding: boolean;
  edHistoryOrMedical: boolean;
}

export interface ProfileRecord {
  profile: Profile;
  eligibility: EligibilityAnswers;
}

export interface SettingsRecord {
  slots: MealSlot[];
  exclusions: Exclusions;
  batchCooking: boolean;
  transitionStyle: TransitionStyle;
}

/** The current goal and the weekly goals leading to it (E4); `weekIndex` is into `schedule`. */
export interface PhaseRecord {
  goal: GoalPercent;
  schedule: GoalPercent[];
  weekIndex: number;
  /** The last weekly update (E8) and whether it had enough weigh-ins to change the weight. */
  lastUpdate?: { date: string; recomputed: boolean };
}

/** A week's plan with each day's locked and eaten meals, by date. */
export interface PlanRecord {
  weekStart: string;
  plan: WeekPlan;
  fixed: Record<string, FixedMeals>;
}

export interface WeighInRecord {
  date: string;
  kg: number;
}

/** A ticked shopping-list item: its presence is the tick. */
export interface ShoppingTickRecord {
  from: string;
  to: string;
  itemKey: string;
}

/** Each store's record type. */
export interface StoreRecords {
  profile: ProfileRecord;
  settings: SettingsRecord;
  phase: PhaseRecord;
  plans: PlanRecord;
  weighIns: WeighInRecord;
  shoppingTicks: ShoppingTickRecord;
  savedRecipes: Recipe;
}

export type StoreName = keyof StoreRecords;
