import * as fc from "fast-check";
import { expect, test } from "vitest";
import { DAY_TOLERANCE, type DailyTargets, type DayMeal, solveDay } from "./dayLp";
import type { NutritionLookup, Recipe, RecipeIngredient } from "./recipe";

interface Food {
  proteinPerG: number;
  fatPerG: number;
  carbPerG: number;
}

/** 0 or at least 0.0001 g per gram, as in the catalog (fooddb's lint rule `tiny-macro`). */
const macro = (max: number) =>
  fc.oneof(
    { weight: 1, arbitrary: fc.constant(0) },
    { weight: 9, arbitrary: fc.double({ min: 0.0001, max, noNaN: true }) },
  );
const food = fc.record({
  proteinPerG: macro(0.3),
  fatPerG: macro(0.5),
  carbPerG: macro(0.8),
});
const range = fc
  .tuple(fc.nat(100), fc.nat(300), fc.double({ min: 0, max: 1, noNaN: true }))
  .map(([minG, width, t]) => ({ minG, baseG: minG + Math.round(t * width), maxG: minG + width }));
const ingredient = fc.record({ food, range, at: fc.double({ min: 0, max: 1, noNaN: true }) });

/** 1–4 meals of 1–5 ranged ingredients; meal 0 may hold 1–3 eggs as a piece item. */
const day = fc.record({
  meals: fc.array(fc.array(ingredient, { minLength: 1, maxLength: 5 }), {
    minLength: 1,
    maxLength: 4,
  }),
  eggs: fc.option(fc.integer({ min: 1, max: 3 }), { nil: undefined }),
});

type DayInput = typeof day extends fc.Arbitrary<infer T> ? T : never;

const EGG: Food = { proteinPerG: 0.125, fatPerG: 0.1, carbPerG: 0.004 };

function build({ meals, eggs }: DayInput) {
  const foods = new Map<string, Food>([["egg", EGG]]);
  const lookup: NutritionLookup = (key) => {
    const f = foods.get(key) ?? EGG;
    return {
      ...f,
      kcalPerG: 4 * f.proteinPerG + 9 * f.fatPerG + 4 * f.carbPerG,
      tags: { allergens: [], vegan: true, vegetarian: true },
      ediblePct: 88,
      pieceGrams: 60,
    };
  };
  const point = { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 };
  const addAt = (f: Food, g: number) => {
    point.proteinG += f.proteinPerG * g;
    point.fatG += f.fatPerG * g;
    point.carbG += f.carbPerG * g;
    point.kcal += (4 * f.proteinPerG + 9 * f.fatPerG + 4 * f.carbPerG) * g;
  };
  const dayMeals: DayMeal[] = meals.map((items, m) => {
    const ingredients: RecipeIngredient[] = items.map(({ food: f, range: r, at }, i) => {
      const key = `m${String(m)}i${String(i)}`;
      foods.set(key, f);
      addAt(f, r.minG + at * (r.maxG - r.minG));
      return { key, role: i === 0 ? "carb" : "fixed", ...r };
    });
    const pieces: Record<string, number> = {};
    if (m === 0 && eggs !== undefined) {
      ingredients.push({ key: "egg", role: "fixed", pieces: [eggs] });
      pieces.egg = eggs;
      addAt(EGG, eggs * 60 * 0.88);
    }
    const recipe: Recipe = {
      id: `r${String(m)}`,
      slots: ["lunch"],
      names: { fi: "r", sv: "r", en: "r" },
      steps: { fi: ["s"], sv: ["s"], en: ["s"] },
      reviewed: { fi: true, sv: true, en: true },
      ingredients,
      source: "library",
    };
    return { recipe, pieces };
  });
  return { dayMeals, lookup, point };
}

const EPS = 1e-6;
function expectWithinLimits(
  r: ReturnType<typeof solveDay>,
  targets: DailyTargets,
  meals: DayMeal[],
): void {
  if (r.status !== "ok") return;
  const { kcalShare, proteinG } = DAY_TOLERANCE;
  expect(r.totals.kcal).toBeGreaterThanOrEqual(targets.kcal * (1 - kcalShare) - EPS);
  expect(r.totals.kcal).toBeLessThanOrEqual(targets.kcal * (1 + kcalShare) + EPS);
  expect(Math.abs(r.totals.proteinG - targets.proteinG)).toBeLessThanOrEqual(proteinG + EPS);
  meals.forEach(({ recipe }, m) => {
    for (const ing of recipe.ingredients) {
      if (!("minG" in ing)) continue;
      const g = r.grams[m]?.[ing.key] ?? NaN;
      expect(g).toBeGreaterThanOrEqual(ing.minG);
      expect(g).toBeLessThanOrEqual(ing.maxG);
    }
  });
}

test("targets met by some point inside the ranges always solve ok, within the limits", async () => {
  const offsets = fc.record({
    kcal: fc.double({ min: -0.04, max: 0.04, noNaN: true }),
    protein: fc.double({ min: -9.9, max: 9.9, noNaN: true }),
    fat: fc.double({ min: -30, max: 30, noNaN: true }),
    carb: fc.double({ min: -60, max: 60, noNaN: true }),
  });
  await fc.assert(
    fc.property(day, offsets, (d, o) => {
      const { dayMeals, lookup, point } = build(d);
      fc.pre(point.kcal > 1);
      const targets: DailyTargets = {
        kcal: point.kcal * (1 + o.kcal),
        proteinG: point.proteinG + o.protein,
        fatG: Math.max(0, point.fatG + o.fat),
        carbG: Math.max(0, point.carbG + o.carb),
      };
      const r = solveDay(targets, dayMeals, lookup);
      expect(r.status).toBe("ok");
      expectWithinLimits(r, targets, dayMeals);
    }),
    { numRuns: 300 },
  );
});

test("every ok solution meets the limits and keeps amounts in range, for near-miss targets", async () => {
  // Scattered around a reachable point, so some days are ok and some infeasible.
  const scatter = fc.record({
    kcal: fc.double({ min: 0.8, max: 1.2, noNaN: true }),
    protein: fc.double({ min: -30, max: 30, noNaN: true }),
    fat: fc.double({ min: 0, max: 2, noNaN: true }),
    carb: fc.double({ min: 0, max: 2, noNaN: true }),
  });
  await fc.assert(
    fc.property(day, scatter, (d, s) => {
      const { dayMeals, lookup, point } = build(d);
      const targets: DailyTargets = {
        kcal: point.kcal * s.kcal,
        proteinG: Math.max(0, point.proteinG + s.protein),
        fatG: point.fatG * s.fat,
        carbG: point.carbG * s.carb,
      };
      expectWithinLimits(solveDay(targets, dayMeals, lookup), targets, dayMeals);
    }),
    { numRuns: 300 },
  );
});
