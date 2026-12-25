import { describe, expect, test } from "vitest";
import { type DailyTargets, DEFAULT_WEIGHTS, solveDay } from "./dayLp";
import type { NutritionLookup, Recipe } from "./recipe";

const tags = { allergens: [], vegan: true, vegetarian: true };
/** Simple foods, per gram: "p" pure protein, "c" pure carb, "f" pure fat, "e" an egg. */
const table: Record<string, [number, number, number]> = {
  p: [1, 0, 0],
  c: [0, 0, 1],
  f: [0, 1, 0],
  e: [0.12, 0.1, 0.01],
};
const lookup: NutritionLookup = (key) => {
  const [proteinPerG = 0, fatPerG = 0, carbPerG = 0] = table[key] ?? [];
  const kcalPerG = 4 * proteinPerG + 9 * fatPerG + 4 * carbPerG;
  return { kcalPerG, proteinPerG, fatPerG, carbPerG, tags, ediblePct: 88, pieceGrams: 60 };
};

const recipe = (ingredients: Recipe["ingredients"]): Recipe => ({
  id: "r",
  slots: ["lunch"],
  names: { fi: "r", sv: "r", en: "r" },
  steps: { fi: ["s"], sv: ["s"], en: ["s"] },
  reviewed: { fi: true, sv: true, en: true },
  ingredients,
  source: "library",
});
const ranged = (key: string, minG: number, baseG: number, maxG: number) =>
  ({ key, role: "fixed", minG, baseG, maxG }) as const;

// 100 g protein, 50 g fat, 200 g carbs = 1650 kcal
const targets: DailyTargets = { kcal: 1650, proteinG: 100, fatG: 50, carbG: 200 };

describe("solveDay", () => {
  test("hits every macro exactly when the ranges allow it", () => {
    const meal = recipe([
      ranged("p", 0, 80, 200),
      ranged("f", 0, 40, 100),
      ranged("c", 0, 150, 300),
    ]);
    const r = solveDay(targets, [{ recipe: meal, pieces: {} }], lookup);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.grams[0]?.p).toBeCloseTo(100, 6);
    expect(r.grams[0]?.f).toBeCloseTo(50, 6);
    expect(r.grams[0]?.c).toBeCloseTo(200, 6);
    expect(r.totals.kcal).toBeCloseTo(1650, 6);
  });

  test("with protein and kcal weights 0, protein drifts to the ±10 g limit, nearer base", () => {
    const meal = recipe([
      ranged("p", 0, 80, 200),
      ranged("f", 0, 40, 100),
      ranged("c", 0, 150, 300),
    ]);
    const weights = { ...DEFAULT_WEIGHTS, proteinPerG: 0, kcalPerKcal: 0 };
    const r = solveDay(targets, [{ recipe: meal, pieces: {} }], lookup, weights);
    expect(r.status === "ok" && r.grams[0]?.p).toBeCloseTo(90, 6);
  });

  test("stays at the base amounts when they already hit the targets", () => {
    const meal = recipe([
      ranged("p", 0, 100, 200),
      ranged("f", 0, 50, 100),
      ranged("c", 0, 200, 300),
    ]);
    const r = solveDay(targets, [{ recipe: meal, pieces: {} }], lookup);
    expect(r).toMatchObject({ status: "ok", grams: [{ p: 100, f: 50, c: 200 }] });
  });

  test("ranges cap amounts: fat short of target, carbs make up the kcal", () => {
    const meal = recipe([
      ranged("p", 0, 100, 200),
      ranged("f", 0, 20, 30),
      ranged("c", 0, 200, 400),
    ]);
    const r = solveDay(targets, [{ recipe: meal, pieces: {} }], lookup);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.grams[0]?.f).toBeCloseTo(30, 6);
    expect(r.totals.kcal).toBeGreaterThanOrEqual(1650 * 0.95 - 1e-6);
  });

  test("piece items are constants: count × piece grams × edible share", () => {
    // 2 eggs × 60 g × 88% = 105.6 g → 12.672 g protein
    const meal = recipe([
      { key: "e", role: "fixed", pieces: [2, 3] },
      ranged("c", 0, 200, 400),
      ranged("p", 0, 80, 200),
      ranged("f", 0, 40, 100),
    ]);
    const r = solveDay(targets, [{ recipe: meal, pieces: { e: 2 } }], lookup);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.grams[0]).not.toHaveProperty("e");
    const eggProtein = 105.6 * 0.12;
    expect((r.grams[0]?.p ?? 0) + eggProtein).toBeCloseTo(r.totals.proteinG, 6);
  });

  test("to-taste items count as 0", () => {
    const meal = recipe([
      ranged("p", 0, 100, 200),
      ranged("f", 0, 50, 100),
      ranged("c", 0, 200, 300),
      { key: "salt", role: "toTaste" },
    ]);
    const r = solveDay(targets, [{ recipe: meal, pieces: {} }], lookup);
    expect(r).toMatchObject({ status: "ok", totals: { kcal: 1650 } });
  });

  test("infeasible when the ranges can't reach the protein target", () => {
    const meal = recipe([ranged("p", 0, 50, 60), ranged("c", 0, 200, 400)]);
    expect(solveDay(targets, [{ recipe: meal, pieces: {} }], lookup)).toEqual({
      status: "infeasible",
    });
  });

  test("grams are per meal, keyed by ingredient", () => {
    const a = recipe([ranged("p", 0, 50, 100), ranged("f", 25, 25, 25)]);
    const b = recipe([ranged("c", 0, 100, 300), ranged("f", 25, 25, 25)]);
    const r = solveDay(
      targets,
      [
        { recipe: a, pieces: {} },
        { recipe: b, pieces: {} },
      ],
      lookup,
    );
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(Object.keys(r.grams[0] ?? {})).toEqual(["p", "f"]);
    expect(Object.keys(r.grams[1] ?? {})).toEqual(["c", "f"]);
  });

  test.each([
    ["missing", {}],
    ["not an option", { e: 4 }],
  ])("throws when a piece count is %s", (_, pieces) => {
    const meal = recipe([{ key: "e", role: "fixed", pieces: [2, 3] }, ranged("c", 0, 200, 400)]);
    expect(() => solveDay(targets, [{ recipe: meal, pieces }], lookup)).toThrow(
      /piece count for e/,
    );
  });
});
