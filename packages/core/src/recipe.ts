import { z } from "zod";

/** The 14 allergens the EU requires to be declared (Regulation (EU) No 1169/2011, Annex II). */
export const ALLERGENS = [
  "gluten",
  "crustaceans",
  "eggs",
  "fish",
  "peanuts",
  "soy",
  "milk",
  "nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

/** Allergen and diet tags of an ingredient or a recipe (F8, R1). */
export interface IngredientTags {
  allergens: Allergen[];
  vegan: boolean;
  vegetarian: boolean;
}

export interface Langs<T = string> {
  fi: T;
  sv: T;
  en: T;
}

export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

export const ROLES = ["protein", "carb", "fat", "fixed"] as const;
export type Role = (typeof ROLES)[number];

/**
 * One line of a recipe template (P1). Grams are edible, raw or dry grams.
 * - ranged: an LP variable between `minG` and `maxG`; the role is a label.
 * - pieces: a whole number of pieces, one of the options, e.g. eggs `[2, 3]`.
 * - toTaste: no amount and no nutrition, e.g. salt (F12).
 */
export type RecipeIngredient =
  | { key: string; role: Role; minG: number; baseG: number; maxG: number }
  | { key: string; role: "fixed"; pieces: number[] }
  | { key: string; role: "toTaste" };

export interface Recipe {
  id: string;
  slots: MealSlot[];
  names: Langs;
  steps: Langs<string[]>;
  reviewed: Langs<boolean>;
  ingredients: RecipeIngredient[];
  source: "library" | "generated";
  /** A photo's path; none yet, so the app shows a per-slot placeholder. */
  image?: string;
}

/** Nutrition per edible gram and tags of a catalog ingredient; `ediblePct` is 0–100. */
export type NutritionLookup = (key: string) => {
  kcalPerG: number;
  proteinPerG: number;
  fatPerG: number;
  carbPerG: number;
  tags: IngredientTags;
  ediblePct: number;
  pieceGrams?: number;
};

export const isRanged = (i: RecipeIngredient): i is Extract<RecipeIngredient, { minG: number }> =>
  "minG" in i;

const text = z.string().trim().min(1);
const langs = <T extends z.ZodType>(t: T) => z.object({ fi: t, sv: t, en: t });
const grams = z.number().nonnegative();

const RecipeIngredientSchema = z.union([
  z
    .strictObject({
      key: text,
      role: z.enum(ROLES),
      minG: grams,
      baseG: grams,
      maxG: grams,
    })
    .refine((i) => i.minG <= i.baseG && i.baseG <= i.maxG, "recipe.range.order"),
  z.strictObject({
    key: text,
    role: z.literal("fixed"),
    pieces: z.array(z.number().int().positive()).min(1),
  }),
  z.strictObject({ key: text, role: z.literal("toTaste") }),
]);

/**
 * Validates a recipe template: field shapes, `minG ≤ baseG ≤ maxG`, unique ingredient keys, and
 * at least one ranged protein or carb ingredient for the day LP to scale (P1).
 */
export const RecipeSchema: z.ZodType<Recipe> = z
  .strictObject({
    id: text,
    slots: z.array(z.enum(MEAL_SLOTS)).min(1),
    names: langs(text),
    steps: langs(z.array(text).min(1)),
    reviewed: langs(z.boolean()),
    ingredients: z.array(RecipeIngredientSchema).min(1),
    source: z.enum(["library", "generated"]),
    image: text.exactOptional(),
  })
  .superRefine((r, ctx) => {
    const keys = r.ingredients.map((i) => i.key);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({ code: "custom", path: ["ingredients"], message: "recipe.key.duplicate" });
    }
    const scalable = r.ingredients.some(
      (i) => isRanged(i) && (i.role === "protein" || i.role === "carb"),
    );
    if (!scalable) {
      ctx.addIssue({ code: "custom", path: ["ingredients"], message: "recipe.scalable.missing" });
    }
  });

/** The recipe's ingredient keys that `known` doesn't have, e.g. keys missing from the catalog. */
export function unknownKeys(recipe: Recipe, known: (key: string) => boolean): string[] {
  return recipe.ingredients.map((i) => i.key).filter((k) => !known(k));
}

/**
 * A recipe's tags (R1): every allergen of every ingredient, to-taste ones included, in
 * `ALLERGENS` order; vegan or vegetarian only if every ingredient is.
 */
export function recipeTags(recipe: Recipe, lookup: NutritionLookup): IngredientTags {
  const tags = recipe.ingredients.map((i) => lookup(i.key).tags);
  const present = new Set(tags.flatMap((t) => t.allergens));
  return {
    allergens: ALLERGENS.filter((a) => present.has(a)),
    vegan: tags.every((t) => t.vegan),
    vegetarian: tags.every((t) => t.vegetarian),
  };
}
