import { describe, expect, test } from "vitest";
import { DAY_TOLERANCE } from "./dayLp";
import { type DayPlan, gapScore, type PlanRequest, planWeek } from "./planner";
import { LIBRARY, lookup } from "./planner.fixtures";
import {
  type PlanContext,
  rebalanceDay,
  recipesOf,
  swapCandidates,
  swapMeal,
  swapMealInWeek,
} from "./rebalance";
import type { Recipe } from "./recipe";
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

describe("swapCandidates", () => {
  const none = { locked: [], eaten: [] };
  const lunch = 1;

  test("up to 5 on-target candidates for the slot, never the current recipe, and each really is on target", () => {
    const list = swapCandidates(day0, lunch, none, ctx);
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(5);
    for (const { recipe, day } of list) {
      expect(recipe.slots).toContain("lunch");
      expect(recipe.id).not.toBe(day0.meals[lunch]?.recipeId);
      expect(day.meals[lunch]?.recipeId).toBe(recipe.id);
      expect(day.status).toEqual({ kind: "onTarget" });
      const totals = recomputed(day);
      expect(totals.kcal).toBeCloseTo(day.totals.kcal, 6);
      expect(Math.abs(totals.kcal - targets.kcal)).toBeLessThanOrEqual(
        targets.kcal * DAY_TOLERANCE.kcalShare + 1e-6,
      );
      expect(Math.abs(totals.proteinG - targets.proteinG)).toBeLessThanOrEqual(
        DAY_TOLERANCE.proteinG + 1e-6,
      );
    }
  });

  test("the ranking is stable under the limit", () => {
    const all = swapCandidates(day0, lunch, none, ctx, 100).map((c) => c.recipe.id);
    expect(swapCandidates(day0, lunch, none, ctx, 2).map((c) => c.recipe.id)).toEqual(
      all.slice(0, 2),
    );
    expect(swapCandidates(day0, lunch, none, ctx, 0)).toEqual([]);
  });

  test("fixed meals keep their exact amounts in every candidate day", () => {
    for (const { day } of swapCandidates(day0, lunch, { locked: [3], eaten: [0] }, ctx)) {
      expect(day.meals[0]).toBe(day0.meals[0]);
      expect(day.meals[3]).toBe(day0.meals[3]);
    }
  });

  test("exclusions apply: no candidate contains fish", () => {
    const fishFree = {
      ...ctx,
      exclusions: { allergens: ["fish" as const], diet: "omnivore" as const },
    };
    const ids = swapCandidates(day0, lunch, none, fishFree, 100).map((c) => c.recipe.id);
    expect(ids).not.toContain("salmon-rice");
    expect(ids).not.toContain("salmon-potatoes");
  });

  test("none can reach the target: the closest ones, each with its gap, smallest gap first", () => {
    const far = { ...ctx, targets: { ...targets, kcal: 5240, proteinG: 352 } };
    const list = swapCandidates(day0, 2, { locked: [1, 3], eaten: [0] }, far);
    expect(list.length).toBe(5);
    const gaps = list.map(({ day }) => {
      if (day.status.kind !== "gap") throw new Error("expected a gap");
      return gapScore({ kcalOk: false, proteinOk: false, ...day.status });
    });
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
    expect(gaps.every(Number.isFinite)).toBe(true);
  });

  test("a locked or eaten meal can't be swapped", () => {
    expect(() => swapCandidates(day0, lunch, { locked: [lunch], eaten: [] }, ctx)).toThrow(
      /locked or eaten/,
    );
    expect(() => swapCandidates(day0, 9, none, ctx)).toThrow(/not a meal index/);
  });
});

