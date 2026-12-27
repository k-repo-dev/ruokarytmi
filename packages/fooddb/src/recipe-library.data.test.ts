import { expect, test } from "vitest";
import { loadRecipeLibrary } from "./recipe-library";
import { lintRecipes } from "./recipe-lint";
import { catalog, lookup } from "./test-data";

const library = loadRecipeLibrary();
const keys = new Set(catalog.map((c) => c.key));

test("data/recipes holds the v1 library", () => {
  expect(library.length).toBeGreaterThanOrEqual(30);
});

/** Gaps still open; each commit of #57 removes the ones it fills. */
const KNOWN_GAPS = [
  "breakfast: 0 vegan recipes without gluten; needs 3",
  "breakfast: 0 vegan recipes without soy; needs 3",
  "breakfast: 0 vegetarian recipes without gluten; needs 3",
  "breakfast: 2 vegetarian recipes without soy; needs 3",
  "breakfast: 0 omnivore recipes without gluten; needs 3",
  "lunch: 2 vegan recipes without soy; needs 3",
  "dinner: 2 vegan recipes without soy; needs 3",
];

test("the library passes the lint: catalog keys, 5 g ranges, kcal ranges and coverage (R2)", () => {
  const issues = lintRecipes(library, (k) => keys.has(k), lookup);
  expect(issues.map((i) => `${i.id}: ${i.message}`)).toEqual(KNOWN_GAPS);
});
