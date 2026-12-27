import { env } from "cloudflare:workers";
import type { GenerateRecipeRequest } from "@ruokarytmi/core";
import { describe, expect, test, vi } from "vitest";
import pkg from "../package.json" with { type: "json" };
import app from "./index";
import { NEURON_LIMIT, neuronKey } from "./limits";

const request: GenerateRecipeRequest = {
  slot: "dinner",
  exclusions: { allergens: ["milk"], diet: "vegetarian" },
  allowedIngredientKeys: ["white-rice", "firm-tofu"],
  lang: "fi",
};
/** Sends a body as a visitor of its own, unless `ip` is given. */
let visitors = 0;
const generate = (body: string, ip = `visitor-${String(++visitors)}`) =>
  app.request(
    "/api/recipes/generate",
    { method: "POST", body, headers: { "CF-Connecting-IP": ip } },
    env,
  );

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

  test("the 6th generation in a day is a 429; the header counts down", async () => {
    const body = JSON.stringify(request);
    const left: (string | null)[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await generate(body, "192.0.2.1");
      expect(res.status).toBe(501);
      left.push(res.headers.get("X-Generations-Left"));
    }
    expect(left).toEqual(["4", "3", "2", "1", "0"]);
    const sixth = await generate(body, "192.0.2.1");
    expect(sixth.status).toBe(429);
    expect(sixth.headers.get("X-Generations-Left")).toBe("0");
    expect(await sixth.json()).toEqual({ fallback: true });
  });

  test("rejected requests don't use up the visitor's generations", async () => {
    expect((await generate("{}", "192.0.2.2")).status).toBe(400);
    expect((await generate("x".repeat(5000), "192.0.2.2")).status).toBe(413);
    const res = await generate(JSON.stringify(request), "192.0.2.2");
    expect(res.headers.get("X-Generations-Left")).toBe("4");
  });

  test("the global guard is a 429 for a new visitor, who keeps their generations", async () => {
    vi.useFakeTimers({ now: new Date("2027-02-01T12:00:00Z"), toFake: ["Date"] });
    try {
      await env.LIMITS.put(neuronKey(new Date()), String(NEURON_LIMIT));
      const res = await generate(JSON.stringify(request));
      expect(res.status).toBe(429);
      expect(res.headers.get("X-Generations-Left")).toBe("5");
      expect(await res.json()).toEqual({ fallback: true });
    } finally {
      vi.useRealTimers();
    }
  });
});
