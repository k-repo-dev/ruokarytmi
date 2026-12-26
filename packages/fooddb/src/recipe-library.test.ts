import type { Recipe } from "@ruokarytmi/core";
import { describe, expect, test } from "vitest";
import { loadRecipeLibrary, parseRecipeLibrary } from "./recipe-library";

const recipe = (id: string): Recipe => ({
  id,
  slots: ["snack"],
  names: { fi: id, sv: id, en: id },
  steps: { fi: ["-"], sv: ["-"], en: ["-"] },
  reviewed: { fi: false, sv: false, en: false },
  ingredients: [{ key: "banana", role: "carb", minG: 50, baseG: 100, maxG: 150 }],
  source: "library",
});

describe("parseRecipeLibrary", () => {
  test("validates every file and sorts by id", () => {
    const files = { "../data/recipes/b.json": recipe("b"), "../data/recipes/a.json": recipe("a") };
    expect(parseRecipeLibrary(files).map((r) => r.id)).toEqual(["a", "b"]);
  });

  test("an optional image path passes", () => {
    expect(parseRecipeLibrary({ "x/a.json": { ...recipe("a"), image: "a.webp" } })[0]?.image).toBe(
      "a.webp",
    );
  });

  test("one error lists every failing file: schema problems and a name that isn't the id", () => {
    const broken = {
      ...recipe("c"),
      ingredients: [{ key: "banana", role: "carb", minG: 200, baseG: 100, maxG: 150 }],
    };
    const call = () =>
      parseRecipeLibrary({
        "x/a.json": recipe("a"),
        "x/wrong.json": recipe("b"),
        "x/c.json": broken,
        "x/d.json": { id: "d" },
      });
    expect(call).toThrow(/wrong\.json: file name must be b\.json/);
    expect(call).toThrow(/c\.json: ingredients\.0: recipe\.range\.order/);
    expect(call).toThrow(/d\.json: /);
    expect(call).not.toThrow(/a\.json/);
  });

  test("no files → an empty library", () => {
    expect(parseRecipeLibrary({})).toEqual([]);
  });
});

test("loadRecipeLibrary reads data/recipes and every file passes the schema", () => {
  expect(Array.isArray(loadRecipeLibrary())).toBe(true);
});
