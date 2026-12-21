import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { FoodsFileSchema } from "../food";
import { IngredientCatalogSchema } from "../ingredient";
import { renderReview } from "../ingredient-lint";

const pkg = resolve(import.meta.dirname, "../..");
const read = (path: string) => JSON.parse(readFileSync(resolve(pkg, path), "utf8")) as unknown;
const catalog = IngredientCatalogSchema.parse(read("data/ingredients.json"));
const { foods } = FoodsFileSchema.parse(read("data/foods.json"));

const out = resolve(pkg, "ingredients-review.md");
writeFileSync(out, renderReview(catalog, foods));
console.log(`review report → ${out}`);
