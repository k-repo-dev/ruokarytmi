import { describe, expect, test } from "vitest";
import { type Food, FoodsFileSchema } from "./food";

const potato: Food = {
  id: 28913,
  names: { fi: "PERUNA", sv: "POTATIS", en: "POTATO" },
  type: "FOOD",
  ediblePct: 85,
  process: "RAW",
  per100g: {
    kcal: 80,
    proteinG: 2,
    fatG: 0.1,
    carbG: 16,
    fibreG: 1.5,
    sugarG: 0.5,
    saltG: 0,
    alcoholG: 0,
  },
  measures: [{ unit: "KPL_M", grams: 80 }],
  specdiet: ["GLUTFREE"],
};

describe("FoodsFileSchema", () => {
  test("accepts a food with nutrients and one without (F12)", () => {
    const file = { release: "20.0", foods: [potato, { ...potato, id: 11184, per100g: null }] };
    expect(FoodsFileSchema.safeParse(file).success).toBe(true);
  });

  test.each([
    ["an empty name", { ...potato, names: { ...potato.names, sv: "" } }],
    ["a negative nutrient", { ...potato, per100g: { ...potato.per100g, fatG: -0.1 } }],
    ["an edible share over 100", { ...potato, ediblePct: 101 }],
    ["an unknown type", { ...potato, type: "DRINK" }],
  ])("rejects %s", (_, food) => {
    expect(FoodsFileSchema.safeParse({ release: "20.0", foods: [food] }).success).toBe(false);
  });
});
