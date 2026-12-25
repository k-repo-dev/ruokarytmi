import type { Allergen, MealSlot, NutritionLookup, Recipe, RecipeIngredient } from "./recipe";

/**
 * Test fixtures: per-gram nutrition and tags of the #8 catalog ingredients (Fineli 20.0), and a
 * 20-recipe library (5 per slot) shaped like the mockup's. The real library is M4.
 */
type Row = [
  kcal: number,
  protein: number,
  fat: number,
  carb: number,
  vegan: boolean,
  vegetarian: boolean,
  allergens: Allergen[],
];
export const FOODS: Record<string, Row> = {
  "oat-flakes": [3.7952, 0.136, 0.0724, 0.5999, true, true, ["gluten"]],
  quark: [0.5844, 0.0981, 0.004, 0.03, false, true, ["milk"]],
  blueberries: [0.6436, 0.0082, 0.0106, 0.1018, true, true, []],
  honey: [3.252, 0.005, 0, 0.808, false, true, []],
  "chicken-breast-strips": [1.0785, 0.2244, 0.0201, 0, false, false, []],
  "white-rice": [3.6119, 0.0813, 0.0103, 0.79, true, true, []],
  "frozen-mixed-vegetables": [0.2775, 0.0227, 0.002, 0.029, true, true, []],
  "rapeseed-oil": [9, 0, 1, 0, true, true, []],
  eggs: [1.1864, 0.111, 0.0813, 0.0026, false, true, ["eggs"]],
  banana: [0.5795, 0.008, 0.0027, 0.1226, true, true, []],
  "farmed-salmon": [2.2733, 0.2, 0.1637, 0, false, false, ["fish"]],
  potatoes: [0.7432, 0.0188, 0.0011, 0.155, true, true, []],
  cucumber: [0.1122, 0.0065, 0.001, 0.014, true, true, []],
  tomato: [0.2261, 0.0055, 0.003, 0.0345, true, true, []],
  "cottage-cheese": [0.9124, 0.1581, 0.02, 0.025, false, true, ["milk"]],
  "rye-bread": [2.4755, 0.0788, 0.0133, 0.4697, true, true, ["gluten"]],
  "green-lentils": [3.0829, 0.2438, 0.0113, 0.457, true, true, []],
  "firm-tofu": [1.5408, 0.1727, 0.0872, 0.0048, true, true, ["soy"]],
  carrot: [0.3256, 0.0063, 0.002, 0.0556, true, true, []],
  onion: [0.2913, 0.0125, 0.001, 0.048, true, true, []],
  apple: [0.367, 0.0017, 0.0009, 0.0771, true, true, []],
  "skimmed-milk": [0.3334, 0.0306, 0.001, 0.049, false, true, ["milk"]],
  "wholegrain-pasta": [2.9957, 0.1135, 0.0217, 0.5432, true, true, ["gluten"]],
  "minced-beef": [2.288, 0.1907, 0.1695, 0, false, false, []],
};

export const lookup: NutritionLookup = (key) => {
  const row = FOODS[key];
  if (!row) throw new Error(`unknown key ${key}`);
  const [kcalPerG, proteinPerG, fatPerG, carbPerG, vegan, vegetarian, allergens] = row;
  return {
    kcalPerG,
    proteinPerG,
    fatPerG,
    carbPerG,
    tags: { allergens, vegan, vegetarian },
    ediblePct: key === "eggs" ? 88 : 100,
    ...(key === "eggs" && { pieceGrams: 60 }),
  };
};

type Line = [
  key: string,
  role: "protein" | "carb" | "fat" | "fixed",
  minG: number,
  baseG: number,
  maxG: number,
];
export function recipe(id: string, slots: MealSlot[], lines: Line[], eggs?: number[]): Recipe {
  const ingredients: RecipeIngredient[] = lines.map(([key, role, minG, baseG, maxG]) => ({
    key,
    role,
    minG,
    baseG,
    maxG,
  }));
  if (eggs) ingredients.push({ key: "eggs", role: "fixed", pieces: eggs });
  return {
    id,
    slots,
    names: { fi: id, sv: id, en: id },
    steps: { fi: ["-"], sv: ["-"], en: ["-"] },
    reviewed: { fi: false, sv: false, en: false },
    ingredients,
    source: "library",
  };
}

