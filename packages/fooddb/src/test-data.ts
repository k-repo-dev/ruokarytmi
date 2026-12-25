import type { Recipe } from "@ruokarytmi/core";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FoodsFileSchema } from "./food";
import { IngredientCatalogSchema } from "./ingredient";
import { createNutritionLookup } from "./lookup";

const pkg = join(import.meta.dirname, "..");
const read = (path: string) => JSON.parse(readFileSync(join(pkg, path), "utf8")) as unknown;

/** The committed catalog and Fineli data, for tests. */
export const catalog = IngredientCatalogSchema.parse(read("data/ingredients.json"));
export const { foods } = FoodsFileSchema.parse(read("data/foods.json"));
export const lookup = createNutritionLookup(catalog, foods);

const draft = { reviewed: { fi: false, sv: false, en: false }, source: "library" } as const;
const steps = (en: string) => ({ fi: [en], sv: [en], en: [en] });

/**
 * The mockup day's four recipes ("Ruokarytmi — v1 screen mockups", Today), with ranges drafted
 * around the mockup's amounts. Test fixtures only; the recipe library is M4.
 */
export const mockupDay: Recipe[] = [
  {
    id: "overnight-oats-quark",
    slots: ["breakfast"],
    names: {
      fi: "Yökaura rahkalla",
      sv: "Overnight oats med kvarg",
      en: "Overnight oats with quark",
    },
    steps: steps("Mix everything and leave in the fridge overnight."),
    ingredients: [
      { key: "oat-flakes", role: "carb", minG: 50, baseG: 100, maxG: 130 },
      { key: "quark", role: "protein", minG: 100, baseG: 200, maxG: 300 },
      { key: "blueberries", role: "fixed", minG: 50, baseG: 100, maxG: 150 },
      { key: "honey", role: "fixed", minG: 5, baseG: 15, maxG: 25 },
    ],
    ...draft,
  },
  {
    id: "chicken-rice-vegetables",
    slots: ["lunch", "dinner"],
    names: {
      fi: "Kanaa, riisiä ja kasviksia",
      sv: "Kyckling, ris och grönsaker",
      en: "Chicken, rice and vegetables",
    },
    steps: steps("Cook the rice; fry the chicken and vegetables in the oil."),
    ingredients: [
      { key: "chicken-breast-strips", role: "protein", minG: 100, baseG: 250, maxG: 300 },
      { key: "white-rice", role: "carb", minG: 60, baseG: 175, maxG: 220 },
      { key: "frozen-mixed-vegetables", role: "fixed", minG: 100, baseG: 150, maxG: 250 },
      { key: "rapeseed-oil", role: "fat", minG: 5, baseG: 15, maxG: 25 },
      { key: "salt", role: "toTaste" },
    ],
    ...draft,
  },
  {
    id: "eggs-banana",
    slots: ["snack"],
    names: {
      fi: "Keitetyt munat ja banaani",
      sv: "Kokta ägg och en banan",
      en: "Boiled eggs and a banana",
    },
    steps: steps("Boil the eggs for 8 minutes."),
    ingredients: [
      { key: "eggs", role: "fixed", pieces: [2, 3] },
      { key: "banana", role: "carb", minG: 80, baseG: 120, maxG: 200 },
    ],
    ...draft,
  },
  {
    id: "oven-salmon-potatoes",
    slots: ["dinner"],
    names: {
      fi: "Uunilohi, perunat ja salaatti",
      sv: "Ugnslax med potatis och sallad",
      en: "Oven salmon with potatoes and salad",
    },
    steps: steps("Bake the salmon and potatoes; slice the cucumber and tomato."),
    ingredients: [
      { key: "farmed-salmon", role: "protein", minG: 120, baseG: 190, maxG: 250 },
      { key: "potatoes", role: "carb", minG: 200, baseG: 400, maxG: 600 },
      { key: "cucumber", role: "fixed", minG: 50, baseG: 100, maxG: 150 },
      { key: "tomato", role: "fixed", minG: 50, baseG: 100, maxG: 150 },
      { key: "salt", role: "toTaste" },
      { key: "black-pepper", role: "toTaste" },
    ],
    ...draft,
  },
];
