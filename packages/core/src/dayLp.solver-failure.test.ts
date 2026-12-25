import { describe, expect, test, vi } from "vitest";
import { solveDay } from "./dayLp";
import { type LpResult, solveLp } from "./lp/simplex";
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
const solve = (result: LpResult) => {
  vi.mocked(solveLp).mockReturnValueOnce(result);
  return () =>
    solveDay({ kcal: 400, proteinG: 100, fatG: 0, carbG: 0 }, [{ recipe, pieces: {} }], lookup);
};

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
