import { z } from "zod";
import type { Exclusions } from "./planner";
import { ALLERGENS, MEAL_SLOTS, type MealSlot } from "./recipe";

/** The most ingredient keys one request may allow. */
export const MAX_ALLOWED_INGREDIENTS = 150;

/** Generations one visitor may start per UTC day (R8). */
export const VISITOR_LIMIT = 5;

/** The body of `POST /api/recipes/generate`: everything the AI may know (R8). */
export interface GenerateRecipeRequest {
  slot: MealSlot;
  exclusions: Exclusions;
  /** Catalog keys the recipe may use. */
  allowedIngredientKeys: string[];
  lang: "fi" | "sv" | "en";
}

/**
 * Validates a `GenerateRecipeRequest`. Strict at every level: an unknown field is an error, so
 * personal data such as age or weight can't be sent (R8).
 */
export const GenerateRecipeRequestSchema: z.ZodType<GenerateRecipeRequest> = z.strictObject({
  slot: z.enum(MEAL_SLOTS),
  exclusions: z.strictObject({
    allergens: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length),
    diet: z.enum(["omnivore", "vegetarian", "vegan"]),
  }),
  allowedIngredientKeys: z
    .array(
      z
        .string()
        .max(40)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    )
    .min(1)
    .max(MAX_ALLOWED_INGREDIENTS),
  lang: z.enum(["fi", "sv", "en"]),
});
