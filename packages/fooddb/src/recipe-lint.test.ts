import type {
  Allergen,
  MealSlot,
  NutritionLookup,
  Recipe,
  RecipeIngredient,
} from "@ruokarytmi/core";
import { describe, expect, test } from "vitest";
import { extremeKcal, lintRecipes, roundableRange } from "./recipe-lint";

/** kcal per gram and tags: "oats" vegan, "quark" vegetarian, "ham" neither, "egg" pieces of 50 g, "tofu" vegan with soy. */
const table: Record<
  string,
  { kcal: number; vegan: boolean; vegetarian: boolean; allergens?: Allergen[] }
> = {
  oats: { kcal: 4, vegan: true, vegetarian: true },
  quark: { kcal: 1, vegan: false, vegetarian: true },
  ham: { kcal: 1, vegan: false, vegetarian: false },
  egg: { kcal: 1.5, vegan: false, vegetarian: true },
  tofu: { kcal: 4, vegan: true, vegetarian: true, allergens: ["soy"] },
};
const lookup: NutritionLookup = (key) => {
  const t = table[key];
  if (!t) throw new Error(`unknown ${key}`);
  return {
    kcalPerG: t.kcal,
    proteinPerG: 0,
    fatPerG: 0,
    carbPerG: 0,
    tags: { allergens: t.allergens ?? [], vegan: t.vegan, vegetarian: t.vegetarian },
    ediblePct: key === "egg" ? 80 : 100,
    ...(key === "egg" && { pieceGrams: 50 }),
  };
};
const known = (key: string) => key in table;

let n = 0;
function recipe(
  slots: MealSlot[],
  key: string,
  minG: number,
  maxG: number,
  extra: RecipeIngredient[] = [],
): Recipe {
  n++;
  return {
    id: `r${String(n)}`,
    slots,
    names: { fi: "x", sv: "x", en: "x" },
    steps: { fi: ["-"], sv: ["-"], en: ["-"] },
    reviewed: { fi: false, sv: false, en: false },
    ingredients: [{ key, role: "carb", minG, baseG: minG, maxG }, ...extra],
    source: "library",
  };
}
/** A library that passes: per main slot 5 vegan + 3 ham, and 7 vegan snacks; 100–175 g oats. */
function passing(): Recipe[] {
  const main: MealSlot[] = ["breakfast", "lunch", "dinner"];
  return [
    ...Array.from({ length: 5 }, () => recipe(main, "oats", 100, 175)),
    ...Array.from({ length: 3 }, () => recipe(main, "ham", 400, 700)),
    ...Array.from({ length: 7 }, () => recipe(["snack"], "oats", 30, 75)),
  ];
}

describe("roundableRange", () => {
  test.each([
    [10, 25, true],
    [12, 12, true],
    [21, 24, false],
    [12.5, 12.5, false],
    [0, 3, true],
    [26, 29, false],
  ])("%d–%d g → %s", (min, max, ok) => {
    expect(roundableRange(min, max)).toBe(ok);
  });
});

test("extremeKcal: ranged at min or max, pieces at the smallest or largest option, edible share applied", () => {
  const r = recipe(["breakfast"], "oats", 50, 100, [
    { key: "egg", role: "fixed", pieces: [3, 1, 2] },
  ]);
  expect(extremeKcal(r, lookup, "min")).toBeCloseTo(200 + 1 * 50 * 0.8 * 1.5);
  expect(extremeKcal(r, lookup, "max")).toBeCloseTo(400 + 3 * 50 * 0.8 * 1.5);
});

