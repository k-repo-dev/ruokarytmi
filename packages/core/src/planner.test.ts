import { describe, expect, test } from "vitest";
import type { DailyTargets } from "./dayLp";
import { type Diet, eligibleRecipes, mulberry32, planDay } from "./planner";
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

describe("planDay", () => {
  const foods: Record<string, [number, number, number]> = {
    p: [1, 0, 0],
    f: [0, 1, 0],
    c: [0, 0, 1],
  };
  const lookup: NutritionLookup = (key) => {
    const [proteinPerG = 0, fatPerG = 0, carbPerG = 0] = foods[key] ?? [];
    return {
      kcalPerG: 4 * proteinPerG + 9 * fatPerG + 4 * carbPerG,
      proteinPerG,
      fatPerG,
      carbPerG,
      tags: { allergens: [], vegan: true, vegetarian: true },
      ediblePct: 100,
    };
  };
  const meal = (id: string, slot: MealSlot, maxP: number, maxC: number): Recipe => ({
    id,
    slots: [slot],
    names: { fi: id, sv: id, en: id },
    steps: { fi: ["s"], sv: ["s"], en: ["s"] },
    reviewed: { fi: true, sv: true, en: true },
    ingredients: [
      { key: "p", role: "protein", minG: 0, baseG: Math.min(30, maxP), maxG: maxP },
      { key: "f", role: "fat", minG: 0, baseG: 10, maxG: 40 },
      { key: "c", role: "carb", minG: 0, baseG: Math.min(80, maxC), maxG: maxC },
    ],
    source: "library",
  });
  // 100 g protein, 50 g fat, 250 g carbs = 1850 kcal over two meals
  const targets: DailyTargets = { kcal: 1850, proteinG: 100, fatG: 50, carbG: 250 };
  /** A scripted rng: returns the given values in turn, then repeats the last. */
  const script = (...xs: number[]) => {
    let i = 0;
    return () => xs[Math.min(i++, xs.length - 1)] ?? 0;
  };
  const big = (id: string, slot: MealSlot) => meal(id, slot, 100, 200);
  const tiny = (id: string, slot: MealSlot) => meal(id, slot, 5, 10);

  test("a feasible day is on target, one rounded meal per slot", () => {
    const eligible = { lunch: [big("l1", "lunch")], dinner: [big("d1", "dinner")] };
    const day = planDay({ targets, slots: ["lunch", "dinner"], eligible, lookup, rng: script(0) });
    expect(day.status).toEqual({ kind: "onTarget" });
    expect(day.meals.map((m) => [m.slot, m.recipeId])).toEqual([
      ["lunch", "l1"],
      ["dinner", "d1"],
    ]);
    for (const m of day.meals) for (const g of Object.values(m.grams)) expect(g % 5).toBe(0);
  });

  test("retries until an attempt is on target", () => {
    // The dinner (≤ 50 g protein) can't carry the day: the tiny lunch (≤ 5 g) misses protein,
    // the big one doesn't. Attempt 1 picks the tiny lunch (index 0), attempt 2 the big one.
    const eligible = {
      lunch: [tiny("small", "lunch"), big("large", "lunch")],
      dinner: [meal("d1", "dinner", 50, 120)],
    };
    const day = planDay({
      targets,
      slots: ["lunch", "dinner"],
      eligible,
      lookup,
      rng: script(0, 0, 0.9, 0),
    });
    expect(day.status).toEqual({ kind: "onTarget" });
    expect(day.meals[0]?.recipeId).toBe("large");
  });

  test("no attempt on target: the closest one is kept, as a gap with numbers", () => {
    // Only tiny recipes: every attempt is LP-infeasible and falls back to rounded base amounts.
    const eligible = {
      lunch: [tiny("t1", "lunch"), tiny("t2", "lunch")],
      dinner: [tiny("t3", "dinner")],
    };
    const day = planDay({
      targets,
      slots: ["lunch", "dinner"],
      eligible,
      lookup,
      rng: mulberry32(3),
    });
    expect(day.status.kind).toBe("gap");
    if (day.status.kind !== "gap") return;
    expect(day.status.kcalDiffPct).toBeLessThan(-5);
    expect(day.status.proteinDiffG).toBeLessThan(-10);
    expect(day.meals).toHaveLength(2);
  });

  test("a closer attempt beats an earlier, worse one", () => {
    // Attempt 1: tiny lunch (far off); attempt 2: medium lunch (closer, still a gap); then tiny again.
    const medium = meal("medium", "lunch", 40, 100);
    const eligible = { lunch: [tiny("small", "lunch"), medium], dinner: [tiny("d", "dinner")] };
    const day = planDay({
      targets,
      slots: ["lunch", "dinner"],
      eligible,
      lookup,
      rng: script(0, 0, 0.9, 0, 0),
    });
    expect(day.status.kind).toBe("gap");
    expect(day.meals[0]?.recipeId).toBe("medium");
  });

  test("a slot with no eligible recipe is skipped", () => {
    const eligible = { dinner: [big("d1", "dinner")] };
    const day = planDay({
      targets,
      slots: ["breakfast", "dinner"],
      eligible,
      lookup,
      rng: script(0),
    });
    expect(day.meals.map((m) => m.slot)).toEqual(["dinner"]);
  });

  test("no recipes at all: no meals, a −100% gap, no exception", () => {
    const day = planDay({ targets, slots: ["lunch"], eligible: {}, lookup, rng: script(0) });
    expect(day).toEqual({
      meals: [],
      totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 },
      status: { kind: "gap", kcalDiffPct: -100, proteinDiffG: -100 },
    });
  });
});
