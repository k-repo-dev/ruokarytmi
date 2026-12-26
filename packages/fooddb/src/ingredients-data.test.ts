import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { FoodsFileSchema } from "./food";
import { IngredientCatalogSchema } from "./ingredient";
import { lintCatalog, renderReview } from "./ingredient-lint";

const pkg = join(import.meta.dirname, "..");
const read = (path: string) => JSON.parse(readFileSync(join(pkg, path), "utf8")) as unknown;
const catalog = IngredientCatalogSchema.parse(read("data/ingredients.json"));
const { foods } = FoodsFileSchema.parse(read("data/foods.json"));
const fineliKcal = read("test/fixtures/fineli-energy-20.0.json") as Record<string, number>;

test("data/ingredients.json has the 26 starter and 29 library ingredients", () => {
  expect(catalog).toHaveLength(55);
});

test("data/ingredients.json passes the lint", () => {
  expect(lintCatalog(catalog, foods, fineliKcal)).toEqual([]);
});

test("ingredients-review.md is up to date (run `pnpm --dir packages/fooddb ingredients:review`)", () => {
  const committed = readFileSync(join(pkg, "ingredients-review.md"), "utf8");
  expect(committed).toBe(renderReview(catalog, foods));
});
