import type { GenerateRecipeRequest } from "@ruokarytmi/core";
import { catalog } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { buildPrompt, usableIngredients } from "./prompt";

const request: GenerateRecipeRequest = {
  slot: "dinner",
  exclusions: { allergens: ["soy"], diet: "vegan" },
  allowedIngredientKeys: ["white-rice", "firm-tofu", "quark", "tomato", "caviar", "salt"],
  lang: "fi",
};

describe("usableIngredients", () => {
  test("leaves out keys not in the catalog, excluded allergens and what the diet forbids", () => {
    expect(usableIngredients(request, catalog).map((i) => i.key)).toEqual([
      "white-rice",
      "tomato",
      "salt",
    ]);
  });

  test("a vegetarian gets quark but not chicken; an omnivore gets both", () => {
    const keys = (diet: "vegetarian" | "omnivore") =>
      usableIngredients(
        {
          ...request,
          exclusions: { allergens: [], diet },
          allowedIngredientKeys: ["quark", "chicken-breast-strips"],
        },
        catalog,
      ).map((i) => i.key);
    expect(keys("vegetarian")).toEqual(["quark"]);
    expect(keys("omnivore")).toEqual(["quark", "chicken-breast-strips"]);
  });
});

describe("buildPrompt", () => {
  test("the user part holds the slot, the exclusions and the usable ingredients, nothing else", () => {
    expect(buildPrompt(request, catalog).user).toBe(
      [
        "Meal: dinner",
        "Diet: vegan",
        "Never use or mention: soy",
        "Ingredients (key | name | role):",
        "white-rice | White rice, long-grain | carb",
        "tomato | Tomato | fixed",
        "salt | Salt | toTaste",
      ].join("\n"),
    );
  });

  test("the system part is the same for every request", () => {
    const other = { ...request, slot: "snack" as const, lang: "sv" as const };
    expect(buildPrompt(other, catalog).system).toBe(buildPrompt(request, catalog).system);
  });
});
