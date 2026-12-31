import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import type { DayPlan, PlannedMeal, WeekPlan } from "./planner";
import type { Recipe } from "./recipe";
import {
  BUY_NOISE_STEPS,
  BUY_STEP_G,
  boughtAmount,
  buildShoppingList,
  type CatalogFacts,
  type CatalogLookup,
  eatenAmounts,
  STORE_SECTIONS,
} from "./shopping";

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

  test("the tolerance edge: 1e-9 g is float noise and buys nothing, 0.01 g buys a step", () => {
    const facts = { ediblePct: 100 };
    expect(boughtAmount("x", { grams: 1e-9, pieces: 0 }, facts)).toEqual({ grams: 0 });
    expect(boughtAmount("x", { grams: 0.01, pieces: 0 }, facts)).toEqual({ grams: 10 });
  });

  // As much as the function ignores (1e-9 of a step), plus the float error of computing `exact`.
  const slack = (exact: number) => BUY_STEP_G * BUY_NOISE_STEPS + 4 * Number.EPSILON * exact;
  const boughtCoversEaten = fc.property(
    fc.double({ min: 0, max: 5000, noNaN: true }),
    fc.nat({ max: 20 }),
    fc.integer({ min: 1, max: 100 }),
    fc.integer({ min: 1, max: 500 }),
    (grams, pieces, ediblePct, pieceGrams) => {
      const bought = boughtAmount("x", { grams, pieces }, { ediblePct, pieceGrams });
      const exact = (grams * 100) / ediblePct + pieces * pieceGrams;
      const eaten = grams + pieces * pieceGrams * (ediblePct / 100);
      expect(bought.grams).toBeGreaterThanOrEqual(eaten - slack(exact));
      expect(bought.grams).toBeGreaterThanOrEqual(exact - slack(exact));
      expect(bought.grams - exact).toBeLessThan(BUY_STEP_G);
      expect(bought.grams % BUY_STEP_G).toBe(0);
      expect(bought.pieces).toBe(pieces > 0 ? pieces : undefined);
    },
  );

  test("property: bought grams ≥ eaten grams, less than one step over the exact as-bought weight", async () => {
    await fc.assert(boughtCoversEaten);
  });

  test.each([
    {
      seed: -544593342,
      path: "67:11:0:1:0:0:1:0:1:1:6:3:2:2:1:1:0:0:0:1:0:2:1:0:2:1:0:2:1:1:2:2",
    },
    {
      seed: 1671189124,
      path: "88:9:1:0:0:1:0:2:1:0:0:1:1:0:1:0:0:3:0:3:0:2:0:0:2:0:3:3:2:2:1:1:3:2",
    },
  ])("regression: the property holds for the CI failure with seed $seed", async (failure) => {
    await fc.assert(boughtCoversEaten, failure);
    await fc.assert(boughtCoversEaten, { seed: failure.seed });
  });
});

