import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { FoodsFileSchema } from "./food";
import { type SearchLang, createFoodIndex, sentenceCase } from "./search";

const file = FoodsFileSchema.parse(
  JSON.parse(readFileSync(join(import.meta.dirname, "../data/foods.json"), "utf8")) as unknown,
);
const index = createFoodIndex(file.foods);
const names = (q: string, lang: SearchLang) =>
  index.search(q, lang, { limit: 5 }).map((f) => sentenceCase(f.names[lang]));

describe(`search on foods.json (Fineli ${file.release})`, () => {
  test('fi prefix "kana": chicken first, then hen\'s eggs', () => {
    expect(names("kana", "fi")).toEqual([
      "Kana",
      "Kananmuna, kuoreton",
      "Kananmuna, keitetty",
      "Kananmuna, paistettu",
      "Kana, keitetty, suolaa",
    ]);
  });

  test('sv word "havre": oat flakes first', () => {
    expect(names("havre", "sv")[0]).toBe("Havreflingor");
    expect(names("havre", "sv")).toContain("Kli, havrekli");
  });

  test('en word "oat": oat bran first', () => {
    expect(names("oat", "en")[0]).toBe("Oat bran");
    expect(names("oat", "en")).toContain("Pulled oats");
  });

  test('folded "paaryna" finds pears, keeping ä in the name', () => {
    expect(names("paaryna", "fi")[0]).toBe("Päärynä, kuorittu");
  });

  test("no match and an empty query give no results", () => {
    expect(index.search("zzqx", "fi")).toEqual([]);
    expect(index.search("", "en")).toEqual([]);
  });

  test("(ARC) foods are never returned", () => {
    const arc = file.foods.filter((f) => f.names.fi.startsWith("(ARC)"));
    expect(arc).toHaveLength(76);
    for (const f of arc) {
      const hits = index.search(f.names.en.replace("(ARC)", ""), "en", { limit: 1000 });
      expect(hits.map((h) => h.id)).not.toContain(f.id);
    }
  });

  test("ingredientsOnly returns only FOOD items", () => {
    const hits = index.search("a", "fi", { limit: 1000, ingredientsOnly: true });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((f) => f.type === "FOOD")).toBe(true);
  });

  test("1,000 random queries in under 1 s", () => {
    // Seeded (mulberry32), so every run uses the same queries.
    let seed = 7;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const langs: SearchLang[] = ["fi", "sv", "en"];
    const queries = Array.from({ length: 1000 }, () => {
      const food = file.foods[Math.floor(random() * file.foods.length)];
      const lang = langs[Math.floor(random() * 3)] ?? "fi";
      const name = (food?.names[lang] ?? "").toLowerCase();
      const len = 1 + Math.floor(random() * 6);
      const start = Math.floor(random() * Math.max(1, name.length - len));
      return { q: name.slice(start, start + len), lang };
    });
    const t0 = performance.now();
    for (const { q, lang } of queries) index.search(q, lang);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
