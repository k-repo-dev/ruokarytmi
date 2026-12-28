import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { type PlannedMeal, type PlanRequest, planWeek, type WeekPlan } from "./planner";
import type { MealSlot, NutritionLookup, Recipe } from "./recipe";
import type { FixedMeals } from "./rebalance";
import { type ReplanRequest, replanWeek } from "./replan";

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
  recipe("l-milk", "lunch", ["milk"]),
  ...["d1", "d2", "d3", "d4"].map((id) => recipe(id, "dinner")),
];
const base: Omit<PlanRequest, "startDate"> = {
  targets: { kcal: 2000, proteinG: 120, fatG: 60, carbG: 245 },
  slots: ["lunch", "dinner"],
  recipes: library,
  exclusions: { allergens: [], diet: "omnivore" },
  batchCooking: false,
  seed: 1,
  lookup,
};
const request: PlanRequest = { ...base, startDate: "2026-12-28" };
const week = (batchCooking: boolean, seed = 1) => planWeek({ ...request, batchCooking, seed });
const dates = week(false).days.map((d) => d.date);
const replan = (over: Partial<ReplanRequest> & { week: WeekPlan }) =>
  replanWeek({ ...base, seed: 9, fromDate: dates[0] ?? "", fixed: {}, ...over });
const at = (i: number) => dates[i] ?? "";
const dinnerIds = (plan: WeekPlan) =>
  plan.days.map((d) => d.meals.find((m) => m.slot === "dinner")?.recipeId);
const strip = ({ slot, recipeId, pieces, grams }: PlannedMeal) => ({
  slot,
  recipeId,
  pieces,
  grams,
});
const links = (plan: WeekPlan) =>
  plan.days.flatMap((d) => d.meals.flatMap((m) => (m.batchWith ? [[d.date, m.batchWith]] : [])));

