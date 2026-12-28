import type { PlannedMeal, Recipe } from "@ruokarytmi/core";
import { catalog, nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { libraryRecipes } from "./data";
import { ingredientRows, mealTotals, showsAiTranslated, textLanguage } from "./meal";

const byKey = new Map(catalog.map((i) => [i.key, i]));
const recipe = (id: string): Recipe => {
  const r = libraryRecipes().find((x) => x.id === id);
  if (!r) throw new Error(`no recipe ${id}`);
  return r;
};

describe("showsAiTranslated", () => {
  const unreviewed: Recipe = {
    ...recipe("ham-cheese-rye"),
    reviewed: { fi: false, sv: false, en: false },
  };

  test("an unreviewed recipe is labelled in fi and sv, never in en", () => {
    expect(showsAiTranslated(unreviewed, "en")).toBe(false);
    expect(showsAiTranslated(unreviewed, "fi")).toBe(true);
    expect(showsAiTranslated(unreviewed, "sv")).toBe(true);
  });

  test("a reviewed Finnish text drops the Finnish label only", () => {
    const fiReviewed: Recipe = { ...unreviewed, reviewed: { fi: true, sv: false, en: false } };
    expect(showsAiTranslated(fiReviewed, "fi")).toBe(false);
    expect(showsAiTranslated(fiReviewed, "sv")).toBe(true);
    expect(showsAiTranslated(fiReviewed, "en")).toBe(false);
  });
});

describe("a recipe generated in Finnish", () => {
  const generated: Recipe = {
    ...recipe("ham-cheese-rye"),
    names: { fi: "Tofukulho", sv: "Tofu bowl", en: "Tofu bowl" },
    steps: { fi: ["Paista tofu."], sv: ["Fry the tofu."], en: ["Fry the tofu."] },
    reviewed: { fi: false, sv: false, en: false },
    source: "generated",
  };

  test("is labelled in Finnish; in Swedish it is English text, without the label", () => {
    expect(textLanguage(generated, "fi")).toBe("fi");
    expect(showsAiTranslated(generated, "fi")).toBe(true);
    expect(textLanguage(generated, "sv")).toBe("en");
    expect(showsAiTranslated(generated, "sv")).toBe(false);
  });

  test("a translation that shares only its name with the English is still a translation", () => {
    const same = { ...generated, names: { fi: "Tofu bowl", sv: "Tofu bowl", en: "Tofu bowl" } };
    expect(showsAiTranslated(same, "fi")).toBe(true);
  });
});

describe("ingredientRows", () => {
  test("dry rice shows its cooked weight, rounded to 10 g; to-taste has no amount", () => {
    const r = recipe("chicken-rice-vegetables");
    const grams = Object.fromEntries(
      r.ingredients.flatMap((i) => ("baseG" in i ? [[i.key, i.baseG]] : [])),
    );
    const meal: PlannedMeal = {
      slot: "lunch",
      recipeId: r.id,
      pieces: {},
      grams: { ...grams, "white-rice": 175 },
    };
    const rows = ingredientRows(meal, r, byKey, nutritionLookup);
    expect(rows.find((x) => x.key === "white-rice")).toEqual({
      key: "white-rice",
      names: byKey.get("white-rice")?.names,
      amount: { kind: "grams", grams: 175 },
      note: { kind: "cooked", grams: 590 },
    });
    expect(rows.filter((x) => x.amount.kind === "toTaste").length).toBe(
      r.ingredients.filter((i) => i.role === "toTaste").length,
    );
  });

  test("pieces show their count and their weight as bought; peeled fruit in grams says so", () => {
    const meal: PlannedMeal = {
      slot: "snack",
      recipeId: "x",
      pieces: { eggs: 2 },
      grams: { banana: 120 },
    };
    const r: Recipe = {
      id: "x",
      slots: ["snack"],
      names: { fi: "x", sv: "x", en: "x" },
      steps: { fi: ["x"], sv: ["x"], en: ["x"] },
      reviewed: { fi: true, sv: true, en: true },
      ingredients: [
        { key: "eggs", role: "fixed", pieces: [2, 3] },
        { key: "banana", role: "carb", minG: 80, baseG: 120, maxG: 160 },
      ],
      source: "library",
    };
    const [eggs, banana] = ingredientRows(meal, r, byKey, nutritionLookup);
    expect(eggs).toMatchObject({
      amount: { kind: "pieces", count: 2 },
      note: { kind: "bought", grams: 120 },
    });
    expect(banana).toMatchObject({
      amount: { kind: "grams", grams: 120 },
      note: { kind: "edible" },
    });
    const totals = mealTotals(meal, r, nutritionLookup);
    expect(totals.proteinG).toBeGreaterThan(10);
    expect(totals.kcal).toBeGreaterThan(200);
  });
});
