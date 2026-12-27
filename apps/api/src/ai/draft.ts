import {
  eligibleRecipes,
  type GenerateRecipeRequest,
  type MealSlot,
  type NutritionLookup,
  type Recipe,
  type RecipeIngredient,
  RecipeSchema,
} from "@ruokarytmi/core";
import { type Ingredient, kcalRangeProblems } from "@ruokarytmi/fooddb";
import { z } from "zod";
import { scanForExclusions } from "./scan";

const text = (max: number) => z.string().trim().min(1).max(max);

/** The title and steps the AI may return, for a draft and for a translation. */
export const recipeTextShape = {
  title: text(100),
  steps: z.array(text(500)).min(1).max(8),
};

const DraftSchema = z.object({
  ...recipeTextShape,
  ingredients: z
    .array(z.object({ key: z.string(), baseG: z.number().min(0).max(1000) }))
    .min(1)
    .max(12),
});

/** The JSON object in an AI answer: already parsed, or text that may have words or a fence around it. */
export function parseAnswer(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as unknown;
  } catch {
    return undefined;
  }
}

/** The kcal of a generated base portion; ±50% of it fits the library's bounds (#15). */
const TARGET_KCAL: Record<MealSlot, number> = {
  breakfast: 600,
  lunch: 600,
  dinner: 600,
  snack: 250,
};

/** A larger base amount of one ingredient means the draft had too little energy to scale. */
const MAX_BASE_G = 500;

const STEP_G = 5;
const round5 = (g: number) => Math.round(g / STEP_G) * STEP_G;

/** Whole pieces from half to one and a half times the amount: 2 eggs → 1, 2 or 3. */
function pieceOptions(baseG: number, pieceG: number): number[] {
  const base = Math.max(1, Math.round(baseG / pieceG));
  const min = Math.ceil(base * 0.5);
  return Array.from({ length: Math.floor(base * 1.5) - min + 1 }, (_, i) => min + i);
}

/** A drafted amount as a recipe line: the catalog gives the role, code gives the range (D14). */
function recipeLine(ing: Ingredient, baseG: number, lookup: NutritionLookup): RecipeIngredient {
  const { key, role } = ing;
  if (role === "toTaste") return { key, role };
  if (role === "pieces") {
    const { pieceGrams, ediblePct } = lookup(key);
    if (!pieceGrams) throw new Error(`${key} has no piece weight`);
    return { key, role: "fixed", pieces: pieceOptions(baseG, (pieceGrams * ediblePct) / 100) };
  }
  const base = Math.max(STEP_G, round5(baseG));
  return {
    key,
    role,
    minG: Math.min(base, round5(baseG * 0.5)),
    baseG: base,
    maxG: Math.max(base, round5(baseG * 1.5)),
  };
}

export type DraftResult = { ok: true; recipe: Recipe } | { ok: false; reason: string };

/**
 * Checks an AI draft and makes it a recipe (R5). The answer needs the right shape, only allowed
 * keys, an amount for all but the to-taste ones, and a protein or carb ingredient. Then one factor
 * scales every amount to the slot's target kcal, to at most 500 g each, code sets ranges of ±50% rounded to 5 g, and the catalog gives the roles.
 * The result may break no exclusion by its ingredients' tags or in its text (R9), and must fit
 * the library's kcal bounds (#15). The text is English in all three languages until translated.
 */
export function validateDraft(
  raw: unknown,
  req: GenerateRecipeRequest,
  lookup: NutritionLookup,
  catalog: Ingredient[],
): DraftResult {
  const draft = DraftSchema.safeParse(parseAnswer(raw));
  if (!draft.success) return { ok: false, reason: "invalid_draft" };
  const { title, steps, ingredients } = draft.data;

  const allowed = new Set(req.allowedIngredientKeys);
  const byKey = new Map(catalog.map((i) => [i.key, i]));
  const amounts: { ing: Ingredient; baseG: number }[] = [];
  for (const { key, baseG } of ingredients) {
    const ing = byKey.get(key);
    if (!ing || !allowed.has(key)) return { ok: false, reason: "unknown_ingredient" };
    if (baseG === 0 && ing.role !== "toTaste") return { ok: false, reason: "missing_amount" };
    amounts.push({ ing, baseG });
  }

  if (!amounts.some(({ ing }) => ing.role === "protein" || ing.role === "carb")) {
    return { ok: false, reason: "no_main_ingredient" };
  }

  // The model picks the proportions; code sets the portion size (D14).
  const measured = amounts.filter(({ ing }) => ing.role !== "toTaste");
  const kcal = measured.reduce((sum, { ing, baseG }) => sum + baseG * lookup(ing.key).kcalPerG, 0);
  const factor = TARGET_KCAL[req.slot] / kcal;
  if (measured.some(({ baseG }) => baseG * factor > MAX_BASE_G)) {
    return { ok: false, reason: "portion_too_large" };
  }
  const lines = amounts.map(({ ing, baseG }) => recipeLine(ing, baseG * factor, lookup));

  const recipe: Recipe = {
    id: `generated-${crypto.randomUUID()}`,
    slots: [req.slot],
    names: { fi: title, sv: title, en: title },
    steps: { fi: steps, sv: steps, en: steps },
    reviewed: { fi: false, sv: false, en: false },
    ingredients: lines,
    source: "generated",
  };
  if (eligibleRecipes([recipe], req.slot, req.exclusions, lookup).length === 0) {
    return { ok: false, reason: "excluded_ingredient" };
  }
  if (!RecipeSchema.safeParse(recipe).success) return { ok: false, reason: "invalid_recipe" };
  if (scanForExclusions([title, ...steps].join("\n"), req.exclusions, "en").length > 0) {
    return { ok: false, reason: "excluded_text" };
  }
  if (kcalRangeProblems(recipe, lookup).length > 0) return { ok: false, reason: "kcal_range" };
  return { ok: true, recipe };
}
