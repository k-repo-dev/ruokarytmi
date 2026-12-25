import { describe, expect, test } from "vitest";
import type { DayPlan, PlannedMeal, WeekPlan } from "./planner";
import { eatenAmounts } from "./shopping";

function meal(grams: Record<string, number>, pieces: Record<string, number> = {}): PlannedMeal {
  return { slot: "dinner", recipeId: "r", grams, pieces };
}
function day(date: string, meals: PlannedMeal[]): DayPlan {
  return {
    date,
    meals,
    totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 },
    status: { kind: "onTarget" },
  };
}
/** 7 days from 2027-01-04; each day eats 100 g potatoes and 1 banana, and day 2 also 2 eggs. */
const week: WeekPlan = {
  emptySlots: [],
  days: Array.from({ length: 7 }, (_, i) =>
    day(`2027-01-${String(4 + i).padStart(2, "0")}`, [
      meal({ potatoes: 100 }, { banana: 1 }),
      ...(i === 1 ? [meal({ potatoes: 50 }, { eggs: 2 })] : []),
    ]),
  ),
};

describe("eatenAmounts", () => {
  test("sums grams and pieces per key over the whole week", () => {
    expect(
      Object.fromEntries(eatenAmounts(week, { from: "2027-01-04", to: "2027-01-10" })),
    ).toEqual({
      potatoes: { grams: 750, pieces: 0 },
      banana: { grams: 0, pieces: 7 },
      eggs: { grams: 0, pieces: 2 },
    });
  });

  test("a 3-day range includes both ends and excludes the other days", () => {
    expect(
      Object.fromEntries(eatenAmounts(week, { from: "2027-01-06", to: "2027-01-08" })),
    ).toEqual({
      potatoes: { grams: 300, pieces: 0 },
      banana: { grams: 0, pieces: 3 },
    });
  });

  test("a single day", () => {
    expect(eatenAmounts(week, { from: "2027-01-05", to: "2027-01-05" }).get("eggs")).toEqual({
      grams: 0,
      pieces: 2,
    });
  });

  test.each([
    ["from after to", "2027-01-08", "2027-01-06"],
    ["outside the plan", "2027-02-01", "2027-02-07"],
  ])("an empty range (%s) gives nothing", (_, from, to) => {
    expect(eatenAmounts(week, { from, to }).size).toBe(0);
  });

  test.each([["2027-1-4"], ["2027-02-30"], [""]])("throws on the invalid date %j", (bad) => {
    expect(() => eatenAmounts(week, { from: bad, to: "2027-01-10" })).toThrow(
      /from must be a valid/,
    );
    expect(() => eatenAmounts(week, { from: "2027-01-04", to: bad })).toThrow(/to must be a valid/);
  });
});
