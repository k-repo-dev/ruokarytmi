import { describe, expect, test } from "vitest";
import type { DailyTargets } from "./dayLp";
import {
  type Diet,
  eligibleRecipes,
  mulberry32,
  planDay,
  type PlanRequest,
  planWeek,
  type WeekPlan,
} from "./planner";
import { LIBRARY, lookup as fixtureLookup } from "./planner.fixtures";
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

describe("planWeek", () => {
  const foods: Record<string, [number, number, number]> = {
    p: [1, 0, 0],
    f: [0, 1, 0],
    c: [0, 0, 1],
    milk: [0.03, 0.01, 0.05],
  };
  const lookup: NutritionLookup = (key) => {
    const [proteinPerG = 0, fatPerG = 0, carbPerG = 0] = foods[key] ?? [];
    const milk = key === "milk";
    return {
      kcalPerG: 4 * proteinPerG + 9 * fatPerG + 4 * carbPerG,
      proteinPerG,
      fatPerG,
      carbPerG,
      tags: { allergens: milk ? ["milk"] : [], vegan: !milk, vegetarian: true },
      ediblePct: 100,
    };
  };
  const recipe = (id: string, slot: MealSlot, extra: string[] = []): Recipe => ({
    id,
    slots: [slot],
    names: { fi: id, sv: id, en: id },
    steps: { fi: ["s"], sv: ["s"], en: ["s"] },
    reviewed: { fi: true, sv: true, en: true },
    ingredients: [
      { key: "p", role: "protein", minG: 0, baseG: 30, maxG: 120 },
      { key: "f", role: "fat", minG: 0, baseG: 15, maxG: 40 },
      { key: "c", role: "carb", minG: 0, baseG: 100, maxG: 250 },
      ...extra.map((key) => ({ key, role: "fixed" as const, minG: 50, baseG: 100, maxG: 150 })),
    ],
    source: "library",
  });
  const library = [
    ...["l1", "l2", "l3", "l4"].map((id) => recipe(id, "lunch")),
    ...["d1", "d2", "d3", "d4"].map((id) => recipe(id, "dinner")),
    recipe("d-milk", "dinner", ["milk"]),
  ];
  const request: PlanRequest = {
    targets: { kcal: 2000, proteinG: 120, fatG: 60, carbG: 245 },
    slots: ["lunch", "dinner"],
    recipes: library,
    exclusions: { allergens: [], diet: "omnivore" },
    batchCooking: false,
    seed: 1,
    startDate: "2026-12-28",
    lookup,
  };
  const uses = (plan: WeekPlan) => {
    const counts = new Map<string, number>();
    for (const d of plan.days)
      for (const m of d.meals) counts.set(m.recipeId, (counts.get(m.recipeId) ?? 0) + 1);
    return counts;
  };

  test("7 consecutive dates, across a year boundary", () => {
    expect(planWeek(request).days.map((d) => d.date)).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  test.each(["2026-02-30", "28.12.2026", ""])("throws on startDate %j", (startDate) => {
    expect(() => planWeek({ ...request, startDate })).toThrow(/startDate/);
  });

  test("same request → deep-equal plan; another seed → another plan", () => {
    expect(planWeek(request)).toEqual(planWeek({ ...request }));
    expect(planWeek(request)).not.toEqual(planWeek({ ...request, seed: 2 }));
  });

  test("batch cooking off: no recipe more than twice", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const n of uses(planWeek({ ...request, seed })).values())
        expect(n).toBeLessThanOrEqual(2);
    }
  });

  test("the cap relaxes when a slot runs out: one lunch recipe is used all week", () => {
    const plan = planWeek({ ...request, recipes: [recipe("only", "lunch"), ...library.slice(4)] });
    expect(uses(plan).get("only")).toBe(7);
  });

  test("batch cooking on: dinners of days 1, 3, 5 repeat on days 2, 4, 6 with identical amounts", () => {
    for (const seed of [1, 2, 3]) {
      const { days } = planWeek({ ...request, batchCooking: true, seed });
      const dinner = (d: number) => days[d]?.meals.find((m) => m.slot === "dinner");
      for (const d of [0, 2, 4]) {
        const first = dinner(d);
        const second = dinner(d + 1);
        expect(first).toBeDefined();
        // Identical apart from the link, which points each dinner at the other's day.
        expect({ ...second, batchWith: undefined }).toEqual({ ...first, batchWith: undefined });
        expect(first?.batchWith).toBe(days[d + 1]?.date);
        expect(second?.batchWith).toBe(days[d]?.date);
      }
    }
  });

  test("exclusions apply: no milk recipe when milk is excluded", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const plan = planWeek({
        ...request,
        seed,
        exclusions: { allergens: ["milk"], diet: "omnivore" },
      });
      expect(uses(plan).has("d-milk")).toBe(false);
    }
  });
});

