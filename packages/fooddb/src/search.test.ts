import { describe, expect, test } from "vitest";
import { foldForSearch, sentenceCase } from "./search";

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
