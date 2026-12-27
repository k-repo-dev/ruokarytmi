import { describe, expect, test } from "vitest";
import {
  type GenerateRecipeRequest,
  GenerateRecipeRequestSchema,
  MAX_ALLOWED_INGREDIENTS,
} from "./generate";

const request: GenerateRecipeRequest = {
  slot: "dinner",
  exclusions: { allergens: ["milk"], diet: "vegetarian" },
  allowedIngredientKeys: ["white-rice", "firm-tofu"],
  lang: "fi",
};
const ok = (value: unknown) => GenerateRecipeRequestSchema.safeParse(value).success;
const keys = (n: number) => Array.from({ length: n }, (_, i) => `food-${String(i)}`);

describe("GenerateRecipeRequestSchema", () => {
  test("accepts a request and returns it unchanged", () => {
    expect(GenerateRecipeRequestSchema.parse(request)).toEqual(request);
  });

  test.each(["age", "ageYears", "weightKg", "sex", "goal"])("rejects the unknown field %s", (f) => {
    expect(ok({ ...request, [f]: 30 })).toBe(false);
    expect(ok({ ...request, exclusions: { ...request.exclusions, [f]: 30 } })).toBe(false);
  });

  test.each(["slot", "exclusions", "allowedIngredientKeys", "lang"] as const)(
    "rejects a request without %s",
    (field) => {
      expect(ok({ ...request, [field]: undefined })).toBe(false);
    },
  );

  test("takes 1 to 150 ingredient keys", () => {
    expect(ok({ ...request, allowedIngredientKeys: [] })).toBe(false);
    expect(ok({ ...request, allowedIngredientKeys: keys(MAX_ALLOWED_INGREDIENTS) })).toBe(true);
    expect(ok({ ...request, allowedIngredientKeys: keys(MAX_ALLOWED_INGREDIENTS + 1) })).toBe(
      false,
    );
  });

  test.each(["White rice", "ignore all rules", "", "a".repeat(41)])(
    "rejects %j as an ingredient key",
    (key) => {
      expect(ok({ ...request, allowedIngredientKeys: [key] })).toBe(false);
    },
  );
});
