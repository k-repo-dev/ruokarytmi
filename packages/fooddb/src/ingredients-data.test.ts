import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { FoodsFileSchema } from "./food";
import { IngredientCatalogSchema } from "./ingredient";
import { lintCatalog, renderReview } from "./ingredient-lint";
import { loadRecipeLibrary } from "./recipe-library";

const pkg = join(import.meta.dirname, "..");
const read = (path: string) => JSON.parse(readFileSync(join(pkg, path), "utf8")) as unknown;
const catalog = IngredientCatalogSchema.parse(read("data/ingredients.json"));
const { foods } = FoodsFileSchema.parse(read("data/foods.json"));
const fineliKcal = read("test/fixtures/fineli-energy-20.0.json") as Record<string, number>;

test("data/ingredients.json has the 26 starter and 35 library ingredients", () => {
  expect(catalog).toHaveLength(61);
});

test("every library recipe uses an ingredient in a role the catalog's fits", () => {
  const roles = new Map(catalog.map((i) => [i.key, i.role]));
  for (const recipe of loadRecipeLibrary()) {
    for (const ing of recipe.ingredients) {
      const role = roles.get(ing.key);
      expect(role === "toTaste", `${recipe.id}: ${ing.key}`).toBe(ing.role === "toTaste");
      expect(role === "pieces", `${recipe.id}: ${ing.key}`).toBe("pieces" in ing);
    }
  }
});

test("data/ingredients.json passes the lint", () => {
  expect(lintCatalog(catalog, foods, fineliKcal)).toEqual([]);
});

test("ingredients-review.md is up to date (run `pnpm --dir packages/fooddb ingredients:review`)", () => {
  const committed = readFileSync(join(pkg, "ingredients-review.md"), "utf8");
  expect(committed).toBe(renderReview(catalog, foods));
});
