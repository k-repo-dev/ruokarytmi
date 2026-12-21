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

/** Shopping-list sections, in store order (L4). */
export const STORE_SECTIONS = [
  "produce",
  "dairyEggs",
  "meatFish",
  "breadDry",
  "frozen",
  "other",
] as const;
export type StoreSection = (typeof STORE_SECTIONS)[number];

export interface Names {
  fi: string;
  sv: string;
  en: string;
}

/**
 * An ingredient recipes may use (F4, F7, F8, L3, L4), pointing to one Fineli food.
 *
 * - `staple`: usually at home; goes to the pantry box, not the shopping list (L3).
 * - `cookedFactor`: cooked weight per gram dry, for rice, pasta, lentils and similar.
 * - `allowPeeled`: why a peeled or shelled Fineli entry is right here (F7b).
 * - `allowDish`: why a Fineli DISH entry is right here, e.g. bread bought ready-made.
 * - `energyNote`: why a gap over ±2% to Fineli's own energy is acceptable.
 */
export interface Ingredient {
  key: string;
  fineliId: number;
  names: Names;
  section: StoreSection;
  staple: boolean;
  allergens: Allergen[];
  vegan: boolean;
  vegetarian: boolean;
  piece?: { grams: number; names: Names };
  cookedFactor?: number;
  allowPeeled?: string;
  allowDish?: string;
  energyNote?: string;
}

const text = z.string().trim().min(1);
const NamesSchema = z.object({ fi: text, sv: text, en: text });

const IngredientSchema = z.object({
  key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "key must be kebab-case"),
  fineliId: z.number().int().positive(),
  names: NamesSchema,
  section: z.enum(STORE_SECTIONS),
  staple: z.boolean(),
  allergens: z
    .array(z.enum(ALLERGENS))
    .refine((a) => new Set(a).size === a.length, "allergens must not repeat"),
  vegan: z.boolean(),
  vegetarian: z.boolean(),
  piece: z.object({ grams: z.number().positive(), names: NamesSchema }).exactOptional(),
  cookedFactor: z.number().min(1).max(4).exactOptional(),
  allowPeeled: text.exactOptional(),
  allowDish: text.exactOptional(),
  energyNote: text.exactOptional(),
});

/** Validates `data/ingredients.json`: field shapes and unique keys. */
export const IngredientCatalogSchema: z.ZodType<Ingredient[]> = z
  .array(IngredientSchema)
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    items.forEach((item, i) => {
      if (seen.has(item.key)) {
        ctx.addIssue({ code: "custom", path: [i, "key"], message: `duplicate key ${item.key}` });
      }
      seen.add(item.key);
    });
  });
