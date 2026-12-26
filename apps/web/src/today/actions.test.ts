import { swapCandidates } from "@ruokarytmi/core";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { onboardingRecords } from "../onboarding/records";
import { EMPTY_FOOD } from "../onboarding/food";
import { planFirstWeek, weekTargets } from "../plan";
import type { PlanRecord } from "../storage";
import { applySwap, fixedOf, planContext, setFixed } from "./actions";
import { libraryRecipes } from "./data";

const records = onboardingRecords({
  eligibility: { isAdult: true, pregnantOrBreastfeeding: false, edHistoryOrMedical: false },
  body: { sex: "male", age: "30", height: "180", weight: "80", activity: "moderate" },
  goal: { direction: "lose", pace: "comfortable", recent: "maintaining", style: "gradual" },
  food: { ...EMPTY_FOOD, batchCooking: true },
});
const week = planFirstWeek({
  ...records,
  startDate: "2026-12-26",
  seed: 7,
  recipes: libraryRecipes(),
  lookup: nutritionLookup,
});
const targets = weekTargets(records.profile, records.phase);
if (!targets) throw new Error("no targets");
const ctx = planContext(targets, records.settings, libraryRecipes(), nutritionLookup);

describe("setFixed", () => {
  test("adds and removes indices, sorted, per date", () => {
    let r: PlanRecord = week;
    r = setFixed(r, "2026-12-26", "eaten", 2, true);
    r = setFixed(r, "2026-12-26", "eaten", 0, true);
    r = setFixed(r, "2026-12-26", "locked", 1, true);
    expect(fixedOf(r, "2026-12-26")).toEqual({ eaten: [0, 2], locked: [1] });
    r = setFixed(r, "2026-12-26", "eaten", 2, false);
    expect(fixedOf(r, "2026-12-26")).toEqual({ eaten: [0], locked: [1] });
    expect(fixedOf(r, "2026-12-27")).toEqual({ eaten: [], locked: [] });
  });
});

describe("applySwap", () => {
  test("swapping a batch-cooked dinner leaves neither day linked (#13)", () => {
    const [day0, day1] = week.plan.days;
    const dinner = day0?.meals.findIndex((m) => m.slot === "dinner") ?? -1;
    expect(day0?.meals[dinner]?.batchWith).toBe("2026-12-27");
    expect(day1?.meals.some((m) => m.batchWith === "2026-12-26")).toBe(true);
    if (!day0) throw new Error("no day");
    const [candidate] = swapCandidates(day0, dinner, fixedOf(week, day0.date), ctx);
    if (!candidate) throw new Error("no candidate");
    const swapped = applySwap(week, 0, dinner, candidate.recipe, ctx);
    expect(swapped.plan.days[0]?.meals[dinner]?.recipeId).toBe(candidate.recipe.id);
    for (const d of swapped.plan.days.slice(0, 2)) {
      expect(d.meals.every((m) => m.batchWith === undefined)).toBe(true);
    }
  });

  test("an eaten meal keeps its exact amounts through a swap elsewhere", () => {
    const eaten = setFixed(week, "2026-12-27", "eaten", 0, true);
    const day = eaten.plan.days[1];
    if (!day) throw new Error("no day");
    const target = day.meals.findIndex((m, i) => i > 0 && m.batchWith === undefined);
    const [candidate] = swapCandidates(day, target, fixedOf(eaten, day.date), ctx);
    if (!candidate) throw new Error("no candidate");
    const swapped = applySwap(eaten, 1, target, candidate.recipe, ctx);
    expect(swapped.plan.days[1]?.meals[0]).toEqual(day.meals[0]);
    expect(swapped.fixed).toEqual(eaten.fixed);
  });
});
