import { expect, test } from "vitest";
import { loadRecipeLibrary } from "./recipe-library";
import { lintRecipes } from "./recipe-lint";
import { catalog, lookup } from "./test-data";

const library = loadRecipeLibrary();
const keys = new Set(catalog.map((c) => c.key));

test("data/recipes holds the v1 library", () => {
  expect(library.length).toBeGreaterThanOrEqual(30);
});

test("the library passes the lint: catalog keys, 5 g ranges, kcal ranges and coverage (R2)", () => {
  expect(lintRecipes(library, (k) => keys.has(k), lookup)).toEqual([]);
});
