import { type Exclusions, mulberry32 } from "@ruokarytmi/core";
import { catalog, fitsExclusions } from "@ruokarytmi/fooddb";
import { expect, test } from "vitest";
import { MIN_PROTEINS, offeredIngredients } from "./ingredients";

const all: Exclusions = { allergens: [], diet: "omnivore" };
const byKey = new Map(catalog.map((i) => [i.key, i]));
const roles = (keys: string[], role: string) => keys.filter((k) => byKey.get(k)?.role === role);
const proteins = roles([...byKey.keys()], "protein");

test("the same seed offers the same ingredients, another seed or a second request others", () => {
  const rng = mulberry32(1);
  const first = offeredIngredients(catalog, all, new Set(), rng);
  const second = offeredIngredients(catalog, all, new Set(), rng);
  expect(offeredIngredients(catalog, all, new Set(), mulberry32(1))).toEqual(first);
  expect(second).not.toEqual(first);
  expect(offeredIngredients(catalog, all, new Set(), mulberry32(2))).not.toEqual(first);
  expect(new Set(first).size).toBe(first.length);
  expect(first.length).toBeLessThan(catalog.length / 2);
});

test("only ingredients that fit the exclusions are offered, with proteins and carbs among them", () => {
  const exclusions: Exclusions = { allergens: ["soy", "gluten"], diet: "vegan" };
  for (let seed = 0; seed < 50; seed++) {
    const keys = offeredIngredients(catalog, exclusions, new Set(), mulberry32(seed));
    for (const key of keys) {
      const ing = byKey.get(key);
      expect(ing && fitsExclusions(ing, exclusions)).toBe(true);
    }
    expect(roles(keys, "protein").length).toBeGreaterThan(0);
    expect(roles(keys, "carb").length).toBeGreaterThan(0);
  }
});

test("planned proteins are left out while enough others remain", () => {
  const planned = new Set(proteins.slice(0, proteins.length - MIN_PROTEINS));
  for (let seed = 0; seed < 50; seed++) {
    const keys = offeredIngredients(catalog, all, planned, mulberry32(seed));
    expect(roles(keys, "protein").sort()).toEqual(proteins.slice(-MIN_PROTEINS).sort());
  }
});

test("with too few others, planned proteins are offered again", () => {
  const planned = new Set(proteins.slice(0, proteins.length - MIN_PROTEINS + 1));
  const keys = offeredIngredients(catalog, all, planned, mulberry32(1));
  expect(roles(keys, "protein")).toHaveLength(5);
});
