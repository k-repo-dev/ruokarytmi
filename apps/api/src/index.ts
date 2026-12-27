import { GenerateRecipeRequestSchema } from "@ruokarytmi/core";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import pkg from "../package.json" with { type: "json" };

const MAX_BODY_BYTES = 4096;

const app = new Hono();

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
    return c.json({ error: "not_implemented" }, 501);
  },
);

export default app;