const main: MealSlot[] = ["lunch", "dinner"];
export const LIBRARY: Recipe[] = [
  recipe(
    "oats-quark",
    ["breakfast"],
    [
      ["oat-flakes", "carb", 50, 100, 130],
      ["quark", "protein", 100, 200, 300],
      ["blueberries", "fixed", 50, 100, 150],
      ["honey", "fixed", 5, 15, 25],
    ],
  ),
  recipe(
    "cottage-rye",
    ["breakfast"],
    [
      ["rye-bread", "carb", 30, 60, 120],
      ["cottage-cheese", "protein", 100, 200, 300],
      ["tomato", "fixed", 50, 100, 150],
    ],
  ),
  recipe(
    "eggs-rye",
    ["breakfast"],
    [
      ["rye-bread", "carb", 30, 60, 120],
      ["cucumber", "fixed", 50, 100, 150],
    ],
    [2, 3],
  ),
  recipe(
    "oats-milk",
    ["breakfast"],
    [
      ["oat-flakes", "carb", 50, 80, 120],
      ["skimmed-milk", "protein", 200, 300, 400],
      ["banana", "fixed", 80, 120, 160],
    ],
  ),
  recipe(
    "oats-berries",
    ["breakfast", "snack"],
    [
      ["oat-flakes", "carb", 40, 80, 120],
      ["blueberries", "fixed", 50, 100, 150],
      ["banana", "fixed", 80, 120, 160],
    ],
  ),
  recipe("chicken-rice", main, [
    ["chicken-breast-strips", "protein", 100, 250, 300],
    ["white-rice", "carb", 60, 175, 220],
    ["frozen-mixed-vegetables", "fixed", 100, 150, 250],
    ["rapeseed-oil", "fat", 5, 15, 25],
  ]),
  recipe("lentil-stew", main, [
    ["green-lentils", "protein", 60, 120, 180],
    ["carrot", "fixed", 50, 100, 150],
    ["onion", "fixed", 30, 60, 90],
    ["rapeseed-oil", "fat", 5, 15, 25],
  ]),
  recipe("tofu-rice", main, [
    ["firm-tofu", "protein", 100, 200, 300],
    ["white-rice", "carb", 60, 150, 200],
    ["frozen-mixed-vegetables", "fixed", 100, 150, 250],
    ["rapeseed-oil", "fat", 5, 10, 20],
  ]),
  recipe("beef-pasta", main, [
    ["minced-beef", "protein", 100, 180, 250],
    ["wholegrain-pasta", "carb", 60, 120, 180],
    ["tomato", "fixed", 50, 150, 250],
  ]),
  recipe("salmon-potatoes", main, [
    ["farmed-salmon", "protein", 120, 190, 250],
    ["potatoes", "carb", 200, 400, 600],
    ["cucumber", "fixed", 50, 100, 150],
    ["tomato", "fixed", 50, 100, 150],
  ]),
  recipe(
    "beef-potatoes",
    ["dinner"],
    [
      ["minced-beef", "protein", 100, 180, 250],
      ["potatoes", "carb", 200, 350, 500],
      ["carrot", "fixed", 50, 100, 150],
    ],
  ),
  recipe(
    "chicken-pasta",
    ["dinner"],
    [
      ["chicken-breast-strips", "protein", 100, 200, 300],
      ["wholegrain-pasta", "carb", 60, 120, 180],
      ["tomato", "fixed", 50, 100, 200],
      ["rapeseed-oil", "fat", 5, 10, 20],
    ],
  ),
  recipe(
    "tofu-pasta",
    ["dinner"],
    [
      ["firm-tofu", "protein", 100, 200, 300],
      ["wholegrain-pasta", "carb", 60, 120, 180],
      ["onion", "fixed", 30, 60, 90],
      ["rapeseed-oil", "fat", 5, 10, 20],
    ],
  ),
  recipe(
    "lentil-rice",
    ["lunch"],
    [
      ["green-lentils", "protein", 60, 100, 160],
      ["white-rice", "carb", 40, 80, 150],
      ["carrot", "fixed", 50, 100, 150],
      ["rapeseed-oil", "fat", 5, 10, 20],
    ],
  ),
  recipe(
    "salmon-rice",
    ["lunch"],
    [
      ["farmed-salmon", "protein", 100, 150, 200],
      ["white-rice", "carb", 50, 100, 150],
      ["frozen-mixed-vegetables", "fixed", 100, 150, 200],
    ],
  ),
  recipe(
    "banana-cottage",
    ["snack"],
    [
      ["cottage-cheese", "protein", 100, 150, 250],
      ["banana", "carb", 80, 120, 200],
    ],
  ),
  recipe(
    "apple-quark",
    ["snack"],
    [
      ["quark", "protein", 100, 200, 300],
      ["apple", "carb", 100, 200, 300],
    ],
  ),
  recipe(
    "rye-cottage",
    ["snack"],
    [
      ["rye-bread", "carb", 30, 60, 90],
      ["cottage-cheese", "protein", 50, 100, 200],
    ],
  ),
  recipe("eggs-apple", ["snack"], [["apple", "carb", 100, 200, 300]], [2]),
  recipe(
    "milk-banana",
    ["snack"],
    [
      ["skimmed-milk", "protein", 200, 300, 500],
      ["banana", "carb", 80, 120, 200],
    ],
  ),
];