describe("buildShoppingList", () => {
  const facts: Record<string, CatalogFacts> = {
    potatoes: { section: "produce", staple: false, ediblePct: 85, pieceGrams: 70 },
    banana: { section: "produce", staple: false, ediblePct: 67, pieceGrams: 190 },
    apple: { section: "produce", staple: false, ediblePct: 87, pieceGrams: 200 },
    salmon: { section: "meatFish", staple: false, ediblePct: 100 },
    quark: { section: "dairyEggs", staple: false, ediblePct: 100 },
    eggs: { section: "dairyEggs", staple: false, ediblePct: 88, pieceGrams: 60 },
    rice: { section: "breadDry", staple: false, ediblePct: 100 },
    peas: { section: "frozen", staple: false, ediblePct: 100 },
    oil: { section: "other", staple: true, ediblePct: 100 },
    salt: { section: "other", staple: true, ediblePct: 100 },
    dill: { section: "produce", staple: false, ediblePct: 100 },
  };
  const lookup: CatalogLookup = (key) => {
    const f = facts[key];
    if (!f) throw new Error(`unknown ingredient key ${key}`);
    return f;
  };
  const recipe = (id: string, toTaste: string[]): Recipe => ({
    id,
    slots: ["dinner"],
    names: { fi: id, sv: id, en: id },
    steps: { fi: ["-"], sv: ["-"], en: ["-"] },
    reviewed: { fi: false, sv: false, en: false },
    ingredients: [
      { key: "rice", role: "carb", minG: 0, baseG: 100, maxG: 200 },
      ...toTaste.map((key) => ({ key, role: "toTaste" as const })),
    ],
    source: "library",
  });
  const recipes = [recipe("salmon-dinner", ["salt", "dill"]), recipe("plain", [])];
  const m = (
    recipeId: string,
    grams: Record<string, number>,
    pieces: Record<string, number> = {},
  ): PlannedMeal => ({
    slot: "dinner",
    recipeId,
    grams,
    pieces,
  });
  const plan: WeekPlan = {
    emptySlots: [],
    days: [
      day("2027-01-04", [
        m("salmon-dinner", { salmon: 150, potatoes: 400, oil: 10, peas: 80 }),
        m("plain", { quark: 200, rice: 0 }, { banana: 2, eggs: 2 }),
      ]),
      day("2027-01-05", [m("plain", { rice: 90, apple: 87 })]),
      day("2027-01-06", [m("salmon-dinner", { dill: 5 })]),
    ],
  };

  test("the first day: sections in store order, items by key, pantry with staples and to-taste", () => {
    expect(
      buildShoppingList(plan, { from: "2027-01-04", to: "2027-01-04" }, recipes, lookup),
    ).toEqual({
      sections: [
        {
          section: "produce",
          items: [
            { key: "banana", grams: 380, pieces: 2 },
            { key: "potatoes", grams: 480 },
          ],
        },
        { section: "meatFish", items: [{ key: "salmon", grams: 150 }] },
        {
          section: "dairyEggs",
          items: [
            { key: "eggs", grams: 120, pieces: 2 },
            { key: "quark", grams: 200 },
          ],
        },
        { section: "frozen", items: [{ key: "peas", grams: 80 }] },
      ],
      pantry: ["dill", "oil", "salt"],
    });
  });

  test("a to-taste key that is also bought with an amount is only an item", () => {
    const list = buildShoppingList(plan, { from: "2027-01-04", to: "2027-01-06" }, recipes, lookup);
    expect(list.pantry).toEqual(["oil", "salt"]);
    expect(list.sections[0]?.items.find((i) => i.key === "dill")).toEqual({
      key: "dill",
      grams: 10,
    });
    expect(list.sections.find((s) => s.section === "breadDry")?.items).toEqual([
      { key: "rice", grams: 90 },
    ]);
  });

  test("a range of one later day leaves the other days out", () => {
    expect(
      buildShoppingList(plan, { from: "2027-01-05", to: "2027-01-05" }, recipes, lookup),
    ).toEqual({
      sections: [
        { section: "produce", items: [{ key: "apple", grams: 100 }] },
        { section: "breadDry", items: [{ key: "rice", grams: 90 }] },
      ],
      pantry: [],
    });
  });

  test("empty range → empty list", () => {
    expect(
      buildShoppingList(plan, { from: "2027-02-01", to: "2027-02-07" }, recipes, lookup),
    ).toEqual({ sections: [], pantry: [] });
  });

  test("a meal whose recipe was removed still counts with its amounts, without its to-taste items", () => {
    const range = { from: "2027-01-04", to: "2027-01-06" };
    const known = buildShoppingList(plan, range, recipes, lookup);
    const removed = buildShoppingList(plan, range, [], lookup);
    expect(removed.sections).toEqual(known.sections);
    expect(known.pantry).toEqual(expect.arrayContaining(removed.pantry));
  });

  test("throws on an unknown ingredient", () => {
    const range = { from: "2027-01-04", to: "2027-01-06" };
    const bad: WeekPlan = {
      emptySlots: [],
      days: [day("2027-01-04", [m("plain", { caviar: 10 })])],
    };
    expect(() => buildShoppingList(bad, range, recipes, lookup)).toThrow(/unknown ingredient/);
  });

  test("STORE_SECTIONS is the store order of the issue", () => {
    expect(STORE_SECTIONS).toEqual([
      "produce",
      "meatFish",
      "dairyEggs",
      "breadDry",
      "frozen",
      "other",
    ]);
  });
});
