import { ALLERGENS, type Exclusions, type MealSlot, replanWeek } from "@ruokarytmi/core";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { SAMPLES } from "../storage/storage.fixtures";
import { planFirstWeek } from "../plan";
import { libraryRecipes } from "../today/data";
import { emptySlotsOn, slotsWithoutRecipe } from "./emptySlots";

describe("emptySlotsOn", () => {
  const [day] = SAMPLES.plans.plan.days;
  if (!day) throw new Error("no day");

  test("names the plan's empty slots that the day lacks", () => {
    expect(emptySlotsOn({ days: [day], emptySlots: ["snack"] }, day)).toEqual(["snack"]);
    expect(emptySlotsOn({ days: [day], emptySlots: [] }, day)).toEqual([]);
  });

  test("leaves out a slot the day still has a meal for", () => {
    const plan = { days: [day], emptySlots: ["breakfast" as const, "snack" as const] };
    expect(emptySlotsOn(plan, day)).toEqual(["snack"]);
  });
});

describe("slotsWithoutRecipe equals the plan's emptySlots", () => {
  /** Case A (E11) at −5%, with 5 slots. */
  const profile = {
    ...SAMPLES.profile,
    profile: {
      sex: "male" as const,
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: "moderate" as const,
      goal: -5 as const,
      pregnantOrBreastfeeding: false,
    },
  };
  const slots: MealSlot[] = ["breakfast", "lunch", "dinner", "snack", "snack"];
  const planned = (exclusions: Exclusions) =>
    planFirstWeek({
      profile,
      settings: { ...SAMPLES.settings, slots, exclusions },
      phase: { goal: -5, schedule: [-5], weekIndex: 0 },
      startDate: "2026-12-28",
      seed: 1,
      recipes: libraryRecipes(),
      lookup: nutritionLookup,
    }).plan.emptySlots;

  test.each<[string, Exclusions, MealSlot[]]>([
    ["vegan without soy", { diet: "vegan", allergens: ["soy"] }, ["breakfast"]],
    ["case A's settings", { diet: "omnivore", allergens: [] }, []],
  ])("%s", (_, exclusions, expected) => {
    expect(slotsWithoutRecipe(slots, exclusions)).toEqual(expected);
    expect(planned(exclusions)).toEqual(expected);
  });

  test("for each diet without each allergen, and without all of them", () => {
    // Re-planning a week with no days gives the planner's emptySlots without solving any meals.
    const replanned = (exclusions: Exclusions) =>
      replanWeek({
        targets: { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 },
        slots,
        recipes: libraryRecipes(),
        exclusions,
        batchCooking: false,
        seed: 1,
        lookup: nutritionLookup,
        week: { days: [], emptySlots: [] },
        fromDate: "2026-12-28",
        fixed: {},
      }).plan.emptySlots;
    for (const diet of ["omnivore", "vegetarian", "vegan"] as const) {
      for (const allergens of [...ALLERGENS.map((a) => [a]), [...ALLERGENS]]) {
        const exclusions = { diet, allergens };
        expect(slotsWithoutRecipe(slots, exclusions)).toEqual(replanned(exclusions));
      }
    }
  });
});
