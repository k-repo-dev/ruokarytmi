import { nutritionLookup } from "@ruokarytmi/fooddb";
import { expect, test } from "vitest";
import { SAMPLES } from "../storage/storage.fixtures";
import { allRecipes, libraryRecipes, pickableRecipes } from "../today/data";
import { mealTotals } from "../today/meal";
import { baseMeal, usedFromToday } from "./saved";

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

test("usedFromToday finds the recipe on days from today on, in any stored plan", () => {
  const used = (id: string, today: string) => usedFromToday([SAMPLES.plans], id, today);
  expect(used("overnight-oats", "2026-12-27")).toBe(true);
  expect(used("overnight-oats", "2026-12-28")).toBe(true);
  expect(used("overnight-oats", "2026-12-29")).toBe(false);
  expect(used("other", "2026-12-28")).toBe(false);
  expect(usedFromToday([], "overnight-oats", "2026-12-28")).toBe(false);
});

test("a saved recipe can be shown and swapped in, but new plans never pick it, also when it has a library id", () => {
  const generated = { ...saved, id: "generated-1" };
  expect(allRecipes([generated])).toContain(generated);
  expect(pickableRecipes([generated])).toEqual(libraryRecipes());
  const id = libraryRecipes()[0]?.id ?? "";
  expect(pickableRecipes([{ ...saved, id }]).map((r) => r.id)).not.toContain(id);
});
