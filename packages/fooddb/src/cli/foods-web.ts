import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { FoodsFileSchema } from "../food";
import { webFoods } from "../foods-web";
import { serializeFoods } from "../fineli/import";
import { IngredientCatalogSchema } from "../ingredient";

const pkg = resolve(import.meta.dirname, "../..");
const read = (path: string) => JSON.parse(readFileSync(resolve(pkg, path), "utf8")) as unknown;
const catalog = IngredientCatalogSchema.parse(read("data/ingredients.json"));
const file = FoodsFileSchema.parse(read("data/foods.json"));

const out = resolve(pkg, "data/foods-web.json");
writeFileSync(out, serializeFoods(webFoods(file, catalog)));
console.log(`web foods → ${out}`);
