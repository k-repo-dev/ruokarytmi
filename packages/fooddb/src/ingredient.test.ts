import { describe, expect, test } from "vitest";
import { type Ingredient, IngredientCatalogSchema } from "./ingredient";

const rice: Ingredient = {
  key: "white-rice",
  fineliId: 11521,
  names: { fi: "Riisi", sv: "Ris", en: "Rice" },
  section: "breadDry",
  staple: false,
  role: "carb",
  allergens: [],
  vegan: true,
  vegetarian: true,
  cookedFactor: 3.35,
};

const messages = (catalog: unknown[]) => {
  const r = IngredientCatalogSchema.safeParse(catalog);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("IngredientCatalogSchema", () => {
  test("the role pieces needs a piece", () => {
    expect(messages([{ ...rice, role: "pieces" }])).toEqual(["white-rice has no piece"]);
    const piece = { grams: 60, names: { fi: "kpl", sv: "st", en: "piece" } };
    expect(messages([{ ...rice, role: "pieces", piece }])).toEqual([]);
  });

  test("accepts a valid ingredient, with a piece", () => {
    const egg = {
      ...rice,
      key: "egg",
      piece: { grams: 60, names: { fi: "kananmuna", sv: "ägg", en: "egg" } },
    };
    expect(messages([rice, egg])).toEqual([]);
  });

  test.each([
    ["a key that is not kebab-case", { ...rice, key: "White_Rice" }],
    ["an empty name", { ...rice, names: { ...rice.names, sv: " " } }],
    ["an unknown allergen", { ...rice, allergens: ["wheat"] }],
    ["a repeated allergen", { ...rice, allergens: ["milk", "milk"] }],
    ["an unknown section", { ...rice, section: "bakery" }],
    ["piece grams of 0", { ...rice, piece: { grams: 0, names: rice.names } }],
    ["cookedFactor under 1", { ...rice, cookedFactor: 0.9 }],
    ["cookedFactor over 4", { ...rice, cookedFactor: 4.1 }],
    ["an empty allowPeeled reason", { ...rice, allowPeeled: "" }],
  ])("rejects %s", (_, item) => {
    expect(messages([item])).not.toEqual([]);
  });

  test("rejects a duplicate key", () => {
    expect(messages([rice, { ...rice, fineliId: 156 }])).toContain("duplicate key white-rice");
  });
});