describe("lintRecipes", () => {
  test("a library that meets every rule passes", () => {
    expect(lintRecipes(passing(), known, lookup)).toEqual([]);
  });

  test("an unknown key is reported, and the recipe is left out of the other checks", () => {
    const issues = lintRecipes([...passing(), recipe(["snack"], "caviar", 1, 2)], known, lookup);
    expect(issues).toEqual([
      expect.objectContaining({
        rule: "unknown-key",
        message: "ingredients not in the catalog: caviar",
      }),
    ]);
  });

  test("a range with no multiple of 5 g is reported", () => {
    const issues = lintRecipes(
      [
        ...passing(),
        recipe(["snack"], "oats", 30, 75, [
          { key: "quark", role: "protein", minG: 21, baseG: 22, maxG: 24 },
        ]),
      ],
      known,
      lookup,
    );
    expect(issues.map((i) => [i.rule, i.message])).toEqual([
      ["range-step", "quark 21–24 g holds no multiple of 5 g"],
    ]);
  });

  test("kcal ranges: main ≤ 400 to ≥ 700, snack ≤ 150 to ≥ 300; a recipe in both kinds needs both", () => {
    const issues = lintRecipes(
      [
        ...passing(),
        recipe(["lunch"], "oats", 110, 175), // 440–700: minimum too high
        recipe(["snack"], "oats", 30, 70), // 120–280: maximum too low
        recipe(["breakfast", "snack"], "oats", 30, 175), // 120–700: fits both
        recipe(["dinner", "snack"], "oats", 50, 175), // 200–700: too high for a snack
      ],
      known,
      lookup,
    );
    expect(issues.map((i) => i.message)).toEqual([
      "main: 440–700 kcal; needs ≤ 400 to ≥ 700",
      "snack: 120–280 kcal; needs ≤ 150 to ≥ 300",
      "snack: 200–700 kcal; needs ≤ 150 to ≥ 300",
    ]);
  });

  test("coverage: vegan counts as vegetarian and omnivore (6 here); meat or fish counted for main slots", () => {
    const lib = passing().filter((r, i) => i !== 0 && i !== 5); // one vegan main and one ham main fewer
    const issues = lintRecipes(lib, known, lookup).filter((i) => i.rule === "coverage");
    expect(issues.map((i) => `${i.id}: ${i.message}`)).toEqual([
      "breakfast: 4 vegan recipes; needs 5",
      "breakfast: 4 vegetarian recipes; needs 5",
      "breakfast: 2 with meat or fish; needs 3",
      "lunch: 4 vegan recipes; needs 5",
      "lunch: 4 vegetarian recipes; needs 5",
      "lunch: 2 with meat or fish; needs 3",
      "dinner: 4 vegan recipes; needs 5",
      "dinner: 4 vegetarian recipes; needs 5",
      "dinner: 2 with meat or fish; needs 3",
    ]);
  });

  test("coverage: 7 snacks per diet; vegetarian snacks don't count for vegans", () => {
    const lib = [
      ...passing().filter((r) => !r.slots.includes("snack")),
      ...Array.from({ length: 7 }, () => recipe(["snack"], "quark", 120, 300)),
    ];
    expect(lintRecipes(lib, known, lookup).map((i) => `${i.id}: ${i.message}`)).toEqual([
      "snack: 0 vegan recipes; needs 7",
    ]);
  });

  test("allergen coverage: each diet keeps 3 recipes per slot without any one allergen", () => {
    const withSoy = (soyFree: number) => [
      ...passing().filter((r) => !r.slots.includes("snack")),
      ...Array.from({ length: soyFree }, () => recipe(["snack"], "oats", 30, 75)),
      ...Array.from({ length: 7 - soyFree }, () => recipe(["snack"], "tofu", 30, 75)),
    ];
    expect(lintRecipes(withSoy(3), known, lookup)).toEqual([]);
    expect(lintRecipes(withSoy(2), known, lookup)).toEqual(
      ["vegan", "vegetarian", "omnivore"].map((diet) => ({
        id: "snack",
        rule: "allergen-coverage",
        message: `2 ${diet} recipes without soy; needs 3`,
      })),
    );
  });

  test("an empty library fails coverage for every slot and diet", () => {
    expect(lintRecipes([], known, lookup)).toHaveLength(3 * 4 + 3);
  });
});
