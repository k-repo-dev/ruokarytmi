import * as fc from "fast-check";
import { expect, test } from "vitest";
import { DAY_TOLERANCE, type DailyTargets } from "./dayLp";
import type { NutritionLookup, Recipe, RecipeIngredient } from "./recipe";
import { roundDay, solveDayWithPieces } from "./rounding";

interface Food {
  proteinPerG: number;
  fatPerG: number;
  carbPerG: number;
}
const kcalOf = (f: Food) => 4 * f.proteinPerG + 9 * f.fatPerG + 4 * f.carbPerG;

const food = fc.record({
  proteinPerG: fc.double({ min: 0, max: 0.3, noNaN: true }),
  fatPerG: fc.double({ min: 0, max: 0.5, noNaN: true }),
  carbPerG: fc.double({ min: 0, max: 0.8, noNaN: true }),
});
/** Mostly wide ranges, sometimes narrow ones with no multiple of 5 (e.g. 12–12, 21–24). */
const range = fc.oneof(
  fc.tuple(fc.nat(100), fc.integer({ min: 5, max: 300 })),
  fc.tuple(fc.nat(100), fc.integer({ min: 0, max: 3 })),
);
const ingredient = fc.record({
  food,
  range: range.map(([minG, width]) => ({ minG, maxG: minG + width })),
  base: fc.double({ min: 0, max: 1, noNaN: true }),
  at: fc.double({ min: 0, max: 1, noNaN: true }),
});
const day = fc.record({
  meals: fc.array(fc.array(ingredient, { minLength: 1, maxLength: 4 }), {
    minLength: 1,
    maxLength: 4,
  }),
  eggMeals: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
  offsets: fc.record({
    kcal: fc.double({ min: -0.04, max: 0.04, noNaN: true }),
    protein: fc.double({ min: -9, max: 9, noNaN: true }),
  }),
});

const EGG: Food = { proteinPerG: 0.125, fatPerG: 0.1, carbPerG: 0.004 };

/** A random day whose targets some point inside the ranges meets, with 2 eggs where used. */
function build(d: typeof day extends fc.Arbitrary<infer T> ? T : never) {
  const foods = new Map<string, Food>([["egg", EGG]]);
  const lookup: NutritionLookup = (key) => {
    const f = foods.get(key) ?? EGG;
    return {
      ...f,
      kcalPerG: kcalOf(f),
      tags: { allergens: [], vegan: true, vegetarian: true },
      ediblePct: 88,
      pieceGrams: 60,
    };
  };
  const point = { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 };
  const addAt = (f: Food, g: number) => {
    point.kcal += kcalOf(f) * g;
    point.proteinG += f.proteinPerG * g;
    point.fatG += f.fatPerG * g;
    point.carbG += f.carbPerG * g;
  };
  const recipes: Recipe[] = d.meals.map((items, m) => {
    const ingredients: RecipeIngredient[] = items.map(({ food: f, range: r, base, at }, i) => {
      const key = `m${String(m)}i${String(i)}`;
      foods.set(key, f);
      addAt(f, r.minG + at * (r.maxG - r.minG));
      const baseG = r.minG + base * (r.maxG - r.minG);
      return { key, role: i === 0 ? "carb" : "fixed", minG: r.minG, baseG, maxG: r.maxG };
    });
    if (d.eggMeals[m]) {
      ingredients.push({ key: "egg", role: "fixed", pieces: [2, 3] });
      addAt(EGG, 2 * 60 * 0.88);
    }
    return {
      id: `r${String(m)}`,
      slots: ["lunch"],
      names: { fi: "r", sv: "r", en: "r" },
      steps: { fi: ["s"], sv: ["s"], en: ["s"] },
      reviewed: { fi: true, sv: true, en: true },
      ingredients,
      source: "library",
    };
  });
  const targets: DailyTargets = {
    kcal: point.kcal * (1 + d.offsets.kcal),
    proteinG: point.proteinG + d.offsets.protein,
    fatG: point.fatG,
    carbG: point.carbG,
  };
  return { recipes, lookup, foods, targets };
}

test("rounded amounts are multiples of 5 (or exact where the range has none), in range; the check agrees with recomputed totals", async () => {
  await fc.assert(
    fc.property(day, (d) => {
      const { recipes, lookup, foods, targets } = build(d);
      fc.pre(targets.kcal > 1);
      const { solution, pieces } = solveDayWithPieces(
        targets,
        recipes.map((recipe) => ({ recipe })),
        lookup,
      );
      expect(solution.status).toBe("ok");
      if (solution.status !== "ok") return;
      const meals = recipes.map((recipe, m) => ({ recipe, pieces: pieces[m] ?? {} }));
      const r = roundDay(solution, meals, lookup, targets);

      let kcal = 0;
      let protein = 0;
      meals.forEach(({ recipe, pieces: p }, m) => {
        for (const ing of recipe.ingredients) {
          if ("minG" in ing) {
            const g = r.grams[m]?.[ing.key] ?? NaN;
            expect(g).toBeGreaterThanOrEqual(ing.minG);
            expect(g).toBeLessThanOrEqual(ing.maxG);
            const hasStep = Math.ceil(ing.minG / 5) <= Math.floor(ing.maxG / 5);
            if (hasStep) expect(g % 5).toBe(0);
            else expect(g).toBe(solution.grams[m]?.[ing.key]);
            const f = foods.get(ing.key) ?? EGG;
            kcal += kcalOf(f) * g;
            protein += f.proteinPerG * g;
          } else if ("pieces" in ing) {
            const edible = (p[ing.key] ?? 0) * 60 * 0.88;
            kcal += kcalOf(EGG) * edible;
            protein += EGG.proteinPerG * edible;
          }
        }
      });
      expect(r.totals.kcal).toBeCloseTo(kcal, 6);
      expect(r.totals.proteinG).toBeCloseTo(protein, 6);
      const kcalOk = Math.abs(kcal - targets.kcal) <= targets.kcal * DAY_TOLERANCE.kcalShare;
      const proteinOk = Math.abs(protein - targets.proteinG) <= DAY_TOLERANCE.proteinG;
      // A flag decided within 1e-9 of its limit may differ by floating-point rounding.
      const near = (d: number, tol: number) => Math.abs(Math.abs(d) - tol) < 1e-9;
      if (!near(kcal - targets.kcal, targets.kcal * DAY_TOLERANCE.kcalShare)) {
        expect(r.check.kcalOk).toBe(kcalOk);
      }
      if (!near(protein - targets.proteinG, DAY_TOLERANCE.proteinG)) {
        expect(r.check.proteinOk).toBe(proteinOk);
      }
      expect(r.check.kcalDiffPct).toBeCloseTo(((kcal - targets.kcal) / targets.kcal) * 100, 6);
      expect(r.check.proteinDiffG).toBeCloseTo(protein - targets.proteinG, 6);
    }),
    { numRuns: 300 },
  );
});
