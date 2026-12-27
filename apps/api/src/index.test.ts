import type { GenerateRecipeRequest } from "@ruokarytmi/core";
import { describe, expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };
import app from "./index";

const request: GenerateRecipeRequest = {
  slot: "dinner",
  exclusions: { allergens: ["milk"], diet: "vegetarian" },
  allowedIngredientKeys: ["white-rice", "firm-tofu"],
  lang: "fi",
};
const generate = (body: string) => app.request("/api/recipes/generate", { method: "POST", body });

test("GET /api/health answers ok with the package version", async () => {
  const res = await app.request("/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true, version: pkg.version });
});

test("an unknown path is a 404", async () => {
  expect((await app.request("/api/nothing")).status).toBe(404);
});

describe("POST /api/recipes/generate", () => {
  test("a valid request is a 501 until the AI is added (#25)", async () => {
    const res = await generate(JSON.stringify(request));
    expect(res.status).toBe(501);
    expect(await res.json()).toEqual({ error: "not_implemented" });
  });

  test.each([
    ["an unknown field", JSON.stringify({ ...request, weightKg: 80 })],
    ["a missing field", JSON.stringify({ ...request, slot: undefined })],
    ["broken JSON", '{"slot":'],
    ["an empty body", ""],
  ])("%s is a 400", async (_, body) => {
    const res = await generate(body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_request" });
  });

  test("the body may be 4,096 bytes; one more is a 413", async () => {
    const valid = JSON.stringify(request);
    expect((await generate(valid.padEnd(4096))).status).toBe(501);
    const res = await generate(valid.padEnd(4097));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "body_too_large" });
  });

  test("150 catalog-length keys fit in the body limit", async () => {
    const allowedIngredientKeys = Array.from({ length: 150 }, (_, i) =>
      `k${String(i)}`.padEnd(23, "x"),
    );
    expect((await generate(JSON.stringify({ ...request, allowedIngredientKeys }))).status).toBe(
      501,
    );
  });
});
