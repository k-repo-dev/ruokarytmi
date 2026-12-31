import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { FoodsFileSchema } from "./food";
import type { Ingredient } from "./ingredient";
import { lintCatalog, reviewNotes } from "./ingredient-lint";

const pkg = join(import.meta.dirname, "..");
const { foods } = FoodsFileSchema.parse(
  JSON.parse(readFileSync(join(pkg, "data/foods.json"), "utf8")) as unknown,
);
const fineliKcal = JSON.parse(
  readFileSync(join(pkg, "test/fixtures/fineli-energy-20.0.json"), "utf8"),
) as Record<string, number>;

const base: Ingredient = {
  key: "white-rice",
  fineliId: 11521, // RICE, WHITE, LONG-GRAIN, PARBOILED
  names: { fi: "Riisi", sv: "Ris", en: "Rice" },
  section: "breadDry",
  staple: false,
  role: "carb",
  allergens: [],
  vegan: true,
  vegetarian: true,
};
const rules = (ing: Partial<Ingredient>) =>
  lintCatalog([{ ...base, ...ing }], foods, fineliKcal).map((i) => i.rule);
const plain = { vegan: false, vegetarian: false };

describe("lintCatalog", () => {
  test("white rice passes every rule", () => {
    expect(rules({})).toEqual([]);
  });

  test("salty liquorice pastille (34797) fails the energy rule without energyNote", () => {
    const pastille = { fineliId: 34797, ...plain };
    expect(rules(pastille)).toEqual(["energy"]);
    expect(
      rules({ ...pastille, energyNote: "Polyol-sweetened; Fineli uses other factors" }),
    ).toEqual([]);
  });

  test.each(["proteinG", "fatG", "carbG"] as const)(
    "a tiny %s (above 0, below 0.0001 g per gram) fails",
    (macro) => {
      const withMacro = (value: number) => {
        const changed = foods.map((f) =>
          f.id === base.fineliId && f.per100g
            ? { ...f, per100g: { ...f.per100g, [macro]: value } }
            : f,
        );
        return lintCatalog([base], changed, fineliKcal).map((i) => i.rule);
      };
      expect(withMacro(0.0099)).toEqual(["tiny-macro"]);
      expect(withMacro(0.01)).toEqual([]);
      expect(withMacro(0)).toEqual([]);
    },
  );

  test("an unknown Fineli id", () => {
    expect(rules({ fineliId: 999999 })).toEqual(["unknown-food"]);
  });

  test("a DISH needs allowDish (rye bread, 1036)", () => {
    expect(rules({ fineliId: 1036 })).toEqual(["not-food", "cooked"]);
    expect(rules({ fineliId: 1036, allowDish: "Bought ready-made" })).toEqual([]);
  });

  test("raw rule (R10): a cooked Fineli entry fails; allowDish exempts it", () => {
    expect(rules({ fineliId: 395 })).toEqual(["cooked"]); // BEAN, WHITE BEAN, BOILED (BOIL)
    expect(rules({ fineliId: 1036, allowDish: "Bought ready-made" })).toEqual([]); // rye bread, BAK
  });

  test("raw rule: juices (MASH) are not cooked", () => {
    expect(rules({ fineliId: 434 })).toEqual([]); // ORANGE JUICE, UNSWEETENED (MASH)
  });

  test("a food with an inedible part needs nutrientBasis; a fully edible one may not have it", () => {
    const banana = { fineliId: 28934, section: "produce" as const }; // BANANA, WITH SKIN, 67% edible
    expect(rules(banana)).toEqual(["nutrient-basis"]);
    expect(rules({ ...banana, nutrientBasis: "asWeighed" })).toEqual([]);
    expect(rules({ ...banana, nutrientBasis: "edible" })).toEqual([]);
    expect(rules({ nutrientBasis: "edible" })).toEqual(["nutrient-basis"]);
  });

  test("an (ARC) entry is never allowed (501)", () => {
    expect(rules({ fineliId: 501, ...plain })).toContain("archived");
  });

  test("a no-data food (cinnamon, 11184) only as a staple (F12)", () => {
    expect(rules({ fineliId: 11184 })).toEqual(["no-data"]);
    expect(rules({ fineliId: 11184, staple: true })).toEqual([]);
  });

  test.each([
    ["chicken strips WITHOUT SKIN", 11565, plain],
    ["banana WITHOUT SKIN", 11049, {}],
    ["potato KUORITTU", 205, {}],
    ["egg WITHOUT SHELL", 858, { vegan: false }],
  ])("as-bought: %s needs allowPeeled", (_, fineliId, tags) => {
    expect(rules({ fineliId, ...tags })).toEqual(["as-bought"]);
    expect(rules({ fineliId, ...tags, allowPeeled: "Sold this way" })).toEqual([]);
  });

  test("THL cross-check fails only on contradictions", () => {
    expect(rules({ fineliId: 622 })).toEqual(["thl-vegan"]); // quark tagged vegan
    expect(rules({ fineliId: 11565, allowPeeled: "x", vegan: false })).toEqual(["thl-vegetarian"]);
  });

  test("over-tagging an allergen THL flags as absent does not fail", () => {
    expect(rules({ allergens: ["milk", "gluten", "soy", "eggs"] })).toEqual([]); // rice
  });

  test("a food with no THL flags at all (cinnamon, 11184) does not fail the diet tags", () => {
    expect(rules({ fineliId: 11184, staple: true })).toEqual([]); // tagged vegan and vegetarian
  });
});

describe("reviewNotes", () => {
  const notes = (ing: Partial<Ingredient>) =>
    reviewNotes([{ ...base, ...ing }], foods).map((n) => n.message);

  test("an allergen left untagged where THL has no free-of flag", () => {
    expect(notes({ fineliId: 622, ...plain, vegetarian: true })).toEqual([
      "not tagged milk, but THL does not flag MILKFREE",
    ]);
  });

  test("vegan or vegetarian left untagged where THL says so", () => {
    expect(notes(plain)).toEqual([
      "not tagged vegan, but THL flags VEGAN",
      "not tagged vegetarian, but THL flags it vegetarian",
    ]);
  });

  test("an allergen tagged where THL flags it free (oats tagged gluten)", () => {
    expect(notes({ fineliId: 153, allergens: ["gluten"] })).toEqual([
      "tagged gluten, but THL flags GLUTFREE",
    ]);
  });

  test("a diet tag on a food THL gives no flags", () => {
    const diet = notes({ fineliId: 11184, staple: true }).filter((m) => m.includes("diet flags"));
    expect(diet).toEqual([
      "tagged vegan; THL has no diet flags for this food",
      "tagged vegetarian; THL has no diet flags for this food",
    ]);
  });

  test("nothing to review when tags and THL agree", () => {
    expect(notes({})).toEqual([]);
  });
});
