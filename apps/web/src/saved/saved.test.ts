import { nutritionLookup } from "@ruokarytmi/fooddb";
import { expect, test } from "vitest";
import { SAMPLES } from "../storage/storage.fixtures";
import { allRecipes, libraryRecipes, pickableRecipes } from "../today/data";
import { mealTotals } from "../today/meal";
import { baseMeal, usedInPlan } from "./saved";

const saved = SAMPLES.savedRecipes;

test("baseMeal takes base grams and the lower-middle piece option", () => {
  expect(baseMeal(saved)).toEqual({
    slot: "breakfast",
    recipeId: saved.id,
    pieces: { eggs: 2 },
    grams: { "oat-flakes": 80 },
  });
  for (const recipe of libraryRecipes()) {
    expect(mealTotals(baseMeal(recipe), recipe, nutritionLookup).kcal).toBeGreaterThan(0);
  }
});

test("usedInPlan finds the recipe on any day of any stored plan", () => {
  expect(usedInPlan([SAMPLES.plans], "overnight-oats")).toBe(true);
  expect(usedInPlan([SAMPLES.plans], "other")).toBe(false);
  expect(usedInPlan([], "overnight-oats")).toBe(false);
});

test("a saved recipe can be shown but is never picked, also when it has a library id", () => {
  const generated = { ...saved, id: "generated-1" };
  expect(allRecipes([generated])).toContain(generated);
  expect(pickableRecipes([generated])).toEqual(libraryRecipes());
  const id = libraryRecipes()[0]?.id ?? "";
  expect(pickableRecipes([{ ...saved, id }]).map((r) => r.id)).not.toContain(id);
});
