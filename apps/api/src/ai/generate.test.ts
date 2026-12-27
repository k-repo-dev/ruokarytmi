import { type GenerateRecipeRequest, RecipeSchema } from "@ruokarytmi/core";
import { catalog, nutritionLookup } from "@ruokarytmi/fooddb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { generateRecipe } from "./generate";

const request: GenerateRecipeRequest = {
  slot: "dinner",
  exclusions: { allergens: ["peanuts"], diet: "vegan" },
  allowedIngredientKeys: ["white-rice", "firm-tofu", "salt"],
  lang: "fi",
};
const draft = JSON.stringify({
  title: "Tofu and rice",
  ingredients: [
    { key: "firm-tofu", baseG: 150 },
    { key: "white-rice", baseG: 70 },
  ],
  steps: ["Cook the rice.", "Fry the tofu."],
});
const finnish = JSON.stringify({
  title: "Tofua ja riisiä",
  steps: ["Keitä riisi.", "Paista tofu."],
});

/** A generator that gives the answers in order; an Error is thrown. */
function fake(drafts: unknown[], translations: unknown[] = []) {
  const next = (answers: unknown[]) => () => {
    const answer = answers.shift();
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  };
  return { draft: vi.fn(next(drafts)), translate: vi.fn(next(translations)) };
}
const generate = (generator: ReturnType<typeof fake>, req: Partial<GenerateRecipeRequest> = {}) =>
  generateRecipe({ ...request, ...req }, generator, nutritionLookup, catalog);

describe("generateRecipe", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("translates to the request's language only; the other keeps the English text", async () => {
    const generator = fake([draft], [finnish]);
    const recipe = await generate(generator);
    expect(recipe?.names).toEqual({
      fi: "Tofua ja riisiä",
      sv: "Tofu and rice",
      en: "Tofu and rice",
    });
    expect(recipe?.steps).toEqual({
      fi: ["Keitä riisi.", "Paista tofu."],
      sv: ["Cook the rice.", "Fry the tofu."],
      en: ["Cook the rice.", "Fry the tofu."],
    });
    expect(recipe?.reviewed).toEqual({ fi: false, sv: false, en: false });
    expect(RecipeSchema.safeParse(recipe).success).toBe(true);
    expect(generator.translate).toHaveBeenCalledExactlyOnceWith(expect.anything(), "fi");
  });

  test("an English request needs no translation", async () => {
    const generator = fake([draft]);
    expect((await generate(generator, { lang: "en" }))?.names.en).toBe("Tofu and rice");
    expect(generator.translate).not.toHaveBeenCalled();
  });

  test.each<[string, unknown[], unknown[]]>([
    ["a broken draft", ["{", draft], [finnish]],
    ["an error from the AI", [new Error("down"), draft], [finnish]],
    [
      "a translation naming an excluded allergen",
      [draft, draft],
      [finnish.replace("tofu.", "tofu. Lisää maapähkinöitä."), finnish],
    ],
    [
      "a translation with a step missing",
      [draft, draft],
      ['{"title":"Tofua","steps":["Keitä."]}', finnish],
    ],
    [
      "a text left in English",
      [draft, draft],
      ['{"title":"Tofua","steps":["Cook the rice.","Paista."]}', finnish],
    ],
  ])("%s is retried once", async (_, drafts, translations) => {
    const generator = fake(drafts, translations);
    expect((await generate(generator))?.names.fi).toBe("Tofua ja riisiä");
    expect(generator.draft).toHaveBeenCalledTimes(2);
  });

  test("gives up after exactly one retry", async () => {
    const generator = fake(["{", new Error("down"), draft], [finnish]);
    expect(await generate(generator)).toBeNull();
    expect(generator.draft).toHaveBeenCalledTimes(2);
    expect(generator.translate).not.toHaveBeenCalled();
  });

  test("doesn't call the AI when no usable ingredient is a protein or carb", async () => {
    const generator = fake([draft]);
    expect(await generate(generator, { allowedIngredientKeys: ["salt", "quark"] })).toBeNull();
    expect(generator.draft).not.toHaveBeenCalled();
  });
});
