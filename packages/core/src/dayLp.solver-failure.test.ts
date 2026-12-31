import { describe, expect, test, vi } from "vitest";
import { solveDay } from "./dayLp";
import { type LpResult, solveLp } from "./lp/simplex";
import { solveMeals } from "./planner";
import type { NutritionLookup, Recipe } from "./recipe";

vi.mock("./lp/simplex", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./lp/simplex")>()),
  solveLp: vi.fn(),
}));

const lookup: NutritionLookup = () => ({
  kcalPerG: 4,
  proteinPerG: 1,
  fatPerG: 0,
  carbPerG: 0,
  tags: { allergens: [], vegan: true, vegetarian: true },
  ediblePct: 100,
});
const recipe: Recipe = {
  id: "r",
  slots: ["lunch"],
  names: { fi: "r", sv: "r", en: "r" },
  steps: { fi: ["s"], sv: ["s"], en: ["s"] },
  reviewed: { fi: true, sv: true, en: true },
  ingredients: [{ key: "p", role: "protein", minG: 0, baseG: 100, maxG: 200 }],
  source: "library",
};
const targets = { kcal: 400, proteinG: 100, fatG: 0, carbG: 0 };
const solve = (result: LpResult) => {
  vi.mocked(solveLp).mockReturnValueOnce(result);
  return () => solveDay(targets, [{ recipe, pieces: {} }], lookup);
};
/** An LP answer of `grams` of the one ingredient: 4 kcal and 1 g protein per gram. */
const answer = (grams: number, objective = 0): LpResult => ({
  status: "optimal",
  x: [grams, 0, 0, 0, 0, 0],
  objective,
});

describe("solveDay on a solver failure", () => {
  test("iterationLimit throws, naming the status", () => {
    expect(solve({ status: "iterationLimit" })).toThrow("day LP solver failed: iterationLimit");
  });

  test("unbounded throws, naming the status", () => {
    expect(solve({ status: "unbounded" })).toThrow("day LP solver failed: unbounded");
  });

  test("infeasible is still a result, not an error", () => {
    expect(solve({ status: "infeasible" })()).toEqual({ status: "infeasible" });
  });
});

describe("solveDay on a wrong answer that the solver calls optimal (#65)", () => {
  test("within the limits it is ok, also exactly on the edge", () => {
    expect(solve(answer(100))().status).toBe("ok");
    expect(solve(answer(105))().status).toBe("ok"); // 420 kcal, +5%
    expect(solve(answer(95))().status).toBe("ok"); // 380 kcal, −5%
  });

  test.each([
    ["kcal above the limit", 105.001, targets],
    ["kcal below the limit", 94.999, targets],
    ["protein above the limit", 100, { ...targets, proteinG: 89.999 }],
    ["protein below the limit", 100, { ...targets, proteinG: 110.001 }],
    ["an amount above its range", 200.001, { ...targets, kcal: 800, proteinG: 200 }],
    ["an amount below its range", -0.001, { ...targets, kcal: 0, proteinG: 0 }],
    ["not a number", NaN, targets],
  ])("%s: infeasible", (_, grams, t) => {
    vi.mocked(solveLp).mockReturnValueOnce(answer(grams));
    expect(solveDay(t, [{ recipe, pieces: {} }], lookup)).toEqual({ status: "infeasible" });
  });

  test("the planner then falls back to the base amounts", () => {
    vi.mocked(solveLp).mockReturnValueOnce(answer(150, 1));
    const day = solveMeals([{ slot: "lunch", recipe }], targets, lookup);
    expect(day.meals[0]?.grams).toEqual({ p: 100 });
    expect(day.check).toMatchObject({ kcalOk: true, proteinOk: true });
    expect(day.objective).toBe(Infinity);
  });
});
