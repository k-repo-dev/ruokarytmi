import {
  ALLERGENS,
  type Allergen,
  type Exclusions,
  type Role,
  ROLES,
  STORE_SECTIONS,
  type StoreSection,
} from "@ruokarytmi/core";
import { z } from "zod";

export { ALLERGENS, type Allergen, STORE_SECTIONS, type StoreSection } from "@ruokarytmi/core";

export interface Names {
  fi: string;
  sv: string;
  en: string;
}

/**
 * An ingredient recipes may use (F4, F7, F8, L3, L4), pointing to one Fineli food.
 *
 * - `staple`: usually at home; goes to the pantry box, not the shopping list (L3).
 * - `role`: its usual role in a recipe, for generated ones (R5): a ranged amount, whole `pieces`
 *   (needs `piece`), or `toTaste`.
 * - `cookedFactor`: cooked weight per gram dry, for rice, pasta, lentils and similar.
 * - `allowPeeled`: why a peeled or shelled Fineli entry is right here (F7b).
 * - `allowDish`: why a Fineli DISH entry is right here, e.g. bread bought ready-made.
 * - `energyNote`: why a gap over ±2% to Fineli's own energy is acceptable.
 * - `nutrientBasis`: for a food with an inedible part, whether Fineli's nutrients are per 100 g
 *   as weighed (with skin, shell or stone) or per 100 g edible. Fineli does both: its banana
 *   with skin is per weighed gram, its potato with skin per edible gram.
 */
export interface Ingredient {
  key: string;
  fineliId: number;
  names: Names;
  section: StoreSection;
  staple: boolean;
  role: Role | "pieces" | "toTaste";
  allergens: Allergen[];
  vegan: boolean;
  vegetarian: boolean;
  piece?: { grams: number; names: Names };
  cookedFactor?: number;
  allowPeeled?: string;
  allowDish?: string;
  energyNote?: string;
  nutrientBasis?: "asWeighed" | "edible";
}

/** Whether the ingredient may be used with these exclusions: no excluded allergen, and the diet fits (D8). */
export function fitsExclusions(ing: Ingredient, { allergens, diet }: Exclusions): boolean {
  return !ing.allergens.some((a) => allergens.includes(a)) && (diet === "omnivore" || ing[diet]);
}

const text = z.string().trim().min(1);
const NamesSchema = z.object({ fi: text, sv: text, en: text });

const IngredientSchema = z.object({
  key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "key must be kebab-case"),
  fineliId: z.number().int().positive(),
  names: NamesSchema,
  section: z.enum(STORE_SECTIONS),
  staple: z.boolean(),
  role: z.enum([...ROLES, "pieces", "toTaste"]),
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
  nutrientBasis: z.enum(["asWeighed", "edible"]).exactOptional(),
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
      if (item.role === "pieces" && !item.piece) {
        ctx.addIssue({ code: "custom", path: [i, "role"], message: `${item.key} has no piece` });
      }
    });
  });
