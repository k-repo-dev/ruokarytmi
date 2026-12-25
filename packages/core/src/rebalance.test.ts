import { describe, expect, test } from "vitest";
import { DAY_TOLERANCE } from "./dayLp";
import { type DayPlan, type PlanRequest, planWeek } from "./planner";
import { LIBRARY, lookup } from "./planner.fixtures";
import { type PlanContext, rebalanceDay, recipesOf } from "./rebalance";
import { dayTotals } from "./rounding";

const targets = { kcal: 2620, proteinG: 176, fatG: 73, carbG: 315 };
const ctx: PlanContext = {
  targets,
  recipes: LIBRARY,
  exclusions: { allergens: [], diet: "omnivore" },
  lookup,
};
const request: PlanRequest = {
  ...ctx,
  slots: ["breakfast", "lunch", "snack", "dinner"],
  batchCooking: false,
  seed: 7,
  startDate: "2027-01-04",
};
function dayOf(plan: { days: DayPlan[] }, d: number): DayPlan {
  const day = plan.days[d];
  if (!day) throw new Error(`no day ${String(d)}`);
  return day;
}
const day0 = dayOf(planWeek(request), 0);

/** Totals recomputed from the day's grams, to check the status independently. */
function recomputed(day: DayPlan) {
  const meals = recipesOf(day, ctx).map((recipe, i) => ({
    recipe,
    pieces: day.meals[i]?.pieces ?? {},
  }));
  return dayTotals(
    meals,
    day.meals.map((m) => m.grams),
    lookup,
  );
}

describe("rebalanceDay", () => {
  test("the planned day is on target to begin with", () => {
    expect(day0.status).toEqual({ kind: "onTarget" });
  });

  test("eaten and locked meals keep their exact amounts; the day stays on target", () => {
    const r = rebalanceDay(day0, { locked: [3], eaten: [0] }, ctx);
    expect(r.meals[0]).toBe(day0.meals[0]);
    expect(r.meals[3]).toBe(day0.meals[3]);
    expect(r.meals.map((m) => m.recipeId)).toEqual(day0.meals.map((m) => m.recipeId));
    expect(r.status).toEqual({ kind: "onTarget" });
  });

  test("an eaten meal that changed (more eaten than planned) moves the rest", () => {
    // The breakfast was eaten with 50 g more of its first ingredient: the others compensate.
    const breakfast = day0.meals[0];
    if (!breakfast) throw new Error("no breakfast");
    const [key, g] = Object.entries(breakfast.grams)[0] ?? ["", 0];
    const eaten = { ...breakfast, grams: { ...breakfast.grams, [key]: g + 50 } };
    const changed: DayPlan = { ...day0, meals: [eaten, ...day0.meals.slice(1)] };
    const r = rebalanceDay(changed, { locked: [], eaten: [0] }, ctx);
    expect(r.meals[0]).toBe(eaten);
    expect(r.meals.slice(1)).not.toEqual(day0.meals.slice(1));
    const totals = recomputed(r);
    expect(totals.kcal).toBeCloseTo(r.totals.kcal, 6);
    if (r.status.kind === "onTarget") {
      expect(Math.abs(totals.kcal - targets.kcal)).toBeLessThanOrEqual(
        targets.kcal * DAY_TOLERANCE.kcalShare,
      );
    }
  });

  test("everything fixed but the snack, with doubled targets: a gap with numbers, not an error", () => {
    const r = rebalanceDay(
      day0,
      { locked: [1, 3], eaten: [0] },
      { ...ctx, targets: { ...targets, kcal: 5240, proteinG: 352 } },
    );
    expect(r.status.kind).toBe("gap");
    if (r.status.kind !== "gap") return;
    expect(r.status.kcalDiffPct).toBeLessThan(-5);
    expect(r.status.proteinDiffG).toBeLessThan(-10);
    expect(r.meals[0]).toBe(day0.meals[0]);
    expect(r.meals[1]).toBe(day0.meals[1]);
    expect(r.meals[3]).toBe(day0.meals[3]);
  });

  test("a batch-linked meal stays fixed", () => {
    const batch = planWeek({ ...request, batchCooking: true });
    const day1 = dayOf(batch, 1);
    const d = day1.meals.findIndex((m) => m.batchWith !== undefined);
    expect(d).toBeGreaterThanOrEqual(0);
    const r = rebalanceDay(
      day1,
      { locked: [], eaten: [] },
      { ...ctx, targets: { ...targets, kcal: 2400 } },
    );
    expect(r.meals[d]).toBe(day1.meals[d]);
  });

  test.each([[-1], [4], [1.5]])("throws on fixed index %d", (i) => {
    expect(() => rebalanceDay(day0, { locked: [i], eaten: [] }, ctx)).toThrow(/not a meal index/);
  });

  test("throws on a recipe the library doesn't have", () => {
    expect(() => rebalanceDay(day0, { locked: [], eaten: [] }, { ...ctx, recipes: [] })).toThrow(
      /unknown recipe/,
    );
  });
});
