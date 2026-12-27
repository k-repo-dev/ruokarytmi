import { GenerateRecipeRequestSchema } from "@ruokarytmi/core";
import { catalog, nutritionLookup } from "@ruokarytmi/fooddb";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import pkg from "../package.json" with { type: "json" };
import { generateRecipe } from "./ai/generate";
import { workersAiGenerator } from "./ai/workers-ai";
import { takeGeneration } from "./limits";

const MAX_BODY_BYTES = 4096;

const app = new Hono<{ Bindings: Cloudflare.Env }>();

app.get("/api/health", (c) => c.json({ ok: true, version: pkg.version }));

app.post(
  "/api/recipes/generate",
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) => c.json({ error: "body_too_large" }, 413),
  }),
  async (c) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    const request = GenerateRecipeRequestSchema.safeParse(body);
    if (!request.success) return c.json({ error: "invalid_request" }, 400);
    // Cloudflare always sets this header; without it (local runs), everyone is one visitor.
    const ip = c.req.header("CF-Connecting-IP") ?? "unknown";
    const { allowed, left } = await takeGeneration(c.env, ip, new Date());
    if (left !== null) c.header("X-Generations-Left", String(left));
    if (!allowed) return c.json({ fallback: true }, 429);
    const generator = workersAiGenerator(c.env.AI, catalog);
    const recipe = await generateRecipe(request.data, generator, nutritionLookup, catalog);
    return c.json(recipe ? { recipe } : { fallback: true });
  },
);

export default app;
