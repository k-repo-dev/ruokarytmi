import * as fc from "fast-check";
import { expect, test } from "vitest";
import {
  DAY_TOLERANCE,
  type DailyTargets,
  type DayMeal,
  type DaySolution,
  LIMIT_SLACK,
  solveDay,
} from "./dayLp";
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
const realisticFood: fc.Arbitrary<Food> = fc.record({
  proteinPerG: macro(0.3),
  fatPerG: macro(0.5),
  carbPerG: macro(0.8),
});
/** Also foods with almost no nutrients, such as 1e-170 g per gram; only for the replays. */
const anyFood: fc.Arbitrary<Food> = fc.record({
  proteinPerG: fc.double({ min: 0, max: 0.3, noNaN: true }),
  fatPerG: fc.double({ min: 0, max: 0.5, noNaN: true }),
  carbPerG: fc.double({ min: 0, max: 0.8, noNaN: true }),
});
const range = fc
  .tuple(fc.nat(100), fc.nat(300), fc.double({ min: 0, max: 1, noNaN: true }))
  .map(([minG, width, t]) => ({ minG, baseG: minG + Math.round(t * width), maxG: minG + width }));

/** 1–4 meals of 1–5 ranged ingredients; meal 0 may hold 1–3 eggs as a piece item. */
const dayOf = (food: fc.Arbitrary<Food>) => {
  const ingredient = fc.record({ food, range, at: fc.double({ min: 0, max: 1, noNaN: true }) });
  return fc.record({
    meals: fc.array(fc.array(ingredient, { minLength: 1, maxLength: 5 }), {
      minLength: 1,
      maxLength: 4,
    }),
    eggs: fc.option(fc.integer({ min: 1, max: 3 }), { nil: undefined }),
  });
};

type DayInput = ReturnType<typeof dayOf> extends fc.Arbitrary<infer T> ? T : never;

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

const EPS = LIMIT_SLACK;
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

/** Targets that some point inside the ranges meets. */
const reachable = (food: fc.Arbitrary<Food>, onStatus: (status: DaySolution["status"]) => void) =>
  fc.property(
    dayOf(food),
    fc.record({
      kcal: fc.double({ min: -0.04, max: 0.04, noNaN: true }),
      protein: fc.double({ min: -9.9, max: 9.9, noNaN: true }),
      fat: fc.double({ min: -30, max: 30, noNaN: true }),
      carb: fc.double({ min: -60, max: 60, noNaN: true }),
    }),
    (d, o) => {
      const { dayMeals, lookup, point } = build(d);
      fc.pre(point.kcal > 1);
      const targets: DailyTargets = {
        kcal: point.kcal * (1 + o.kcal),
        proteinG: point.proteinG + o.protein,
        fatG: Math.max(0, point.fatG + o.fat),
        carbG: Math.max(0, point.carbG + o.carb),
      };
      const r = solveDay(targets, dayMeals, lookup);
      onStatus(r.status);
      expectWithinLimits(r, targets, dayMeals);
    },
  );

/** Targets scattered around a reachable point, so some days are ok and some infeasible. */
const nearMiss = (food: fc.Arbitrary<Food>) =>
  fc.property(
    dayOf(food),
    fc.record({
      kcal: fc.double({ min: 0.8, max: 1.2, noNaN: true }),
      protein: fc.double({ min: -30, max: 30, noNaN: true }),
      fat: fc.double({ min: 0, max: 2, noNaN: true }),
      carb: fc.double({ min: 0, max: 2, noNaN: true }),
    }),
    (d, s) => {
      const { dayMeals, lookup, point } = build(d);
      const targets: DailyTargets = {
        kcal: point.kcal * s.kcal,
        proteinG: Math.max(0, point.proteinG + s.protein),
        fatG: point.fatG * s.fat,
        carbG: point.carbG * s.carb,
      };
      expectWithinLimits(solveDay(targets, dayMeals, lookup), targets, dayMeals);
    },
  );

const mustSolve = (status: DaySolution["status"]) => {
  expect(status).toBe("ok");
};

test("targets met by some point inside the ranges solve within the limits, at most 1% wrongly infeasible", async () => {
  const numRuns = 300;
  let infeasible = 0;
  const count = (status: DaySolution["status"]) => {
    if (status === "infeasible") infeasible++;
  };
  await fc.assert(reachable(realisticFood, count), { numRuns });
  expect(infeasible).toBeLessThanOrEqual(numRuns / 100);
});

test("every ok solution meets the limits and keeps amounts in range, for near-miss targets", async () => {
  await fc.assert(nearMiss(realisticFood), { numRuns: 300 });
});

interface Replay {
  seed: number;
  path: string;
  numRuns: number;
}
test.each([
  {
    name: "reachable targets",
    run: (at: Replay) => fc.assert(reachable(realisticFood, mustSolve), at),
    seed: 101,
    path: "9628",
  },
  {
    name: "reachable targets",
    run: (at: Replay) => fc.assert(reachable(realisticFood, mustSolve), at),
    seed: 103,
    path: "6432",
  },
  {
    name: "reachable targets, tiny macros",
    run: (at: Replay) => fc.assert(reachable(anyFood, mustSolve), at),
    seed: 100,
    path: "3020",
  },
  {
    name: "near-miss targets, tiny macros (CI, PR #64)",
    run: (at: Replay) => fc.assert(nearMiss(anyFood), at),
    seed: -1036902283,
    path: "5",
  },
])("replay of a wrong answer (#65): $name, seed $seed", async ({ run, seed, path }) => {
  await run({ seed, path, numRuns: 1 });
});
