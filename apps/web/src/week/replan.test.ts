import { nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { EMPTY_FOOD } from "../onboarding/food";
import { onboardingRecords } from "../onboarding/records";
import { planFirstWeek, weekTargets } from "../plan";
import { setFixed } from "../today/actions";
import { libraryRecipes } from "../today/data";
import { keptMeals, replanFrom, replanRecord } from "./week";

const records = onboardingRecords({
  eligibility: { isAdult: true, pregnantOrBreastfeeding: false, edHistoryOrMedical: false },
  body: { sex: "male", age: "30", height: "180", weight: "80", activity: "moderate" },
  goal: { direction: "lose", pace: "comfortable", recent: "maintaining", style: "gradual" },
  food: EMPTY_FOOD,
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
const input = {
  targets,
  settings: records.settings,
  recipes: libraryRecipes(),
  lookup: nutritionLookup,
  seed: 8,
};

describe("replanFrom and keptMeals", () => {
  test("from today, or the first day of a plan that starts later; null after the last day", () => {
    expect(replanFrom(week, "2026-12-28")).toBe("2026-12-28");
    expect(replanFrom(week, "2026-12-20")).toBe("2026-12-26");
    expect(replanFrom(week, "2027-01-02")).toBeNull();
  });

  test("counts eaten or locked meals from the date on, a meal both eaten and locked once", () => {
    let r = setFixed(week, "2026-12-26", "eaten", 0, true);
    r = setFixed(r, "2026-12-27", "eaten", 1, true);
    r = setFixed(r, "2026-12-27", "locked", 1, true);
    r = setFixed(r, "2026-12-28", "locked", 2, true);
    expect(keptMeals(r, "2026-12-27")).toBe(2);
    expect(keptMeals(r, "2026-12-26")).toBe(3);
  });
});

describe("replanRecord", () => {
  test("earlier days and eaten meals stay; the rest changes", () => {
    const eaten = setFixed(week, "2026-12-27", "eaten", 0, true);
    const next = replanRecord(eaten, { ...input, fromDate: "2026-12-27" });
    expect(next.weekStart).toBe(week.weekStart);
    expect(next.plan.days[0]).toEqual(week.plan.days[0]);
    expect(next.plan.days[1]?.meals[0]).toEqual(week.plan.days[1]?.meals[0]);
    expect(next.fixed).toEqual(eaten.fixed);
    expect(next.plan.days.slice(1)).not.toEqual(week.plan.days.slice(1));
  });
});
