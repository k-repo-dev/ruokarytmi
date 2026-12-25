import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { DAY_TOLERANCE } from "./dayLp";
import { FOODS, LIBRARY, lookup, recipe } from "./planner.fixtures";
import { type Diet, type PlanRequest, planWeek } from "./planner";
import { type Allergen, MEAL_SLOTS, type MealSlot, recipeTags } from "./recipe";
import { dayTotals } from "./rounding";

const keys = Object.keys(FOODS);
const SLOTS: MealSlot[] = [...MEAL_SLOTS];

/** A random recipe from catalog foods: 2–4 ranged ingredients, maybe eggs as pieces. */
const randomRecipe = (id: string) =>
  fc
    .record({
      slots: fc.subarray(SLOTS, { minLength: 1, maxLength: 2 }),
      foods: fc.uniqueArray(fc.constantFrom(...keys.filter((k) => k !== "eggs")), {
        minLength: 2,
        maxLength: 4,
      }),
      ranges: fc.array(
        fc.tuple(
          fc.integer({ min: 0, max: 100 }),
          fc.integer({ min: 0, max: 200 }),
          fc.double({ min: 0, max: 1, noNaN: true }),
        ),
        { minLength: 4, maxLength: 4 },
      ),
      eggs: fc.boolean(),
    })
    .map(({ slots, foods, ranges, eggs }) =>
      recipe(
        id,
        slots,
        foods.map((key, i) => {
          const [minG, width, at] = ranges[i] ?? [0, 100, 0.5];
          const baseG = minG + Math.round(at * width);
          return [key, i === 0 ? "carb" : "fixed", minG, baseG, minG + width] as const;
        }),
        eggs ? [2, 3] : undefined,
      ),
    );

const request = fc
  .record({
    // Part of the realistic library plus 0–4 random recipes, so many days can hit the targets.
    library: fc
      .tuple(
        fc.subarray(LIBRARY, { minLength: 6 }),
        fc
          .integer({ min: 0, max: 4 })
          .chain((n) =>
            fc.tuple(...Array.from({ length: n }, (_, i) => randomRecipe(`random-${String(i)}`))),
          ),
      )
      .map(([real, random]) => [...real, ...random]),
    // P2: 3–5 slots a day; sometimes a second snack.
    slots: fc
      .tuple(fc.subarray(SLOTS, { minLength: 3 }), fc.boolean())
      .map(([slots, twoSnacks]): MealSlot[] => (twoSnacks ? [...slots, "snack"] : slots)),
    allergens: fc.subarray<Allergen>(["gluten", "milk", "eggs", "fish", "soy"]),
    diet: fc.constantFrom<Diet>("omnivore", "vegetarian", "vegan"),
    batchCooking: fc.boolean(),
    seed: fc.integer(),
    kcal: fc.integer({ min: 1800, max: 3000 }),
    proteinPerKcal: fc.double({ min: 0.055, max: 0.075, noNaN: true }),
  })
  .map((r): PlanRequest => ({
    targets: {
      kcal: r.kcal,
      proteinG: Math.round(r.kcal * r.proteinPerKcal),
      fatG: Math.round((r.kcal * 0.25) / 9),
      carbG: Math.round((r.kcal * 0.75 - 4 * r.kcal * r.proteinPerKcal) / 4),
    },
    slots: r.slots,
    recipes: r.library,
    exclusions: { allergens: r.allergens, diet: r.diet },
    batchCooking: r.batchCooking,
    seed: r.seed,
    startDate: "2027-01-04",
    lookup,
  }));

const byId = (req: PlanRequest) => new Map(req.recipes.map((r) => [r.id, r]));

