import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { importFineli, serializeFoods } from "./import";

const FIXTURE = join(import.meta.dirname, "../../test/fixtures/fineli-mini");
const read = (name: string) => readFileSync(join(FIXTURE, name));

describe("importFineli on the fineli-mini fixture", () => {
  const file = importFineli(read);
  const food = (id: number) => {
    const f = file.foods.find((x) => x.id === id);
    if (!f) throw new Error(`food ${String(id)} missing`);
    return f;
  };

  test("reads the release from descript.txt and sorts the 8 foods by id", () => {
    expect(file.release).toBe("20.0");
    expect(file.foods.map((f) => f.id)).toEqual([1, 2, 343, 8513, 11184, 28913, 28934, 29160]);
  });

  test("decodes Windows-1252 names in all three languages", () => {
    expect(food(2).names).toEqual({
      fi: "FRUKTOOSI, HEDELMÄSOKERI",
      sv: "FRUKTSOCKER, FRUKTOS",
      en: "FRUCTOSE",
    });
    expect(food(8513).names.sv).toBe("ÄGG, KOKT");
  });

  test("keeps type, process and the edible share", () => {
    expect(food(8513)).toMatchObject({ type: "DISH", process: "BOIL", ediblePct: 100 });
    expect(food(28913).ediblePct).toBe(85);
    expect(food(28934).ediblePct).toBe(67);
    expect(food(29160).ediblePct).toBe(88);
  });

  test("a food with no nutrient rows gets per100g null (F12)", () => {
    expect(food(11184).names.en).toBe("CINNAMON");
    expect(food(11184).per100g).toBeNull();
  });

  test("sugar: 99.9 g available carbs → 399.6 kcal by the EU factors", () => {
    expect(food(1).per100g).toMatchObject({ carbG: 99.9, kcal: 399.6, fatG: 0 });
  });

  test("an empty value counts as 0 and does not drop the food", () => {
    expect(food(343).per100g).not.toBeNull();
  });

  test("salt is NACL mg / 1000, rounded to 2 decimals", () => {
    const salt = food(343).per100g?.saltG ?? -1;
    expect(salt).toBeGreaterThan(0);
    expect(Math.round(salt * 100)).toBe(salt * 100);
  });

  test("measures are sorted by unit, diet flags alphabetically", () => {
    expect(food(29160).measures).toEqual([
      { unit: "KPL_M", grams: 60 },
      { unit: "PORTL", grams: 180 },
      { unit: "PORTM", grams: 60 },
      { unit: "PORTS", grams: 30 },
    ]);
    expect(food(29160).specdiet).toEqual([
      "GLUTFREE",
      "LACOVEGE",
      "MILKFREE",
      "NAGLUFRE",
      "SALTFREE",
      "SOYAFREE",
      "UNSWEET",
    ]);
  });
});

test("importing the fixture twice gives byte-identical output", () => {
  expect(serializeFoods(importFineli(read))).toBe(serializeFoods(importFineli(read)));
});
