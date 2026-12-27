import { type GenerateRecipeRequest, RecipeSchema } from "@ruokarytmi/core";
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
    { key: "white-rice", baseG: 93 },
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
  test("a valid draft becomes a recipe with roles and ±50% ranges in 5 g steps", () => {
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
        { key: "chicken-breast-strips", role: "protein", minG: 75, baseG: 150, maxG: 225 },
        { key: "white-rice", role: "carb", minG: 45, baseG: 95, maxG: 140 },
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
    ["no protein or carb to scale", withIngredients(["tomato", 100]), "invalid_recipe"],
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

  test("rejects a recipe outside the library's kcal bounds for its slot", () => {
    const refused = { ok: false, reason: "kcal_range" };
    const rice = (g: number) => withIngredients(["white-rice", g]);
    expect(validate(rice(200), { slot: "snack" })).toEqual(refused); // 361–1083 kcal
    expect(validate(rice(100))).toEqual(refused); // 181–542 kcal
    expect(validate(rice(80), { slot: "snack" }).ok).toBe(true); // 144–433 kcal
    expect(validate(rice(200)).ok).toBe(true);
  });
});
