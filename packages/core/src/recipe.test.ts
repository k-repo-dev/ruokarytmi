import { describe, expect, test } from "vitest";
import { type Recipe, RecipeSchema, unknownKeys } from "./recipe";

const oats: Recipe = {
  id: "overnight-oats",
  slots: ["breakfast"],
  names: { fi: "Yökaura", sv: "Overnight oats", en: "Overnight oats" },
  steps: { fi: ["Sekoita."], sv: ["Blanda."], en: ["Mix."] },
  reviewed: { fi: false, sv: false, en: true },
  ingredients: [
    { key: "oat-flakes", role: "carb", minG: 50, baseG: 80, maxG: 120 },
    { key: "eggs", role: "fixed", pieces: [2, 3] },
    { key: "salt", role: "toTaste" },
  ],
  source: "library",
};

const issues = (r: unknown) => {
  const result = RecipeSchema.safeParse(r);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe("RecipeSchema", () => {
  test("accepts ranged, piece and to-taste ingredients", () => {
    expect(issues(oats)).toEqual([]);
  });

  test("min = base = max is allowed", () => {
    const ing = [{ key: "oat-flakes", role: "carb", minG: 80, baseG: 80, maxG: 80 }];
    expect(issues({ ...oats, ingredients: ing })).toEqual([]);
  });

  test.each([
    ["base below min", { minG: 60, baseG: 50, maxG: 120 }],
    ["base above max", { minG: 50, baseG: 130, maxG: 120 }],
  ])("rejects %s", (_, range) => {
    const ing = [{ key: "oat-flakes", role: "carb", ...range }];
    expect(issues({ ...oats, ingredients: ing })).toContain("recipe.range.order");
  });

  test("rejects a recipe without a ranged protein or carb ingredient", () => {
    const ing = [
      { key: "rapeseed-oil", role: "fat", minG: 5, baseG: 10, maxG: 15 },
      { key: "eggs", role: "fixed", pieces: [2] },
    ];
    expect(issues({ ...oats, ingredients: ing })).toEqual(["recipe.scalable.missing"]);
  });

  test("rejects a key used twice", () => {
    const ing = [...oats.ingredients, { key: "salt", role: "toTaste" }];
    expect(issues({ ...oats, ingredients: ing })).toEqual(["recipe.key.duplicate"]);
  });

  test.each([
    ["no slots", { slots: [] }],
    ["an unknown slot", { slots: ["brunch"] }],
    ["an empty name", { names: { ...oats.names, sv: "" } }],
    ["no steps in a language", { steps: { ...oats.steps, fi: [] } }],
    ["negative grams", { ingredients: [{ key: "x", role: "carb", minG: -1, baseG: 0, maxG: 1 }] }],
    ["zero pieces", { ingredients: [{ key: "eggs", role: "fixed", pieces: [0] }] }],
    ["pieces on a protein role", { ingredients: [{ key: "eggs", role: "protein", pieces: [2] }] }],
    ["an unknown source", { source: "ai" }],
  ])("rejects %s", (_, patch) => {
    expect(issues({ ...oats, ...patch })).not.toEqual([]);
  });
});

test("unknownKeys lists the keys the catalog lacks", () => {
  const catalog = new Set(["oat-flakes", "salt"]);
  expect(unknownKeys(oats, (k) => catalog.has(k))).toEqual(["eggs"]);
});
