import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { FoodsFileSchema } from "./food";

const pkg = join(import.meta.dirname, "..");
const file = FoodsFileSchema.parse(
  JSON.parse(readFileSync(join(pkg, "data/foods.json"), "utf8")) as unknown,
);
const fineliKcal = JSON.parse(
  readFileSync(join(pkg, `test/fixtures/fineli-energy-${file.release}.json`), "utf8"),
) as Record<string, number>;

describe(`data/foods.json (Fineli ${file.release})`, () => {
  test("has every food of the release", () => {
    expect(file.foods).toHaveLength(4238);
  });

  test("has no negative value", () => {
    for (const f of file.foods) {
      for (const v of Object.values(f.per100g ?? {})) expect(v).toBeGreaterThanOrEqual(0);
      for (const m of f.measures) expect(m.grams).toBeGreaterThan(0);
    }
  });

  test("protein + fat + carbs + fibre + alcohol ≤ 100.5 g per 100 g, except Fineli's own outliers", () => {
    // Fineli's published values add up to more than 100 g for these foods (checked against the
    // release 20.0 CSV in #6); any other food over the limit fails.
    const fineliOutliers = new Set([
      29812, // CRISPBREAD, WHEAT, 7% FIBRE: 105.72 g
      43, // RYE MALT: 105.16 g
      32642, // MEAL REPLACEMENT, SOUP POWDER, POTATO AND LEEK, ALLEVO: 104.5 g
      598, // BUTTER OIL 100%, MILKFAT: 100.62 g
    ]);
    for (const f of file.foods) {
      const n = f.per100g;
      if (!n || fineliOutliers.has(f.id)) continue;
      expect(
        n.proteinG + n.fatG + n.carbG + n.fibreG + n.alcoholG,
        `food ${String(f.id)}`,
      ).toBeLessThanOrEqual(100.5);
    }
  });

  test("every food has three non-empty names", () => {
    for (const f of file.foods) {
      expect([f.names.fi, f.names.sv, f.names.en].every((n) => n.trim() !== "")).toBe(true);
    }
  });

  test("over 20 kcal, the EU-factor kcal is within ±2% of Fineli's energy for ≥ 95% of foods", () => {
    let total = 0;
    let within = 0;
    for (const f of file.foods) {
      const ref = fineliKcal[String(f.id)];
      if (!f.per100g || ref === undefined || ref <= 20) continue;
      total++;
      if (Math.abs(f.per100g.kcal - ref) <= 0.02 * ref) within++;
    }
    expect(total).toBeGreaterThan(4000);
    expect(within / total).toBeGreaterThanOrEqual(0.95);
  });
});
