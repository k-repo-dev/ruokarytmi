import type { Ingredient } from "@ruokarytmi/fooddb";
import { z } from "zod";
import type { RecipeGenerator } from "./generator";
import { buildPrompt, buildTranslationPrompt, type Prompt } from "./prompt";

/** Picked on 27 Dec 2026 from five models: valid answers, neurons per recipe, Finnish and Swedish. */
export const MODEL = "@cf/google/gemma-4-26b-a4b-it";
/** About three times a normal answer; caps what a runaway one can cost. */
const MAX_TOKENS = 800;

const AnswerSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
});

/** The generator that calls Workers AI. Throws when the answer has no text. */
export function workersAiGenerator(ai: Ai, catalog: Ingredient[]): RecipeGenerator {
  const run = async ({ system, user }: Prompt): Promise<unknown> => {
    const answer: unknown = await ai.run(MODEL, {
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: MAX_TOKENS,
      temperature: 0.7,
      chat_template_kwargs: { enable_thinking: false },
    });
    return AnswerSchema.parse(answer).choices[0]?.message.content;
  };
  return {
    draft: (req) => run(buildPrompt(req, catalog)),
    translate: (recipe, lang) => run(buildTranslationPrompt(recipe, lang, catalog)),
  };
}