describe("swapMeal", () => {
  const byId = (id: string) => {
    const r = LIBRARY.find((x) => x.id === id);
    if (!r) throw new Error(id);
    return r;
  };

  test("an eaten meal's grams are unchanged after a swap", () => {
    const lunch = day0.meals[1]?.recipeId === "lentil-rice" ? "salmon-rice" : "lentil-rice";
    const r = swapMeal(day0, 1, byId(lunch), { locked: [], eaten: [0] }, ctx);
    expect(r.meals[0]).toBe(day0.meals[0]);
    expect(r.meals[1]?.recipeId).toBe(lunch);
    expect(r.meals.map((m) => m.slot)).toEqual(day0.meals.map((m) => m.slot));
  });

  test("locking meals so the rest can't compensate gives a gap with numbers", () => {
    const r = swapMeal(
      day0,
      2,
      byId("eggs-apple"),
      { locked: [0, 1, 3], eaten: [] },
      { ...ctx, targets: { ...targets, kcal: 4000, proteinG: 300 } },
    );
    expect(r.status.kind).toBe("gap");
    if (r.status.kind !== "gap") return;
    expect(Number.isFinite(r.status.kcalDiffPct)).toBe(true);
    expect(Number.isFinite(r.status.proteinDiffG)).toBe(true);
  });

  test("a recipe for another slot or with an excluded allergen throws", () => {
    expect(() => swapMeal(day0, 1, byId("oats-quark"), { locked: [], eaten: [] }, ctx)).toThrow(
      /not eligible/,
    );
    const noFish = {
      ...ctx,
      exclusions: { allergens: ["fish" as const], diet: "omnivore" as const },
    };
    expect(() => swapMeal(day0, 1, byId("salmon-rice"), { locked: [], eaten: [] }, noFish)).toThrow(
      /not eligible/,
    );
  });
});

describe("swapMealInWeek: batch pairs", () => {
  const batch = planWeek({ ...request, batchCooking: true });
  const none = { locked: [], eaten: [] };
  const dinnerIndex = (day: DayPlan) => day.meals.findIndex((m) => m.slot === "dinner");

  function other(day: DayPlan): Recipe {
    const current = day.meals[dinnerIndex(day)]?.recipeId;
    const r = LIBRARY.find((x) => x.slots.includes("dinner") && x.id !== current);
    if (!r) throw new Error("no other dinner");
    return r;
  }

  test.each([
    ["the first day", 0, 1],
    ["the repeat day", 1, 0],
  ])(
    "swapping the dinner on %s unlinks the pair; the other day keeps its dinner",
    (_, d, partner) => {
      const day = dayOf(batch, d);
      const recipe = other(day);
      const week = swapMealInWeek(batch, d, dinnerIndex(day), recipe, none, ctx);
      const swapped = week.days[d]?.meals[dinnerIndex(day)];
      expect(swapped?.recipeId).toBe(recipe.id);
      expect(swapped).not.toHaveProperty("batchWith");
      const before = dayOf(batch, partner).meals[dinnerIndex(day)];
      const after = week.days[partner]?.meals[dinnerIndex(day)];
      expect(after).not.toHaveProperty("batchWith");
      if (!before) throw new Error("no dinner before the swap");
      const { slot, recipeId, pieces, grams } = before;
      expect(after).toEqual({ slot, recipeId, pieces, grams });
      expect(week.days[partner]?.totals).toEqual(dayOf(batch, partner).totals);
      // Other pairs and days are untouched.
      for (const i of [2, 3, 4, 5, 6]) expect(week.days[i]).toBe(batch.days[i]);
      expect(week.emptySlots).toEqual(batch.emptySlots);
    },
  );

  test("swapping a meal outside the pair keeps the link", () => {
    const day = dayOf(batch, 1);
    const lunch = day.meals.findIndex((m) => m.slot === "lunch");
    const recipe = LIBRARY.find(
      (x) => x.slots.includes("lunch") && x.id !== day.meals[lunch]?.recipeId,
    );
    if (!recipe) throw new Error("no lunch");
    const week = swapMealInWeek(batch, 1, lunch, recipe, none, ctx);
    expect(week.days[1]?.meals[dinnerIndex(day)]).toBe(day.meals[dinnerIndex(day)]);
    expect(week.days[0]).toBe(batch.days[0]);
  });

  test("an index that is not a day throws", () => {
    expect(() => swapMealInWeek(batch, 7, 0, other(dayOf(batch, 0)), none, ctx)).toThrow(
      /not a day/,
    );
  });
});
