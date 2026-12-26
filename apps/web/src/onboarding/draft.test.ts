import { describe, expect, test } from "vitest";
import { bodyProfile, checkBody, checkEligibility, type Draft, EMPTY_DRAFT } from "./draft";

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

describe("bodyProfile (E1, E7)", () => {
  const body = (b: Partial<Draft["body"]>): Draft => ({
    ...EMPTY_DRAFT,
    body: { sex: "male", age: "30", height: "180", weight: "80", activity: "moderate", ...b },
  });

  test("case A typed in gives the profile at maintenance", () => {
    expect(bodyProfile(body({}))).toEqual({
      ok: true,
      profile: {
        sex: "male",
        ageYears: 30,
        heightCm: 180,
        weightKg: 80,
        activity: "moderate",
        goal: 0,
        pregnantOrBreastfeeding: false,
      },
    });
  });

  test("a decimal comma is accepted: 79,6 kg", () => {
    const result = bodyProfile(body({ weight: " 79,6 " }));
    expect(result.ok && result.profile.weightKg).toBe(79.6);
  });

  test("pregnancy from the eligibility step is carried into the profile", () => {
    const d = body({});
    const result = bodyProfile({
      ...d,
      eligibility: { ...d.eligibility, pregnantOrBreastfeeding: true },
    });
    expect(result.ok && result.profile.pregnantOrBreastfeeding).toBe(true);
  });

  test("each field reports its own error key", () => {
    expect(
      bodyProfile(body({ sex: null, age: "17", height: "", weight: "79.6.1", activity: null })),
    ).toEqual({
      ok: false,
      errors: {
        sex: "profile.sex.invalid",
        ageYears: "profile.ageYears.range",
        heightCm: "profile.heightCm.invalid",
        weightKg: "profile.weightKg.invalid",
        activity: "profile.activity.invalid",
      },
    });
    expect(bodyProfile(body({ age: "30,5", height: "231" }))).toEqual({
      ok: false,
      errors: { ageYears: "profile.ageYears.integer", heightCm: "profile.heightCm.range" },
    });
    expect(checkBody(body({ weight: "34" }))).toBe("onboarding.body.fix");
    expect(checkBody(body({}))).toBeNull();
  });
});