describe("planWeek: emptySlots", () => {
  const request: PlanRequest = {
    targets: { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 },
    slots: ["breakfast", "lunch", "snack", "dinner"],
    recipes: LIBRARY,
    exclusions: { allergens: [], diet: "omnivore" },
    batchCooking: false,
    seed: 1,
    startDate: "2027-01-04",
    lookup: fixtureLookup,
  };

  test("every breakfast has milk or gluten: excluding both empties the breakfast slot", () => {
    const plan = planWeek({
      ...request,
      exclusions: { allergens: ["milk", "gluten"], diet: "omnivore" },
    });
    expect(plan.emptySlots).toEqual(["breakfast"]);
    for (const day of plan.days) expect(day.meals.some((m) => m.slot === "breakfast")).toBe(false);
  });

  test("nothing excluded: no empty slots", () => {
    expect(planWeek(request).emptySlots).toEqual([]);
  });

  test("a slot requested twice is listed once, in request order", () => {
    const plan = planWeek({
      ...request,
      slots: ["snack", "breakfast", "snack", "dinner"],
      recipes: LIBRARY.filter((r) => r.slots.includes("dinner")),
    });
    expect(plan.emptySlots).toEqual(["snack", "breakfast"]);
  });
});

test("batch cooking off: no meal is linked", () => {
  const plan = planWeek({
    targets: { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 },
    slots: ["breakfast", "lunch", "snack", "dinner"],
    recipes: LIBRARY,
    exclusions: { allergens: [], diet: "omnivore" },
    batchCooking: false,
    seed: 1,
    startDate: "2027-01-04",
    lookup: fixtureLookup,
  });
  for (const day of plan.days) for (const m of day.meals) expect(m).not.toHaveProperty("batchWith");
});

describe("preferred recipes", () => {
  const wanted: Recipe = {
    id: "wanted",
    slots: ["dinner"],
    names: { fi: "w", sv: "w", en: "w" },
    steps: { fi: ["-"], sv: ["-"], en: ["-"] },
    reviewed: { fi: false, sv: false, en: false },
    ingredients: [
      { key: "chicken-breast-strips", role: "protein", minG: 100, baseG: 200, maxG: 300 },
      { key: "wholegrain-pasta", role: "carb", minG: 60, baseG: 120, maxG: 180 },
      { key: "rapeseed-oil", role: "fat", minG: 5, baseG: 10, maxG: 20 },
    ],
    source: "generated",
  };
  const start = "2026-12-28";
  const req: PlanRequest = {
    targets: { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 },
    slots: ["breakfast", "lunch", "dinner", "snack"],
    recipes: LIBRARY,
    exclusions: { allergens: [], diet: "omnivore" },
    batchCooking: false,
    seed: 3,
    startDate: start,
    lookup: fixtureLookup,
  };
  const usedOn = (plan: WeekPlan, id: string) =>
    plan.days.filter((d) => d.meals.some((m) => m.recipeId === id)).map((d) => d.date);

  test("the recipe is used on its day only, and the day is on target", () => {
    const plan = planWeek({ ...req, preferred: { "2026-12-30": wanted } });
    expect(usedOn(plan, "wanted")).toEqual(["2026-12-30"]);
    expect(plan.days[2]?.status).toEqual({ kind: "onTarget" });
    expect(plan.days[2]?.meals.map((m) => m.slot)).toEqual(req.slots);
  });

  test("a recipe that would push the day off target is not used", () => {
    const huge: Recipe = {
      ...wanted,
      ingredients: [{ key: "rapeseed-oil", role: "carb", minG: 400, baseG: 400, maxG: 400 }],
    };
    const plan = planWeek({ ...req, preferred: { [start]: huge } });
    expect(usedOn(plan, "wanted")).toEqual([]);
    expect(plan.days[0]?.status).toEqual({ kind: "onTarget" });
  });

  test("a recipe the exclusions rule out, or for a slot the user doesn't have, is not used", () => {
    const vegan = { allergens: [], diet: "vegan" as const };
    expect(
      usedOn(planWeek({ ...req, exclusions: vegan, preferred: { [start]: wanted } }), "wanted"),
    ).toEqual([]);
    const slots: MealSlot[] = ["breakfast", "lunch", "snack"];
    expect(usedOn(planWeek({ ...req, slots, preferred: { [start]: wanted } }), "wanted")).toEqual(
      [],
    );
  });

  test("with batch cooking, its dinner repeats the next day, but it never replaces a repeat", () => {
    const batch = { ...req, batchCooking: true };
    expect(usedOn(planWeek({ ...batch, preferred: { [start]: wanted } }), "wanted")).toEqual([
      start,
      "2026-12-29",
    ]);
    expect(usedOn(planWeek({ ...batch, preferred: { "2026-12-29": wanted } }), "wanted")).toEqual(
      [],
    );
  });
});
