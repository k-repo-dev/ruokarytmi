import {
  buildShoppingList,
  type Recipe,
  RecipeSchema,
  recipeTags,
  unknownKeys,
  type WeekPlan,
} from "@ruokarytmi/core";
import { describe, expect, test } from "vitest";
import type { Ingredient } from "./ingredient";
import { createCatalogLookup, createNutritionLookup } from "./lookup";
import { catalog, foods, lookup, mockupDay } from "./test-data";

describe("createNutritionLookup", () => {
  test("nutrients per edible gram, edible share and piece weight (eggs, Fineli 29160)", () => {
    const eggs = lookup("eggs");
    expect(eggs.kcalPerG).toBeCloseTo(1.1864, 6);
    expect(eggs.ediblePct).toBe(88);
    expect(eggs.pieceGrams).toBe(60);
    expect(eggs.tags).toEqual({ allergens: ["eggs"], vegan: false, vegetarian: true });
  });

  test("a staple with no Fineli data counts as 0 (F12)", () => {
    const cinnamon = {
      key: "cinnamon",
      fineliId: 11184,
      names: { fi: "Kaneli", sv: "Kanel", en: "Cinnamon" },
      section: "other",
      staple: true,
      allergens: [],
      vegan: false,
      vegetarian: false,
    } satisfies Ingredient;
    const c = createNutritionLookup([cinnamon], foods)("cinnamon");
    expect([c.kcalPerG, c.proteinPerG, c.fatPerG, c.carbPerG]).toEqual([0, 0, 0, 0]);
  });

  test("throws on a key not in the catalog", () => {
    expect(() => lookup("unicorn")).toThrow(/unknown ingredient key unicorn/);
  });

  test("every catalog ingredient resolves", () => {
    for (const ing of catalog) expect(() => lookup(ing.key)).not.toThrow();
  });
});

describe("mockup day recipes", () => {
  const keys = new Set(catalog.map((i) => i.key));

  test.each(mockupDay.map((r) => [r.id, r] as const))(
    "%s passes the schema, keys in the catalog",
    (_, r) => {
      expect(RecipeSchema.safeParse(r).success).toBe(true);
      expect(unknownKeys(r, (k) => keys.has(k))).toEqual([]);
    },
  );

  test("overnight oats with quark → milk and gluten, vegetarian, not vegan", () => {
    const oats = mockupDay.find((r) => r.id === "overnight-oats-quark");
    expect(oats && recipeTags(oats, lookup)).toEqual({
      allergens: ["gluten", "milk"],
      vegan: false,
      vegetarian: true,
    });
  });
});

describe("createCatalogLookup", () => {
  const shop = createCatalogLookup(catalog, foods);

  test("section, staple, edible share and piece weight as bought", () => {
    expect(shop("potatoes")).toEqual({
      section: "produce",
      staple: false,
      ediblePct: 85,
      pieceGrams: 70,
    });
    expect(shop("banana")).toEqual({
      section: "produce",
      staple: false,
      ediblePct: 67,
      pieceGrams: 190,
    });
    expect(shop("salt")).toEqual({ section: "other", staple: true, ediblePct: 100 });
    expect(() => shop("caviar")).toThrow(/unknown ingredient key caviar/);
  });

  test("the mockup's amounts with the real catalog: 400 g potatoes → 480 g, 2 bananas → 380 g, salt to the pantry", () => {
    const recipe: Recipe = {
      id: "r",
      slots: ["dinner"],
      names: { fi: "r", sv: "r", en: "r" },
      steps: { fi: ["-"], sv: ["-"], en: ["-"] },
      reviewed: { fi: false, sv: false, en: false },
      ingredients: [
        { key: "potatoes", role: "carb", minG: 100, baseG: 400, maxG: 600 },
        { key: "banana", role: "fixed", pieces: [2] },
        { key: "salt", role: "toTaste" },
      ],
      source: "library",
    };
    const plan: WeekPlan = {
      emptySlots: [],
      days: [
        {
          date: "2027-01-04",
          meals: [
            { slot: "dinner", recipeId: "r", grams: { potatoes: 400 }, pieces: { banana: 2 } },
          ],
          totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 },
          status: { kind: "onTarget" },
        },
      ],
    };
    expect(
      buildShoppingList(plan, { from: "2027-01-04", to: "2027-01-04" }, [recipe], shop),
    ).toEqual({
      sections: [
        {
          section: "produce",
          items: [
            { key: "banana", grams: 380, pieces: 2 },
            { key: "potatoes", grams: 480 },
          ],
        },
      ],
      pantry: ["salt"],
    });
  });
});