describe("planWeek properties", () => {
  test("no excluded allergen, the diet fits, on-target days meet the tolerances, emptySlots matches the days, and the same seed gives the same plan", async () => {
    await fc.assert(
      fc.property(request, (req) => {
        const plan = planWeek(req);
        expect(plan.days).toHaveLength(7);
        const recipes = byId(req);
        for (const day of plan.days) {
          for (const meal of day.meals) {
            const r = recipes.get(meal.recipeId);
            if (!r) throw new Error(`unknown recipe ${meal.recipeId}`);
            const tags = recipeTags(r, lookup);
            for (const a of tags.allergens) expect(req.exclusions.allergens).not.toContain(a);
            if (req.exclusions.diet === "vegan") expect(tags.vegan).toBe(true);
            if (req.exclusions.diet === "vegetarian") expect(tags.vegetarian).toBe(true);
          }
          const meals = day.meals.map((m) => {
            const r = recipes.get(m.recipeId);
            if (!r) throw new Error(`unknown recipe ${m.recipeId}`);
            return { recipe: r, pieces: m.pieces };
          });
          const totals = dayTotals(
            meals,
            day.meals.map((m) => m.grams),
            lookup,
          );
          expect(totals.kcal).toBeCloseTo(day.totals.kcal, 6);
          if (day.status.kind === "onTarget") {
            expect(Math.abs(totals.kcal - req.targets.kcal)).toBeLessThanOrEqual(
              req.targets.kcal * DAY_TOLERANCE.kcalShare + 1e-6,
            );
            expect(Math.abs(totals.proteinG - req.targets.proteinG)).toBeLessThanOrEqual(
              DAY_TOLERANCE.proteinG + 1e-6,
            );
          }
        }
        // A slot is listed in emptySlots exactly when no day has a meal in it (listed once).
        for (const slot of new Set(req.slots)) {
          const used = plan.days.some((d) => d.meals.some((m) => m.slot === slot));
          expect(plan.emptySlots.includes(slot)).toBe(!used);
        }
        expect(new Set(plan.emptySlots).size).toBe(plan.emptySlots.length);
        expect(planWeek(req)).toEqual(plan);
      }),
      { numRuns: 40 },
    );
  }, 120_000);

  test("batch cooking on: the dinners of days 1, 3, 5 repeat on days 2, 4, 6 with identical amounts", async () => {
    await fc.assert(
      fc.property(request, (r) => {
        const req = {
          ...r,
          batchCooking: true,
          slots: [...new Set<MealSlot>([...r.slots, "dinner"])],
        };
        const { days } = planWeek(req);
        const dinner = (d: number) => days[d]?.meals.find((m) => m.slot === "dinner");
        for (const d of [0, 2, 4]) {
          const first = dinner(d);
          if (!first) continue;
          const second = dinner(d + 1);
          expect({ ...second, batchWith: undefined }).toEqual({ ...first, batchWith: undefined });
          expect(first.batchWith).toBe(days[d + 1]?.date);
          expect(second?.batchWith).toBe(days[d]?.date);
        }
      }),
      { numRuns: 40 },
    );
  }, 120_000);

  test("batch cooking off: no recipe more than twice when each slot has 4+ recipes of its own", async () => {
    const perSlot = fc.tuple(
      ...SLOTS.map((slot) => fc.array(randomRecipe(slot), { minLength: 4, maxLength: 6 })),
    );
    await fc.assert(
      fc.property(request, perSlot, (r, lists) => {
        const recipes = lists.flatMap((list, s) =>
          list.map((rec, i) => ({
            ...rec,
            id: `${String(s)}-${String(i)}`,
            slots: [SLOTS[s] ?? "lunch"],
          })),
        );
        // Each slot once: two snacks need 14 snack meals, more than 4–6 recipes × 2.
        const req: PlanRequest = {
          ...r,
          slots: [...new Set(r.slots)],
          recipes,
          batchCooking: false,
          exclusions: { allergens: [], diet: "omnivore" },
        };
        const counts = new Map<string, number>();
        for (const day of planWeek(req).days) {
          for (const m of day.meals) counts.set(m.recipeId, (counts.get(m.recipeId) ?? 0) + 1);
        }
        for (const n of counts.values()) expect(n).toBeLessThanOrEqual(2);
      }),
      { numRuns: 30 },
    );
  }, 120_000);
});

const caseA = { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 };
const base: PlanRequest = {
  targets: caseA,
  slots: ["breakfast", "lunch", "snack", "dinner"],
  recipes: LIBRARY,
  exclusions: { allergens: [], diet: "omnivore" },
  batchCooking: false,
  seed: 2026,
  startDate: "2027-01-04",
  lookup,
};

test("an impossible request (vegan, 1,600 kcal, 2.2 g/kg protein, small library) gives gap days with numbers", () => {
  const small = LIBRARY.filter((r) =>
    ["oats-berries", "lentil-stew", "lentil-rice"].includes(r.id),
  );
  // 80 kg × 2.2 g/kg = 176 g protein in 1,600 kcal: lentils and oats can't get there.
  const plan = planWeek({
    ...base,
    recipes: small,
    exclusions: { allergens: [], diet: "vegan" },
    targets: { kcal: 1600, proteinG: 176, fatG: 44, carbG: 125 },
  });
  expect(plan.days).toHaveLength(7);
  for (const day of plan.days) {
    expect(day.status.kind).toBe("gap");
    if (day.status.kind !== "gap") continue;
    expect(Number.isFinite(day.status.kcalDiffPct)).toBe(true);
    expect(day.status.proteinDiffG).toBeLessThan(-10);
    expect(day.meals.length).toBeGreaterThan(0);
  }
});

test("speed: a full week in under 400 ms (median of 5 runs)", () => {
  const times = [1, 2, 3, 4, 5].map((seed) => {
    const start = Date.now();
    planWeek({ ...base, seed });
    return Date.now() - start;
  });
  times.sort((a, b) => a - b);
  const median = times[2] ?? Infinity;
  expect(median).toBeLessThan(400);
});
