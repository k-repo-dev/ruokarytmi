import { ALLERGENS, type Exclusions, type MealSlot, replanWeek } from "@ruokarytmi/core";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { SAMPLES } from "../storage/storage.fixtures";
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
  const slots: MealSlot[] = ["breakfast", "lunch", "dinner", "snack", "snack"];
  /** Re-planning a week with no days gives the planner's emptySlots without solving any meals. */
  const planned = (exclusions: Exclusions, recipes = libraryRecipes()) =>
    replanWeek({
      targets: { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 },
      slots,
      recipes,
      exclusions,
      batchCooking: false,
      seed: 1,
      lookup: nutritionLookup,
      week: { days: [], emptySlots: [] },
      fromDate: "2026-12-28",
      fixed: {},
    }).plan.emptySlots;

  /** The library with a soy recipe as its only breakfast; the full one has no gaps (#57). */
  const soyBreakfast = libraryRecipes().filter(
    (r) => !r.slots.includes("breakfast") || r.id === "tofu-potato-scramble",
  );

  test.each<[string, Exclusions, MealSlot[]]>([
    ["vegan without soy", { diet: "vegan", allergens: ["soy"] }, ["breakfast"]],
    ["case A's settings", { diet: "omnivore", allergens: [] }, []],
  ])("only a soy breakfast, %s", (_, exclusions, expected) => {
    expect(slotsWithoutRecipe(slots, exclusions, soyBreakfast)).toEqual(expected);
    expect(planned(exclusions, soyBreakfast)).toEqual(expected);
  });

  test("the library fills every slot for each diet without any one allergen, or all of them", () => {
    for (const diet of ["omnivore", "vegetarian", "vegan"] as const) {
      for (const allergens of [...ALLERGENS.map((a) => [a]), [...ALLERGENS]]) {
        const exclusions = { diet, allergens };
        expect(slotsWithoutRecipe(slots, exclusions)).toEqual([]);
        expect(planned(exclusions)).toEqual([]);
      }
    }
  });
});
