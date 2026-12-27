import type { GenerateRecipeRequest, Recipe } from "@ruokarytmi/core";

/** A recipe's title and steps in one language. */
export interface RecipeText {
  title: string;
  steps: string[];
}

/** The languages a recipe is translated to; drafts are in English. */
export type TranslationLang = "fi" | "sv";

/** The AI behind recipe generation. Its answers are untrusted: the caller validates them. */
export interface RecipeGenerator {
  /** An English recipe draft for the request. */
  draft(req: GenerateRecipeRequest): Promise<unknown>;
  /** The recipe's English title and steps in another language. */
  translate(recipe: Recipe, lang: TranslationLang): Promise<unknown>;
}
