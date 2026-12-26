import {
  type ActivityLevel,
  type FormulaSex,
  parseDecimalInput,
  type Profile,
  ProfileSchema,
} from "@ruokarytmi/core";

import { EMPTY_FOOD, type FoodChoice } from "./food";
import { EMPTY_GOAL, type GoalChoice } from "./goal";

/** A yes/no answer, `null` until given. */
export type Answer = boolean | null;

/** Everything typed or chosen in onboarding, before it becomes stored records. */
export interface Draft {
  eligibility: {
    isAdult: Answer;
    pregnantOrBreastfeeding: Answer;
    edHistoryOrMedical: Answer;
  };
  /** Numbers as typed, so "79,6" can be shown back as typed. */
  body: {
    sex: FormulaSex | null;
    age: string;
    height: string;
    weight: string;
    activity: ActivityLevel | null;
  };
  goal: GoalChoice;
  food: FoodChoice;
}

export const EMPTY_DRAFT: Draft = {
  eligibility: { isAdult: null, pregnantOrBreastfeeding: null, edHistoryOrMedical: null },
  body: { sex: null, age: "", height: "", weight: "", activity: null },
  goal: EMPTY_GOAL,
  food: EMPTY_FOOD,
};

/** Why the user can't leave a step yet: an i18n key, or null when they can. */
export type StepCheck = string | null;

export function checkEligibility(d: Draft): StepCheck {
  const e = d.eligibility;
  if (e.isAdult === false) return "onboarding.eligibility.blocked";
  if (e.isAdult === null || e.pregnantOrBreastfeeding === null || e.edHistoryOrMedical === null) {
    return "onboarding.eligibility.unanswered";
  }
  return null;
}

export const BODY_FIELDS = ["sex", "ageYears", "heightCm", "weightKg", "activity"] as const;
export type BodyField = (typeof BODY_FIELDS)[number];

/**
 * The profile the body step describes, at maintenance, or an i18n key per field that is
 * missing or out of range (`profile.<field>.<range|integer|invalid>`, #4).
 */
export function bodyProfile(
  d: Draft,
): { ok: true; profile: Profile } | { ok: false; errors: Partial<Record<BodyField, string>> } {
  const candidate = {
    sex: d.body.sex,
    ageYears: parseDecimalInput(d.body.age),
    heightCm: parseDecimalInput(d.body.height),
    weightKg: parseDecimalInput(d.body.weight),
    activity: d.body.activity,
    goal: 0,
    pregnantOrBreastfeeding: d.eligibility.pregnantOrBreastfeeding === true,
  };
  const result = ProfileSchema.safeParse(candidate);
  if (result.success) return { ok: true, profile: result.data };
  const errors: Partial<Record<BodyField, string>> = {};
  for (const issue of result.error.issues) {
    const field = BODY_FIELDS.find((f) => f === issue.path[0]);
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors };
}

export function checkBody(d: Draft): StepCheck {
  return bodyProfile(d).ok ? null : "onboarding.body.fix";
}
