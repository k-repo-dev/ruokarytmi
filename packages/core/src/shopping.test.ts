import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import type { DayPlan, PlannedMeal, WeekPlan } from "./planner";
import { boughtAmount, eatenAmounts } from "./shopping";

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

describe("boughtAmount", () => {
  test("400 g of potatoes eaten → 480 g bought (400 ÷ 0.85 = 470.6, up to 480), as in the mockup", () => {
    expect(
      boughtAmount("potatoes", { grams: 400, pieces: 0 }, { ediblePct: 85, pieceGrams: 70 }),
    ).toEqual({ grams: 480 });
  });

  test("two bananas → 2 pieces and 380 g (190 g each with skin)", () => {
    expect(
      boughtAmount("banana", { grams: 0, pieces: 2 }, { ediblePct: 67, pieceGrams: 190 }),
    ).toEqual({ grams: 380, pieces: 2 });
  });

  test("grams and pieces of the same ingredient add up", () => {
    // 67 g eaten ÷ 0.67 = 100 g, plus one 190 g banana.
    expect(
      boughtAmount("banana", { grams: 67, pieces: 1 }, { ediblePct: 67, pieceGrams: 190 }),
    ).toEqual({ grams: 290, pieces: 1 });
  });

  test("an exact multiple of 10 stays, despite float noise", () => {
    expect(boughtAmount("eggs", { grams: 264, pieces: 0 }, { ediblePct: 88 })).toEqual({
      grams: 300,
    });
    expect(boughtAmount("rice", { grams: 300, pieces: 0 }, { ediblePct: 100 })).toEqual({
      grams: 300,
    });
    expect(boughtAmount("rice", { grams: 301, pieces: 0 }, { ediblePct: 100 })).toEqual({
      grams: 310,
    });
  });

  test("nothing eaten → 0 g, not −0", () => {
    expect(boughtAmount("x", { grams: 0, pieces: 0 }, { ediblePct: 100 }).grams).toBe(0);
  });

  test("throws on pieces without a piece weight and on an edible share outside (0, 100]", () => {
    expect(() => boughtAmount("x", { grams: 0, pieces: 1 }, { ediblePct: 100 })).toThrow(
      /piece weight/,
    );
    expect(() => boughtAmount("x", { grams: 1, pieces: 0 }, { ediblePct: 0 })).toThrow(
      /edible share/,
    );
    expect(() => boughtAmount("x", { grams: 1, pieces: 0 }, { ediblePct: 101 })).toThrow(
      /edible share/,
    );
  });

  test("property: bought grams ≥ eaten grams, less than one step over the exact as-bought weight", async () => {
    await fc.assert(
      fc.property(
        fc.double({ min: 0, max: 5000, noNaN: true }),
        fc.nat({ max: 20 }),
        fc.integer({ min: 1, max: 100 }),
        fc.integer({ min: 1, max: 500 }),
        (grams, pieces, ediblePct, pieceGrams) => {
          const bought = boughtAmount("x", { grams, pieces }, { ediblePct, pieceGrams });
          const exact = (grams * 100) / ediblePct + pieces * pieceGrams;
          expect(bought.grams).toBeGreaterThanOrEqual(
            grams + pieces * pieceGrams * (ediblePct / 100) - 1e-9,
          );
          expect(bought.grams).toBeGreaterThanOrEqual(exact - 1e-6);
          expect(bought.grams - exact).toBeLessThan(10);
          expect(bought.grams % 10).toBe(0);
          expect(bought.pieces).toBe(pieces > 0 ? pieces : undefined);
        },
      ),
    );
  });
});
