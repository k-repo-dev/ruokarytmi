import { type GenerateRecipeRequest, RecipeSchema } from "@ruokarytmi/core";
import { catalog, nutritionLookup } from "@ruokarytmi/fooddb";
import { afterEach, describe, expect, test, vi } from "vitest";
import gemma from "../../test/fixtures/gemma-4.json" with { type: "json" };
import rejected from "../../test/fixtures/rejected.json" with { type: "json" };
import { validateDraft } from "./draft";
import { generateRecipe } from "./generate";
import { validateTranslation } from "./translation";
import { MODEL, workersAiGenerator } from "./workers-ai";

const allKeys = catalog.map((i) => i.key);
const requestOf = (fixture: { request: object }) =>
  ({ ...fixture.request, allowedIngredientKeys: allKeys }) as GenerateRecipeRequest;

/** A Workers AI binding that gives the recorded texts in order. */
function fakeAi(...texts: string[]) {
  const run = vi.fn<(model: string, input: unknown) => Promise<unknown>>(() =>
    Promise.resolve({ choices: [{ message: { role: "assistant", content: texts.shift() } }] }),
  );
  return { run, ai: { run } as unknown as Ai };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("recorded answers from the chosen model", () => {
  const cases = (passes: boolean) =>
    gemma
      .filter((f) => (f.reason === null) === passes)
      .map((f) => [f.request.slot, f.request.lang, f] as const);

  test.each(cases(false))("%s in %s is outside the kcal bounds", (_slot, _lang, fixture) => {
    const result = validateDraft(fixture.draft, requestOf(fixture), nutritionLookup, catalog);
    expect(result).toEqual({ ok: false, reason: fixture.reason });
  });

  test.each(cases(true))(
    "%s in %s becomes a recipe on the first try",
    async (slot, lang, fixture) => {
      const { ai, run } = fakeAi(fixture.draft, fixture.translation);
      const generator = workersAiGenerator(ai, catalog);
      const recipe = await generateRecipe(requestOf(fixture), generator, nutritionLookup, catalog);
      expect(RecipeSchema.safeParse(recipe).success).toBe(true);
      expect(recipe?.slots).toEqual([slot]);
      expect(recipe?.steps[lang as "fi" | "sv"]).not.toEqual(recipe?.steps.en);
      expect(run).toHaveBeenCalledTimes(2);
      expect(run.mock.calls.map(([model]) => model)).toEqual([MODEL, MODEL]);
    },
  );
});

describe("recorded answers from the other models that must be rejected", () => {
  test.each(rejected.map((f) => [f.name, f] as const))("%s", (_, fixture) => {
    const req = requestOf(fixture);
    const draft = validateDraft(fixture.draft, req, nutritionLookup, catalog);
    const result =
      draft.ok && req.lang !== "en"
        ? validateTranslation(fixture.translation, draft.recipe, req.lang, req.exclusions)
        : draft;
    expect(result).toEqual({ ok: false, reason: fixture.reason });
  });
});

test("an answer without text counts as a failed attempt", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const run = vi.fn(() => Promise.resolve({ choices: [] }));
  const generator = workersAiGenerator({ run } as unknown as Ai, catalog);
  const [fixture] = gemma;
  if (!fixture) throw new Error("no fixture");
  expect(await generateRecipe(requestOf(fixture), generator, nutritionLookup, catalog)).toBeNull();
  expect(run).toHaveBeenCalledTimes(2);
});
