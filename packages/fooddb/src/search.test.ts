import { describe, expect, test } from "vitest";
import type { Food } from "./food";
import { createFoodIndex, foldForSearch, sentenceCase } from "./search";

describe("sentenceCase", () => {
  test.each([
    ["OATS, ROLLED, OAT FLAKES", "Oats, rolled, oat flakes"],
    ["FRUKTOOSI, HEDELMÄSOKERI", "Fruktoosi, hedelmäsokeri"],
    ["ÄGG, KOKT", "Ägg, kokt"],
    // names in brackets
    [
      "ROOT VEGETABLE SOUP, PUREED, COOKING CREAM (VEG. FAT)",
      "Root vegetable soup, pureed, cooking cream (veg. fat)",
    ],
    ["(ARC)BLENDED SPREAD 80%", "(ARC)blended spread 80%"],
    // abbreviations, units and brands from the keep list
    ["PIIMÄ, RASVATON, D-VIT 1 UG", "Piimä, rasvaton, D-VIT 1 µg"],
    ["MAITO, RASVATON, D-VITAMIINIA 1UG", "Maito, rasvaton, D-vitamiinia 1µg"],
    ["TÄYSMEHU, APPELSIINITÄYSMEHU, C-VITAMIINIA", "Täysmehu, appelsiinitäysmehu, C-vitamiinia"],
    ["JOGURTTI, MAUSTETTU, A+, RASVAA 2 %, VL", "Jogurtti, maustettu, A+, rasvaa 2 %, VL"],
    ["MURO, KELLOGG'S SPECIAL K CLASSIC", "Muro, kellogg's special K classic"],
    ["LEIKKELE, HK", "Leikkele, HK"],
    // lower-case units and Finnish "n." stay lower case
    ["SMETANA, RASVAA N. 40 %", "Smetana, rasvaa n. 40 %"],
    ["BACON, FILÉ, FETT 18 G", "Bacon, filé, fett 18 g"],
  ])("%j → %j", (name, expected) => {
    expect(sentenceCase(name)).toBe(expected);
  });

  test("a keep-list token inside a word is lower-cased", () => {
    expect(sentenceCase("HKAKKU, DVD")).toBe("Hkakku, dvd");
  });
});

describe("foldForSearch", () => {
  test.each([
    ["Päärynä", "paaryna"],
    ["ÖLJY", "oljy"],
    ["Åkerbär", "akerbar"],
    ["PURÉED", "pureed"],
    ["oat", "oat"],
  ])("%j → %j", (text, expected) => {
    expect(foldForSearch(text)).toBe(expected);
  });
});

describe("createFoodIndex", () => {
  const food = (id: number, fi: string, type: Food["type"] = "FOOD"): Food => ({
    id,
    names: { fi, sv: `SV ${fi}`, en: `EN ${fi}` },
    type,
    ediblePct: 100,
    process: "RAW",
    per100g: null,
    measures: [],
    specdiet: [],
  });
  const index = createFoodIndex([
    food(1, "MAITO, KEVYT"),
    food(2, "KAURAMAITO"),
    food(3, "MAITO"),
    food(4, "VOI, MAITORASVA"),
    food(5, "(ARC) MAITO, VANHA"),
    food(6, "MAITOKAHVI", "DISH"),
    food(7, "PÄÄRYNÄ"),
    food(8, "MAITO, RASVATON"),
  ]);
  const ids = (foods: Food[]) => foods.map((f) => f.id);

  test("word-start matches first, then shorter name, then lower id; (ARC) left out", () => {
    expect(ids(index.search("maito", "fi"))).toEqual([3, 6, 1, 4, 8, 2]);
  });

  test("ties on rank and length go to the lower id", () => {
    const tie = createFoodIndex([food(20, "OMENA, B"), food(10, "OMENA, A")]);
    expect(ids(tie.search("omena", "fi"))).toEqual([10, 20]);
  });

  test("searches the chosen language only", () => {
    const milk = createFoodIndex([
      { ...food(1, "MAITO"), names: { fi: "MAITO", sv: "MJÖLK", en: "MILK" } },
    ]);
    expect(ids(milk.search("mjolk", "sv"))).toEqual([1]);
    expect(ids(milk.search("milk", "en"))).toEqual([1]);
    expect(milk.search("mjolk", "fi")).toEqual([]);
    expect(milk.search("maito", "en")).toEqual([]);
  });

  test("folded input finds names with ä and ö, which keep their letters", () => {
    const [hit] = index.search("paaryna", "fi");
    expect(hit?.names.fi).toBe("PÄÄRYNÄ");
  });

  test("ingredientsOnly leaves out dishes", () => {
    expect(ids(index.search("maito", "fi", { ingredientsOnly: true }))).not.toContain(6);
  });

  test("limit caps the results; the default is 20", () => {
    expect(index.search("maito", "fi", { limit: 2 })).toHaveLength(2);
    const many = createFoodIndex(Array.from({ length: 30 }, (_, i) => food(i + 1, "SUOLA")));
    expect(many.search("suola", "fi")).toHaveLength(20);
  });

  test("an empty or blank query and a query with no match give no results", () => {
    expect(index.search("", "fi")).toEqual([]);
    expect(index.search("   ", "fi")).toEqual([]);
    expect(index.search("xyz", "fi")).toEqual([]);
  });
});
