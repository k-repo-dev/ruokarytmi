import { describe, expect, test } from "vitest";
import { checkEligibility, EMPTY_DRAFT } from "./draft";

const answers = (isAdult: boolean | null, pregnant: boolean | null, medical: boolean | null) => ({
  ...EMPTY_DRAFT,
  eligibility: { isAdult, pregnantOrBreastfeeding: pregnant, edHistoryOrMedical: medical },
});

describe("checkEligibility (E6)", () => {
  test("every question must be answered", () => {
    expect(checkEligibility(EMPTY_DRAFT)).toBe("onboarding.eligibility.unanswered");
    expect(checkEligibility(answers(true, false, null))).toBe("onboarding.eligibility.unanswered");
  });

  test("under 18 is blocked, even with the other answers missing", () => {
    expect(checkEligibility(answers(false, null, null))).toBe("onboarding.eligibility.blocked");
  });

  test("pregnant and a medical history may continue (maintenance only, the notice)", () => {
    expect(checkEligibility(answers(true, true, true))).toBeNull();
    expect(checkEligibility(answers(true, false, false))).toBeNull();
  });
});
