import { describe, expect, test } from "vitest";
import { type Diet, eligibleRecipes, mulberry32 } from "./planner";
import type { Allergen, IngredientTags, MealSlot, NutritionLookup, Recipe } from "./recipe";

const take = (rng: () => number, n: number) => Array.from({ length: n }, () => rng());

describe("mulberry32", () => {
  test("the same seed gives the same sequence", () => {
    expect(take(mulberry32(42), 100)).toEqual(take(mulberry32(42), 100));
  });

  test("different seeds give different sequences", () => {
    expect(take(mulberry32(1), 10)).not.toEqual(take(mulberry32(2), 10));
  });

  test("matches the reference mulberry32 output for seed 1", () => {
    expect(take(mulberry32(1), 3)).toEqual([
      0.6270739405881613, 0.002735721180215478, 0.5274470399599522,
    ]);
  });

  test("values are in [0, 1) and roughly uniform", () => {
    const xs = take(mulberry32(7), 10_000);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean).toBeGreaterThan(0.49);
    expect(mean).toBeLessThan(0.51);
    const buckets = new Array<number>(10).fill(0);
    for (const x of xs) buckets[Math.floor(x * 10)] = (buckets[Math.floor(x * 10)] ?? 0) + 1;
    for (const b of buckets) expect(b).toBeGreaterThan(900);
  });

  test("the seed wraps to 32 bits", () => {
    expect(take(mulberry32(2 ** 32 + 5), 5)).toEqual(take(mulberry32(5), 5));
  });
});

describe("eligibleRecipes", () => {
  const tags: Record<string, IngredientTags> = {
    oats: { allergens: ["gluten"], vegan: true, vegetarian: true },
    quark: { allergens: ["milk"], vegan: false, vegetarian: true },
    tofu: { allergens: ["soy"], vegan: true, vegetarian: true },
    chicken: { allergens: [], vegan: false, vegetarian: false },
  };
  const lookup: NutritionLookup = (key) => ({
    kcalPerG: 0,
    proteinPerG: 0,
    fatPerG: 0,
    carbPerG: 0,
    tags: tags[key] ?? { allergens: [], vegan: true, vegetarian: true },
    ediblePct: 100,
  });
  const recipe = (id: string, slots: MealSlot[], keys: string[]): Recipe => ({
    id,
    slots,
    names: { fi: id, sv: id, en: id },
    steps: { fi: ["s"], sv: ["s"], en: ["s"] },
    reviewed: { fi: true, sv: true, en: true },
    ingredients: keys.map((key) => ({ key, role: "carb", minG: 0, baseG: 50, maxG: 100 })),
    source: "library",
  });
  const library = [
    recipe("porridge", ["breakfast"], ["oats"]),
    recipe("oats-quark", ["breakfast", "snack"], ["oats", "quark"]),
    recipe("tofu-bowl", ["lunch", "dinner"], ["tofu"]),
    recipe("chicken-rice", ["lunch", "dinner"], ["chicken"]),
  ];
  const ids = (slot: MealSlot, allergens: Allergen[], diet: Diet) =>
    eligibleRecipes(library, slot, { allergens, diet }, lookup).map((r) => r.id);

  test("the slot must match", () => {
    expect(ids("breakfast", [], "omnivore")).toEqual(["porridge", "oats-quark"]);
    expect(ids("snack", [], "omnivore")).toEqual(["oats-quark"]);
    expect(ids("dinner", [], "omnivore")).toEqual(["tofu-bowl", "chicken-rice"]);
  });

  test("an excluded allergen anywhere in the recipe removes it", () => {
    expect(ids("breakfast", ["milk"], "omnivore")).toEqual(["porridge"]);
    expect(ids("breakfast", ["gluten"], "omnivore")).toEqual([]);
    expect(ids("dinner", ["soy", "milk"], "omnivore")).toEqual(["chicken-rice"]);
  });

  test("diet: vegetarian and vegan", () => {
    expect(ids("dinner", [], "vegetarian")).toEqual(["tofu-bowl"]);
    expect(ids("breakfast", [], "vegetarian")).toEqual(["porridge", "oats-quark"]);
    expect(ids("breakfast", [], "vegan")).toEqual(["porridge"]);
  });
});
