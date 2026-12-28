import { FoodsFileSchema } from "./food";
import webFoodsJson from "../data/foods-web.json" with { type: "json" };
import ingredientsJson from "../data/ingredients.json" with { type: "json" };
import { IngredientCatalogSchema } from "./ingredient";
import { createCatalogLookup, createNutritionLookup } from "./lookup";

export const PACKAGE_NAME = "@ruokarytmi/fooddb";

export type { Food, FoodsFile, Nutrients } from "./food";
export type { Ingredient, Names } from "./ingredient";
export { fitsExclusions, STORE_SECTIONS, type StoreSection } from "./ingredient";
export { createCatalogLookup, createNutritionLookup } from "./lookup";
export { loadRecipeLibrary } from "./recipe-library";
export { kcalRangeProblems } from "./recipe-lint";

/** The ingredient catalog (#8). */
export const catalog = IngredientCatalogSchema.parse(ingredientsJson);

/** The Fineli foods the catalog maps to (`data/foods-web.json`), not the whole release. */
export const { release, foods } = FoodsFileSchema.parse(webFoodsJson);

/** Nutrients per edible gram, tags, edible share and piece weight per catalog key. */
export const nutritionLookup = createNutritionLookup(catalog, foods);

/** Store section, staple flag, edible share and piece weight per catalog key. */
export const catalogLookup = createCatalogLookup(catalog, foods);
