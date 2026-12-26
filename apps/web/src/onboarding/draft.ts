/** A yes/no answer, `null` until given. */
export type Answer = boolean | null;

/** Everything typed or chosen in onboarding, before it becomes stored records. */
export interface Draft {
  eligibility: {
    isAdult: Answer;
    pregnantOrBreastfeeding: Answer;
    edHistoryOrMedical: Answer;
  };
}

export const EMPTY_DRAFT: Draft = {
  eligibility: { isAdult: null, pregnantOrBreastfeeding: null, edHistoryOrMedical: null },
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
