import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, test } from "vitest";
import type { Food } from "./food";
import { webFoods, WEB_FOODS_MAX_BYTES } from "./foods-web";
import { serializeFoods } from "./fineli/import";
import {
  catalogLookup,
  catalog as shippedCatalog,
  foods as shippedFoods,
  nutritionLookup,
} from "./index";
import { createCatalogLookup } from "./lookup";
import { catalog, foods, lookup } from "./test-data";

const pkg = join(import.meta.dirname, "..");
const webPath = join(pkg, "data/foods-web.json");

describe("webFoods", () => {
  const food = (id: number): Food => ({
    id,
    names: { fi: "x", sv: "x", en: "x" },
    type: "FOOD",
    ediblePct: 100,
    process: "RAW",
    per100g: null,
    measures: [],
    specdiet: [],
  });

  test("keeps only the foods the catalog maps to, sorted by id, and the release", () => {
    const [first] = catalog;
    if (!first) throw new Error("empty catalog");
    const out = webFoods({ release: "20.0", foods: [food(99999), food(first.fineliId), food(1)] }, [
      { ...first, fineliId: first.fineliId },
      { ...first, key: "one", fineliId: 1 },
    ]);
    expect(out.release).toBe("20.0");
    expect(out.foods.map((f) => f.id)).toEqual([1, first.fineliId].sort((a, b) => a - b));
  });
});

describe("data/foods-web.json (the browser's food data)", () => {
  test("is up to date (run `pnpm --dir packages/fooddb foods:web`)", () => {
    const { release } = JSON.parse(readFileSync(join(pkg, "data/foods.json"), "utf8")) as {
      release: string;
    };
    const expected = serializeFoods(webFoods({ release, foods }, catalog));
    expect(readFileSync(webPath, "utf8")).toBe(expected);
  });

  test(`stays under ${String(WEB_FOODS_MAX_BYTES / 1000)} KB`, () => {
    expect(statSync(webPath).size).toBeLessThan(WEB_FOODS_MAX_BYTES);
  });

  test("every catalog key resolves to the same values as with the full Fineli data", () => {
    const full = createCatalogLookup(catalog, foods);
    expect(shippedCatalog).toEqual(catalog);
    expect(shippedFoods.length).toBe(new Set(catalog.map((i) => i.fineliId)).size);
    for (const { key } of catalog) {
      expect(nutritionLookup(key)).toEqual(lookup(key));
      expect(catalogLookup(key)).toEqual(full(key));
    }
  });

  test("no module the browser can import reads the whole foods.json", () => {
    const shipped = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === "cli" ? [] : shipped(path);
        return /\.test\.ts$|test-data\.ts$/.test(name) || !name.endsWith(".ts") ? [] : [path];
      });
    const offenders = shipped(join(pkg, "src")).filter((p) =>
      /["'/]foods\.json["']/.test(readFileSync(p, "utf8")),
    );
    expect(offenders.map((p) => relative(pkg, p))).toEqual([]);
  });
});
