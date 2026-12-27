import { type GenerateRecipeRequest, isRanged, RecipeSchema } from "@ruokarytmi/core";
import { catalog, nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { parseAnswer, validateDraft } from "./draft";

const request: GenerateRecipeRequest = {
  slot: "dinner",
  exclusions: { allergens: [], diet: "omnivore" },
  allowedIngredientKeys: catalog.map((i) => i.key).filter((k) => k !== "tuna"),
  lang: "en",
};
const draft = {
  title: "Chicken and rice",
  ingredients: [
    { key: "chicken-breast-strips", baseG: 150 },
    { key: "white-rice", baseG: 73 },
    { key: "salt", baseG: 0 },
  ],
  steps: ["Cook the rice.", "Fry the chicken and season with salt."],
};
const validate = (raw: unknown, req: Partial<GenerateRecipeRequest> = {}) =>
  validateDraft(raw, { ...request, ...req }, nutritionLookup, catalog);
const withIngredients = (...ingredients: [key: string, baseG: number][]) => ({
  ...draft,
  ingredients: ingredients.map(([key, baseG]) => ({ key, baseG })),
});
const lines = (...ingredients: [key: string, baseG: number][]) => {
  const result = validate(withIngredients(...ingredients));
  if (!result.ok) throw new Error(result.reason);
  return result.recipe.ingredients;
};

describe("parseAnswer", () => {
  test.each([
    ["an object", { a: 1 }],
    ["JSON text", '{"a":1}'],
    ["JSON in a code fence", '```json\n{"a":1}\n```'],
    ["JSON after a sentence", 'Here is your recipe: {"a":1}'],
  ])("%s", (_, raw) => {
    expect(parseAnswer(raw)).toEqual({ a: 1 });
  });

  test.each(['{"a":', "no JSON", ""])("%j → undefined", (raw) => {
    expect(parseAnswer(raw)).toBeUndefined();
  });
});

describe("validateDraft", () => {
  test("a valid draft becomes a recipe of about 600 kcal, with roles and ±50% ranges in 5 g steps", () => {
    const result = validate(JSON.stringify(draft));
    if (!result.ok) throw new Error(result.reason);
    const { id, ...recipe } = result.recipe;
    expect(id).toMatch(/^generated-[0-9a-f-]{36}$/);
    expect(recipe).toEqual({
      slots: ["dinner"],
      names: { fi: draft.title, sv: draft.title, en: draft.title },
      steps: { fi: draft.steps, sv: draft.steps, en: draft.steps },
      reviewed: { fi: false, sv: false, en: false },
      ingredients: [
        { key: "chicken-breast-strips", role: "protein", minG: 105, baseG: 210, maxG: 315 },
        { key: "white-rice", role: "carb", minG: 50, baseG: 105, maxG: 155 },
        { key: "salt", role: "toTaste" },
      ],
      source: "generated",
    });
    expect(RecipeSchema.safeParse(result.recipe).success).toBe(true);
  });

  test("tiny amounts still give an ordered range of at least 5 g", () => {
    const rice = ["white-rice", 130] as [string, number];
    expect(lines(rice, ["honey", 1])[1]).toMatchObject({ minG: 0, baseG: 5, maxG: 5 });
    expect(lines(rice, ["honey", 5])[1]).toMatchObject({ minG: 5, baseG: 5, maxG: 10 });
  });

  test.each([
    [1, [1]],
    [55, [1]],
    [110, [1, 2, 3]],
    [165, [2, 3, 4]],
  ])("%d g of eggs become whole pieces %j", (baseG, pieces) => {
    expect(lines(["white-rice", 130], ["eggs", baseG])[1]).toEqual({
      key: "eggs",
      role: "fixed",
      pieces,
    });
  });

  test.each<[string, unknown, string]>([
    ["broken JSON", '{"title": "Chicken', "invalid_draft"],
    ["no steps", { ...draft, steps: [] }, "invalid_draft"],
    ["an amount over 1 kg", withIngredients(["white-rice", 1001]), "invalid_draft"],
    ["a negative amount", withIngredients(["white-rice", -5]), "invalid_draft"],
    ["0 g of a main ingredient", withIngredients(["white-rice", 0]), "missing_amount"],
    ["0 g of eggs", withIngredients(["white-rice", 50], ["eggs", 0]), "missing_amount"],
    ["a key not in the catalog", withIngredients(["caviar", 50]), "unknown_ingredient"],
    ["a catalog key not allowed", withIngredients(["tuna", 100]), "unknown_ingredient"],
    [
      "the same key twice",
      withIngredients(["white-rice", 50], ["white-rice", 60]),
      "invalid_recipe",
    ],
    ["no protein or carb to scale", withIngredients(["tomato", 100]), "no_main_ingredient"],
  ])("rejects %s", (_, raw, reason) => {
    expect(validate(raw)).toEqual({ ok: false, reason });
  });

  test("rejects an ingredient with an excluded allergen or against the diet", () => {
    const quark = withIngredients(["white-rice", 70], ["quark", 100]);
    const refused = { ok: false, reason: "excluded_ingredient" };
    expect(validate(quark, { exclusions: { allergens: ["milk"], diet: "omnivore" } })).toEqual(
      refused,
    );
    expect(validate(quark, { exclusions: { allergens: [], diet: "vegan" } })).toEqual(refused);
    expect(validate(draft, { exclusions: { allergens: [], diet: "vegetarian" } })).toEqual(refused);
  });

  test("rejects a title or step that names an excluded food", () => {
    const refused = { ok: false, reason: "excluded_text" };
    const peanuts = { exclusions: { allergens: ["peanuts" as const], diet: "omnivore" as const } };
    const sprinkled = { ...draft, steps: [...draft.steps, "Sprinkle with peanuts."] };
    expect(validate(sprinkled, peanuts)).toEqual(refused);
    expect(validate({ ...draft, title: "Peanut chicken" }, peanuts)).toEqual(refused);
    expect(validate(sprinkled).ok).toBe(true);
    const rice = { ...withIngredients(["white-rice", 70]), title: "Rice" };
    expect(validate(rice, { exclusions: { allergens: [], diet: "vegan" } })).toEqual(refused);
  });

  test("scaling keeps the model's ratios: one factor for every amount", () => {
    const amounts: [string, number][] = [
      ["chicken-breast-strips", 60],
      ["white-rice", 30],
      ["broccoli", 45],
      ["rapeseed-oil", 6],
    ];
    const scaled = lines(...amounts).map((ing) => (isRanged(ing) ? ing.baseG : NaN));
    const kcal = amounts.reduce((sum, [key, g]) => sum + g * nutritionLookup(key).kcalPerG, 0);
    expect(600 / kcal).toBeGreaterThan(2);
    amounts.forEach(([, g], i) => {
      expect(Math.abs((scaled[i] ?? NaN) - (g * 600) / kcal)).toBeLessThanOrEqual(2.5);
    });
    const tripled = amounts.map(([key, g]) => [key, g * 3] as [string, number]);
    expect(lines(...tripled)).toEqual(lines(...amounts));
  });

  test.each([
    ["breakfast", 600],
    ["lunch", 600],
    ["dinner", 600],
    ["snack", 250],
  ] as const)("a %s is scaled to about %d kcal, up or down", (slot, target) => {
    for (const g of [20, 900]) {
      const result = validate(withIngredients(["white-rice", g]), { slot });
      if (!result.ok) throw new Error(result.reason);
      const [rice] = result.recipe.ingredients;
      if (!rice || !isRanged(rice)) throw new Error("no rice");
      const kcal = rice.baseG * nutritionLookup("white-rice").kcalPerG;
      expect(Math.abs(kcal - target)).toBeLessThan(10);
    }
  });

  test.each<[string, [string, number][]]>([
    [
      "broccoli and spinach",
      [
        ["broccoli", 200],
        ["spinach", 100],
      ],
    ],
    [
      "vegetables and oil",
      [
        ["broccoli", 200],
        ["rapeseed-oil", 20],
      ],
    ],
    [
      "eggs, which are whole pieces, and vegetables",
      [
        ["eggs", 106],
        ["spinach", 100],
      ],
    ],
  ])("rejects a draft with no protein or carb ingredient: %s", (_, ingredients) => {
    const refused = { ok: false, reason: "no_main_ingredient" };
    expect(validate(withIngredients(...ingredients))).toEqual(refused);
  });

  test("rejects a recipe with over 500 g of one ingredient after scaling", () => {
    const refused = { ok: false, reason: "portion_too_large" };
    const berries = withIngredients(["blueberries", 150], ["honey", 10], ["rapeseed-oil", 5]);
    expect(validate(berries)).toEqual(refused);
    expect(validate(berries, { slot: "snack" }).ok).toBe(true);
  });

  test("the 500 g limit is on the scaled amount, not the model's, and just under it is fine", () => {
    const kcalPerG = (key: string) => nutritionLookup(key).kcalPerG;
    /** Broccoli that scales to `g` grams, with rice for the rest of the 600 kcal, in half amounts. */
    const broccoli = (g: number) =>
      withIngredients(
        ["broccoli", g / 2],
        ["white-rice", (600 - g * kcalPerG("broccoli")) / kcalPerG("white-rice") / 2],
      );
    expect(validate(broccoli(499.9)).ok).toBe(true);
    expect(validate(broccoli(501))).toEqual({ ok: false, reason: "portion_too_large" });
    expect(validate(withIngredients(["white-rice", 900])).ok).toBe(true);
  });

  test("still rejects a recipe outside the kcal bounds: a snack whose one egg can't shrink", () => {
    const eggAndRice = withIngredients(["eggs", 53], ["white-rice", 52]);
    expect(validate(eggAndRice, { slot: "snack" })).toEqual({ ok: false, reason: "kcal_range" });
  });
});
