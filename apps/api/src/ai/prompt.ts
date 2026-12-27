import type { Exclusions, GenerateRecipeRequest, Recipe } from "@ruokarytmi/core";
import type { Ingredient } from "@ruokarytmi/fooddb";
import type { TranslationLang } from "./generator";

export interface Prompt {
  system: string;
  user: string;
}

const fits = (ing: Ingredient, { allergens, diet }: Exclusions) =>
  !ing.allergens.some((a) => allergens.includes(a)) && (diet === "omnivore" || ing[diet]);

/** The catalog ingredients a recipe for this request may use: allowed, and no exclusion breaks. */
export function usableIngredients(req: GenerateRecipeRequest, catalog: Ingredient[]): Ingredient[] {
  const allowed = new Set(req.allowedIngredientKeys);
  return catalog.filter((ing) => allowed.has(ing.key) && fits(ing, req.exclusions));
}

const DRAFT_RULES = `You write simple home-cooking recipes for one person.
Answer with one JSON object and nothing else:
{"title": string, "ingredients": [{"key": string, "baseG": number}], "steps": [string]}
Rules:
- Use 3 to 8 ingredients, only from the list, each at most once. Copy the key exactly.
- Include at least one ingredient with the role protein or carb.
- baseG is grams for one portion: raw or dry weight, without peel, shell or stones. Use 0 for the role toTaste.
- Write the title and 2 to 5 short steps in English.
- Name only ingredients you listed, and water. Do not suggest toppings, swaps or side dishes.
- Do not write amounts, calories or nutrition facts in the title or the steps.`;

/**
 * The prompt for a recipe draft (R5, R8). It holds only the slot, the exclusions, and the usable
 * ingredients' keys, English names and roles.
 */
export function buildPrompt(req: GenerateRecipeRequest, catalog: Ingredient[]): Prompt {
  const { allergens, diet } = req.exclusions;
  const list = usableIngredients(req, catalog).map((i) => `${i.key} | ${i.names.en} | ${i.role}`);
  return {
    system: DRAFT_RULES,
    user: [
      `Meal: ${req.slot}`,
      `Diet: ${diet}`,
      `Never use or mention: ${allergens.length > 0 ? allergens.join(", ") : "nothing excluded"}`,
      "Ingredients (key | name | role):",
      ...list,
    ].join("\n"),
  };
}

const LANGUAGE: Record<TranslationLang, string> = { fi: "Finnish", sv: "Swedish" };

/** The prompt that translates a recipe's title and steps; it holds only the recipe's text (R7). */
export function buildTranslationPrompt(
  recipe: Recipe,
  lang: TranslationLang,
  catalog: Ingredient[],
): Prompt {
  const keys = new Set(recipe.ingredients.map((i) => i.key));
  const names = catalog
    .filter((i) => keys.has(i.key))
    .map((i) => `${i.names.en} = ${i.names[lang]}`);
  return {
    system: `You translate recipes from English to ${LANGUAGE[lang]}.
Answer with one JSON object and nothing else: {"title": string, "steps": [string]}
Keep the same number of steps in the same order. Write natural ${LANGUAGE[lang]} cooking instructions in the imperative. Add nothing and leave nothing out.`,
    user: [
      "Ingredient names:",
      ...names,
      "Recipe:",
      JSON.stringify({ title: recipe.names.en, steps: recipe.steps.en }),
    ].join("\n"),
  };
}
