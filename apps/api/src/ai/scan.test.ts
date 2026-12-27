import { ALLERGENS, type Allergen, type Diet, recipeTags } from "@ruokarytmi/core";
import { catalog, loadRecipeLibrary, nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { scanForAllergens, scanForExclusions } from "./scan";

const LANGS = ["fi", "sv", "en"] as const;
type Lang = (typeof LANGS)[number];

describe("scanForAllergens", () => {
  test.each<[Lang, string, Allergen[]]>([
    ["en", "Sprinkle with peanuts.", ["peanuts"]],
    ["fi", "Ripottele päälle maapähkinöitä.", ["peanuts"]],
    ["sv", "Strö över jordnötter.", ["peanuts"]],
    ["en", "WALNUTS", ["nuts"]],
    ["fi", "Lisää pinnalle mantelilastuja ja kananmunaa", ["eggs", "nuts"]],
    ["sv", "Vispa äggen med lättmjölken", ["eggs", "milk"]],
    ["fi", "Kuumenna voi pannulla.", ["milk"]],
    ["sv", "Riv osten och tillsätt grädden", ["milk"]],
    ["en", "Serve with bread,butter and jam", ["gluten", "milk"]],
    ["en", "Add coconut milk and milk", ["milk"]],
    ["fi", "Valmista kermainen kastike", ["milk"]],
    ["fi", "Käytä maidotonta juomaa ja gluteenitonta tomaattipastaa", ["gluten", "milk"]],
    ["en", "Use gluten-free pasta", ["gluten"]],
    ["en", "Pour in a dairy-free drink", ["milk"]],
    ["sv", "Använd glutenfri pasta", ["gluten"]],
    ["sv", "Använd en mjölkfri dryck", ["milk"]],
  ])("%s: %s → %j", (lang, text, found) => {
    expect(scanForAllergens(text, [...ALLERGENS], lang)).toEqual(found);
  });

  test.each<[Lang, string]>([
    ["en", "Simmer the buckwheat in coconut milk for 10 minutes, until creamy."],
    ["en", "Season with nutmeg and add the eggplant and butternut squash."],
    ["fi", "Annoksen voi tarjota heti. Lisää kookosmaito ja muskottipähkinä."],
    ["fi", "Ota mukana olevat tomaatit ja ruiskuta pinnalle öljyä."],
    ["sv", "Lägg i kokosmjölken och bovetet och rosta fröna. Smörj formen och grädda."],
    ["sv", "Fråga om temperaturen och räkna till tio."],
  ])("no false alarm, %s: %s", (lang, text) => {
    expect(scanForAllergens(text, [...ALLERGENS], lang)).toEqual([]);
  });

  test("reports only the allergens asked for", () => {
    expect(scanForAllergens("Peanuts and milk", ["milk"], "en")).toEqual(["milk"]);
  });

  test("reads letters written with combining marks", () => {
    expect(scanForAllergens("Vispa äggen".normalize("NFD"), ["eggs"], "sv")).toEqual(["eggs"]);
  });
});

describe("scanForExclusions", () => {
  const found = (text: string, diet: Diet, lang: Lang = "en") =>
    scanForExclusions(text, { allergens: [], diet }, lang);

  test("a diet excludes what it forbids: chicken, fish, milk, eggs and honey", () => {
    const text = "Fry the chicken and tuna, then add milk, eggs and honey";
    expect(found(text, "omnivore")).toEqual([]);
    expect(found(text, "vegetarian")).toEqual(["meat", "fish"]);
    expect(found(text, "vegan")).toEqual(["meat", "fish", "milk", "eggs", "honey"]);
  });

  test("a free-from claim counts as naming the food", () => {
    expect(found("Använd köttfri färs", "vegetarian", "sv")).toEqual(["meat"]);
  });

  test("chickpeas are not chicken, in any language", () => {
    expect(found("Rinse the chickpeas", "vegan")).toEqual([]);
    expect(found("Huuhtele kikherneet", "vegan", "fi")).toEqual([]);
    expect(found("Skölj kikärtorna", "vegan", "sv")).toEqual([]);
  });
});

describe("the word list against our own data", () => {
  test.each(LANGS)("%s: every catalog name gives the allergens it is tagged with", (lang) => {
    const missed = catalog.flatMap((ing) =>
      ing.allergens
        .filter((a) => scanForAllergens(ing.names[lang], [a], lang).length === 0)
        .map((a) => `${ing.names[lang]}: ${a}`),
    );
    expect(missed).toEqual([]);
  });

  test.each(LANGS)("%s: every catalog name a diet forbids is found", (lang) => {
    const missed = (["vegetarian", "vegan"] as const).flatMap((diet) =>
      catalog
        .filter((ing) => !ing[diet])
        .filter((ing) => found(ing.names[lang], diet, lang).length === 0)
        .map((ing) => `${ing.names[lang]}: ${diet}`),
    );
    expect(missed).toEqual([]);
  });

  test.each(LANGS)("%s: no library recipe gives a false alarm", (lang) => {
    const alarms = loadRecipeLibrary().flatMap((r) => {
      const tags = recipeTags(r, nutritionLookup);
      const diet = tags.vegan ? "vegan" : tags.vegetarian ? "vegetarian" : "omnivore";
      const allergens = ALLERGENS.filter((a) => !tags.allergens.includes(a));
      const text = [r.names[lang], ...r.steps[lang]].join("\n");
      return scanForExclusions(text, { allergens, diet }, lang).map((g) => `${r.id}: ${g}`);
    });
    expect(alarms).toEqual([]);
  });
});

function found(text: string, diet: Diet, lang: Lang) {
  return scanForExclusions(text, { allergens: [], diet }, lang);
}
