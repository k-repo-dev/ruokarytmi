import { loadRecipeLibrary, nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { planFirstWeek, weekTargets } from "../plan";
import { STORE_SCHEMAS } from "../storage/schemas";
import { type Draft, EMPTY_DRAFT } from "./draft";
import { EMPTY_FOOD } from "./food";
import { onboardingRecords } from "./records";

const caseA: Draft = {
  eligibility: { isAdult: true, pregnantOrBreastfeeding: false, edHistoryOrMedical: false },
  body: { sex: "male", age: "30", height: "180", weight: "80", activity: "moderate" },
  goal: { direction: "lose", pace: "comfortable", recent: "maintaining", style: "gradual" },
  food: EMPTY_FOOD,
};

describe("onboardingRecords", () => {
  test("case A becomes valid profile, settings and phase records", () => {
    const r = onboardingRecords(caseA);
    expect(r.profile.profile).toMatchObject({ weightKg: 80, goal: -5 });
    expect(r.settings).toEqual({
      slots: ["breakfast", "lunch", "dinner", "snack"],
      exclusions: { allergens: [], diet: "omnivore" },
      batchCooking: false,
      transitionStyle: "gradual",
    });
    expect(r.phase).toEqual({ goal: -5, schedule: [-5], weekIndex: 0 });
    expect(STORE_SCHEMAS.profile.safeParse(r.profile).success).toBe(true);
    expect(STORE_SCHEMAS.settings.safeParse(r.settings).success).toBe(true);
    expect(STORE_SCHEMAS.phase.safeParse(r.phase).success).toBe(true);
  });

  test("this week's targets for case A: 2,620 kcal, 176 g protein, 73 g fat, 315 g carbs", () => {
    const r = onboardingRecords(caseA);
    expect(weekTargets(r.profile, r.phase)).toEqual({
      kcal: 2620,
      proteinG: 176,
      fatG: 73,
      carbG: 315,
    });
  });

  test("a transition starts the first week at the schedule's first goal", () => {
    const r = onboardingRecords({
      ...caseA,
      goal: { ...caseA.goal, pace: "faster", recent: "gaining" },
    });
    expect(r.phase).toEqual({ goal: -10, schedule: [0, -5, -10], weekIndex: 0 });
    expect(weekTargets(r.profile, r.phase)?.kcal).toBe(2760);
  });

  test("an incomplete draft throws", () => {
    expect(() => onboardingRecords(EMPTY_DRAFT)).toThrow("incomplete");
    expect(() => onboardingRecords({ ...caseA, goal: { ...caseA.goal, recent: null } })).toThrow();
  });
});

describe("planFirstWeek", () => {
  test("case A gets a valid seven-day plan from the start date with the library", () => {
    const records = onboardingRecords({
      ...caseA,
      food: { ...EMPTY_FOOD, diet: "vegetarian", allergens: ["milk"], batchCooking: true },
    });
    const plan = planFirstWeek({
      ...records,
      startDate: "2026-12-26",
      seed: 1,
      recipes: loadRecipeLibrary(),
      lookup: nutritionLookup,
    });
    expect(plan.weekStart).toBe("2026-12-26");
    expect(plan.plan.days.map((d) => d.date)).toEqual([
      "2026-12-26",
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
    ]);
    expect(plan.plan.days[1]?.meals.some((m) => m.batchWith === "2026-12-26")).toBe(true);
    expect(STORE_SCHEMAS.plans.safeParse(plan).success).toBe(true);
  });
});
