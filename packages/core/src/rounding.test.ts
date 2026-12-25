import { describe, expect, test } from "vitest";
import type { DailyTargets, DaySolution } from "./dayLp";
import type { NutritionLookup, Recipe, RecipeIngredient } from "./recipe";
import { pieceCombinations, roundDay, roundToStep, solveDayWithPieces } from "./rounding";

const tags = { allergens: [], vegan: true, vegetarian: true };
/** Per gram: [protein, fat, carbs]; "e" is an egg (60 g piece, 88% edible). */
const table: Record<string, [number, number, number]> = {
  p: [1, 0, 0],
  c: [0, 0, 1],
  f: [0, 1, 0],
  e: [0.125, 0.1, 0],
};
const lookup: NutritionLookup = (key) => {
  const [proteinPerG = 0, fatPerG = 0, carbPerG = 0] = table[key] ?? [];
  const kcalPerG = 4 * proteinPerG + 9 * fatPerG + 4 * carbPerG;
  return { kcalPerG, proteinPerG, fatPerG, carbPerG, tags, ediblePct: 88, pieceGrams: 60 };
};
const recipe = (ingredients: RecipeIngredient[], id = "r"): Recipe => ({
  id,
  slots: ["lunch"],
  names: { fi: id, sv: id, en: id },
  steps: { fi: ["s"], sv: ["s"], en: ["s"] },
  reviewed: { fi: true, sv: true, en: true },
  ingredients,
  source: "library",
});
const eggs = (pieces: number[], key = "e"): RecipeIngredient => ({ key, role: "fixed", pieces });
const carbs: RecipeIngredient = { key: "c", role: "carb", minG: 0, baseG: 100, maxG: 300 };

describe("pieceCombinations", () => {
  test("no piece items: one combination of empty records, one per meal", () => {
    expect(pieceCombinations([{ recipe: recipe([carbs]) }, { recipe: recipe([carbs]) }])).toEqual([
      [{}, {}],
    ]);
  });

  test("every combination, per meal: eggs in two meals vary independently", () => {
    const meals = [
      { recipe: recipe([eggs([2, 3]), carbs]) },
      { recipe: recipe([eggs([1, 2]), carbs]) },
    ];
    expect(pieceCombinations(meals)).toEqual([
      [{ e: 2 }, { e: 1 }],
      [{ e: 2 }, { e: 2 }],
      [{ e: 3 }, { e: 1 }],
      [{ e: 3 }, { e: 2 }],
    ]);
  });

  test("exactly 16 combinations are all tried", () => {
    const meals = [0, 1, 2, 3].map(() => ({ recipe: recipe([eggs([2, 3]), carbs]) }));
    expect(pieceCombinations(meals)).toHaveLength(16);
  });

  test("more than 16: each piece item takes its lower-middle option", () => {
    const meals = [
      { recipe: recipe([eggs([2, 3]), eggs([1, 2, 3, 4], "x"), carbs]) },
      { recipe: recipe([eggs([2, 3, 4]), carbs]) },
    ];
    expect(pieceCombinations(meals)).toEqual([[{ e: 2, x: 2 }, { e: 3 }]]);
  });

  test("the cap can be lowered", () => {
    expect(pieceCombinations([{ recipe: recipe([eggs([2, 3]), carbs]) }], 1)).toEqual([[{ e: 2 }]]);
  });
});

describe("solveDayWithPieces", () => {
  // 2 eggs = 105.6 g → 13.2 g protein, 10.56 g fat; 3 eggs = 19.8 g protein, 15.84 g fat.
  const meal = (fat: RecipeIngredient) =>
    recipe([
      eggs([2, 3]),
      { key: "p", role: "protein", minG: 0, baseG: 30, maxG: 200 },
      fat,
      carbs,
    ]);
  const targets = (fatG: number): DailyTargets => ({
    kcal: 4 * 100 + 9 * fatG + 4 * 100,
    proteinG: 100,
    fatG,
    carbG: 100,
  });
  const fixedFat: RecipeIngredient = { key: "f", role: "fat", minG: 0, baseG: 0, maxG: 0 };

  test("eggs [2, 3]: 3 when only 3 eggs reach the fat target", () => {
    const r = solveDayWithPieces(targets(15.84), [{ recipe: meal(fixedFat) }], lookup);
    expect(r.pieces).toEqual([{ e: 3 }]);
    expect(r.solution.status).toBe("ok");
  });

  test("eggs [2, 3]: 2 when 2 eggs hit the fat target", () => {
    const r = solveDayWithPieces(targets(10.56), [{ recipe: meal(fixedFat) }], lookup);
    expect(r.pieces).toEqual([{ e: 2 }]);
  });

  test("every combination infeasible: infeasible, with the first combination", () => {
    const tiny = recipe([eggs([2, 3]), { key: "c", role: "carb", minG: 0, baseG: 1, maxG: 1 }]);
    expect(solveDayWithPieces(targets(10), [{ recipe: tiny }], lookup)).toEqual({
      solution: { status: "infeasible" },
      pieces: [{ e: 2 }],
    });
  });
});

describe("roundToStep", () => {
  test.each([
    [2.5, 0, 100, 5],
    [7.4, 0, 100, 5],
    [7.5, 0, 100, 10],
    [0, 0, 100, 0],
    [12, 12, 12, 12],
    [22.7, 21, 24, 22.7],
    [24, 18, 24, 20],
    [16, 16, 40, 20],
    [133.33, 50, 300, 135],
  ])("%d in [%d, %d] → %d", (g, min, max, expected) => {
    expect(roundToStep(g, min, max)).toBe(expected);
  });
});

describe("roundDay", () => {
  const meal = recipe([
    eggs([2, 3]),
    { key: "p", role: "protein", minG: 0, baseG: 50, maxG: 200 },
    { key: "f", role: "fat", minG: 12, baseG: 12, maxG: 12 },
    { key: "salt", role: "toTaste" },
  ]);
  const meals = [{ recipe: meal, pieces: { e: 2 } }];

  test("rounds ranged amounts, keeps pieces, recomputes totals", () => {
    const solution: DaySolution = {
      status: "ok",
      grams: [{ p: 87.3, f: 12 }],
      totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 },
      objective: 0,
    };
    const r = roundDay(solution, meals, lookup);
    expect(r.grams).toEqual([{ p: 85, f: 12 }]);
    expect(r.pieces).toEqual([{ e: 2 }]);
    // 85 g protein + 2 eggs (105.6 g × 0.125) = 98.2 g
    expect(r.totals.proteinG).toBeCloseTo(98.2, 9);
  });

  test("throws on an infeasible solution", () => {
    expect(() => roundDay({ status: "infeasible" }, meals, lookup)).toThrow(/ok day/);
  });
});
