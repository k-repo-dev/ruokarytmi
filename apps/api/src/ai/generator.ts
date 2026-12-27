import type { GenerateRecipeRequest } from "@ruokarytmi/core";

/** A recipe's title and steps in one language. */
export interface RecipeText {
  title: string;
  steps: string[];
}

/** The AI behind recipe generation. Its answers are untrusted: the caller validates them. */
export interface RecipeGenerator {
  /** An English recipe draft for the request. */
  draft(req: GenerateRecipeRequest): Promise<unknown>;
}
