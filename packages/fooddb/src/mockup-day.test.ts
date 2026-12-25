import { DAY_TOLERANCE, type DailyTargets, solveDay } from "@ruokarytmi/core";
import { expect, test } from "vitest";
import { lookup, mockupDay } from "./test-data";

/** Case A (E11): male, 30, 80 kg, 180 cm, moderate, −5%. */
const caseA: DailyTargets = { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 };

test("the mockup day (case A, 4 recipes) solves ok within the tolerances", () => {
  const meals = mockupDay.map((recipe) => ({
    recipe,
    pieces: recipe.id === "eggs-banana" ? { eggs: 2 } : {},
  }));
  const r = solveDay(caseA, meals, lookup);
  expect(r.status).toBe("ok");
  if (r.status !== "ok") return;
  expect(Math.abs(r.totals.kcal - caseA.kcal)).toBeLessThanOrEqual(
    caseA.kcal * DAY_TOLERANCE.kcalShare,
  );
  expect(Math.abs(r.totals.proteinG - caseA.proteinG)).toBeLessThanOrEqual(DAY_TOLERANCE.proteinG);
  // Protein, kcal and fat are weighted above carbs (P3, revised 25 Dec).
  expect(Math.abs(r.totals.proteinG - caseA.proteinG)).toBeLessThanOrEqual(1);
  expect(Math.abs(r.totals.kcal - caseA.kcal)).toBeLessThanOrEqual(caseA.kcal * 0.01);
  expect(Math.abs(r.totals.fatG - caseA.fatG)).toBeLessThanOrEqual(1); // fat outranks carbs (E9)
  meals.forEach(({ recipe }, m) => {
    for (const ing of recipe.ingredients) {
      if (!("minG" in ing)) continue;
      const g = r.grams[m]?.[ing.key] ?? NaN;
      expect(g).toBeGreaterThanOrEqual(ing.minG);
      expect(g).toBeLessThanOrEqual(ing.maxG);
    }
  });
});