describe("replanWeek", () => {
  test("from the first day with nothing kept, it is planWeek with the new seed (differential)", async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.boolean(), (seed, batchCooking) => {
        const { plan, fixed } = replan({ week: week(!batchCooking), seed, batchCooking });
        expect(plan).toEqual(planWeek({ ...request, seed, batchCooking }));
        expect(fixed).toEqual({});
      }),
      { numRuns: 25 },
    );
  });

  test("days before fromDate are kept; the same request gives the same plan", () => {
    const old = week(false);
    const { plan } = replan({ week: old, fromDate: at(3) });
    expect(plan.days.slice(0, 3)).toEqual(old.days.slice(0, 3));
    expect(plan.days.map((d) => d.date)).toEqual(dates);
    expect(replan({ week: old, fromDate: at(3) }).plan).toEqual(plan);
    expect(replan({ week: old, fromDate: at(3), seed: 10 }).plan).not.toEqual(plan);
  });

  test("eaten and locked meals keep recipe, grams and pieces, at the same index", async () => {
    const old = week(false);
    const index = fc.integer({ min: 0, max: 1 });
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 6 }),
        fc.dictionary(
          fc.constantFrom(...dates),
          fc.record({ locked: fc.uniqueArray(index), eaten: fc.uniqueArray(index) }),
        ),
        fc.integer(),
        (from, fixedIn, seed) => {
          const { plan, fixed } = replan({ week: old, fromDate: at(from), fixed: fixedIn, seed });
          for (const [d, day] of plan.days.entries()) {
            const kept: FixedMeals = fixedIn[day.date] ?? { locked: [], eaten: [] };
            for (const i of [...kept.locked, ...kept.eaten]) {
              expect(day.meals[i]).toEqual(old.days[d]?.meals[i]);
            }
          }
          expect(fixed).toEqual(fixedIn);
        },
      ),
      { numRuns: 30 },
    );
  });

  test("the variety cap counts the kept days: no recipe more than twice", () => {
    const { plan } = replan({ week: week(false), fromDate: at(4) });
    const uses = new Map<string, number>();
    for (const d of plan.days)
      for (const m of d.meals) uses.set(m.recipeId, (uses.get(m.recipeId) ?? 0) + 1);
    expect(Math.max(...uses.values())).toBeLessThanOrEqual(2);
  });

  test("batch cooking pairs days by position; a kept first day's dinner repeats on a re-planned second", () => {
    const old = week(false);
    const { plan } = replan({ week: old, fromDate: at(1), batchCooking: true });
    const dinner = (d: number) => plan.days[d]?.meals.find((m) => m.slot === "dinner");
    expect(strip(dinner(1) ?? ({} as PlannedMeal))).toEqual(
      strip(dinner(0) ?? ({} as PlannedMeal)),
    );
    expect(links(plan)).toEqual([
      [at(0), at(1)],
      [at(1), at(0)],
      [at(2), at(3)],
      [at(3), at(2)],
      [at(4), at(5)],
      [at(5), at(4)],
    ]);
  });

  test("an eaten first-day dinner still repeats on its partner day", () => {
    const old = week(false);
    const { plan } = replan({
      week: old,
      fromDate: at(2),
      batchCooking: true,
      fixed: { [at(2)]: { locked: [], eaten: [1] } },
    });
    expect(plan.days[2]?.meals[1]).toEqual({ ...old.days[2]?.meals[1], batchWith: at(3) });
    expect(plan.days[3]?.meals[1]).toEqual({
      ...old.days[2]?.meals[1],
      batchWith: at(2),
    });
  });

  test("a kept second-day dinner is not replaced: no pair", () => {
    const { plan } = replan({
      week: week(false),
      fromDate: at(1),
      batchCooking: true,
      fixed: { [at(1)]: { locked: [1], eaten: [] } },
    });
    expect(links(plan).filter(([d]) => d === at(0) || d === at(1))).toEqual([]);
  });

  test("batch cooking off: links into re-planned days go, links between kept days stay", () => {
    const old = week(true);
    const { plan } = replan({ week: old, fromDate: at(3), batchCooking: false });
    expect(links(plan)).toEqual([
      [at(0), at(1)],
      [at(1), at(0)],
    ]);
    expect(plan.days[2]?.meals).toEqual(old.days[2]?.meals.map(strip));
  });

  test("a day with kept meals keeps its slots; other days take the new ones", () => {
    const { plan } = replan({
      week: week(false),
      slots: ["dinner"],
      fixed: { [at(0)]: { locked: [0], eaten: [] } },
    });
    expect(plan.days[0]?.meals.map((m) => m.slot)).toEqual(["lunch", "dinner"]);
    expect(plan.days[1]?.meals.map((m) => m.slot)).toEqual(["dinner"]);
  });

  test("a slot left with no recipe moves the kept meals' indices", () => {
    const milkLunch = library.filter((r) => r.slots[0] !== "lunch" || r.id === "l-milk");
    const old = planWeek({ ...request, recipes: milkLunch });
    const { plan, fixed } = replan({
      week: old,
      recipes: milkLunch,
      exclusions: { allergens: ["milk"], diet: "omnivore" },
      fixed: { [at(0)]: { locked: [], eaten: [1] } },
    });
    expect(plan.days[0]?.meals).toEqual([old.days[0]?.meals[1]]);
    expect(fixed[at(0)]).toEqual({ locked: [], eaten: [0] });
    expect(plan.emptySlots).toEqual(["lunch"]);
  });

  test("keptRecipes: a kept meal may use one, a new meal never does", () => {
    const saved = recipe("saved", "lunch");
    const old = week(false);
    const first = old.days[0];
    if (!first) throw new Error("no day");
    const meals = first.meals.map((m, i) => (i === 0 ? { ...m, recipeId: "saved" } : m));
    const { plan } = replan({
      week: { ...old, days: [{ ...first, meals }, ...old.days.slice(1)] },
      keptRecipes: [saved],
      fixed: { [at(0)]: { locked: [0], eaten: [] } },
    });
    expect(plan.days[0]?.meals[0]).toEqual(meals[0]);
    expect(plan.days.slice(1).flatMap((d) => d.meals.map((m) => m.recipeId))).not.toContain(
      "saved",
    );
  });

  describe("new exclusions (D8)", () => {
    const milk = [
      ...library.filter((r) => r.slots[0] === "lunch" && r.id !== "l-milk"),
      recipe("d-milk", "dinner", ["milk"]),
    ];
    const recipes = [...library, recipe("d-milk", "dinner", ["milk"])];
    const exclusions = { allergens: ["milk" as const], diet: "omnivore" as const };
    /** Every dinner has milk. */
    const old = (batchCooking: boolean) => planWeek({ ...request, recipes: milk, batchCooking });
    const dinners = (plan: WeekPlan) => plan.days.map((d) => d.meals.at(-1)?.recipeId);

    test("a locked meal that breaks them is replaced and unlocked; other locked meals stay", () => {
      const before = old(false);
      const { plan, fixed } = replan({
        week: before,
        recipes,
        exclusions,
        fixed: { [at(0)]: { locked: [0, 1], eaten: [] }, [at(1)]: { locked: [1], eaten: [] } },
      });
      expect(dinners(plan)).not.toContain("d-milk");
      expect(plan.days[0]?.meals[0]).toEqual(before.days[0]?.meals[0]);
      expect(fixed[at(0)]).toEqual({ locked: [0], eaten: [] });
      expect(fixed[at(1)]).toEqual({ locked: [], eaten: [] });
    });

    test("an eaten meal that breaks them stays, but is not repeated the next day", () => {
      const before = old(true);
      const { plan, fixed } = replan({
        week: before,
        recipes,
        exclusions,
        batchCooking: true,
        fixed: { [at(0)]: { locked: [1], eaten: [1] } },
      });
      expect(plan.days[0]?.meals[1]?.recipeId).toBe("d-milk");
      expect(fixed[at(0)]).toEqual({ locked: [1], eaten: [1] });
      expect(dinners(plan).slice(1)).not.toContain("d-milk");
      expect(links(plan).filter(([d]) => d === at(0) || d === at(1))).toEqual([]);
    });

    test("a dinner before fromDate that breaks them is not repeated either", () => {
      const { plan } = replan({
        week: old(true),
        recipes,
        exclusions,
        batchCooking: true,
        fromDate: at(1),
      });
      expect(dinners(plan).slice(1)).not.toContain("d-milk");
    });
  });

  test("a kept day's dinner whose recipe was removed is not repeated", () => {
    const old = week(true);
    const removed = dinnerIds(old)[0];
    const recipes = library.filter((r) => r.id !== removed);
    const { plan } = replan({ week: old, recipes, batchCooking: true, fromDate: at(1) });
    expect(dinnerIds(plan)[0]).toBe(removed);
    expect(dinnerIds(plan).slice(1)).not.toContain(removed);
    expect(plan.days[1]?.meals.every((m) => m.batchWith === undefined)).toBe(true);
  });

  test("a preferred recipe is used on its day, around the kept meals, and not in place of one", () => {
    const old = week(false);
    const wanted = recipe("wanted", "dinner");
    const preferred = { [at(1)]: wanted, [at(2)]: wanted };
    const fixed = { [at(1)]: { locked: [0], eaten: [] }, [at(2)]: { locked: [1], eaten: [] } };
    const { plan } = replan({ week: old, fixed, preferred });
    expect(plan.days[1]?.meals.map((m) => m.recipeId)).toEqual([
      old.days[1]?.meals[0]?.recipeId,
      "wanted",
    ]);
    expect(plan.days[2]?.meals[1]).toEqual(old.days[2]?.meals[1]);
    expect(dinnerIds(plan).filter((id) => id === "wanted")).toHaveLength(1);
  });

  test("throws on a bad fromDate, a fixed index that is no meal, or a kept meal's unknown recipe", () => {
    const old = week(false);
    expect(() => replan({ week: old, fromDate: "2026-02-30" })).toThrow(/fromDate/);
    expect(() => replan({ week: old, fixed: { [at(0)]: { locked: [2], eaten: [] } } })).toThrow(
      /not a meal index/,
    );
    const missing = library.filter((r) => r.id !== old.days[0]?.meals[0]?.recipeId);
    expect(() =>
      replan({ week: old, recipes: missing, fixed: { [at(0)]: { locked: [0], eaten: [] } } }),
    ).toThrow(/unknown recipe/);
  });
});
