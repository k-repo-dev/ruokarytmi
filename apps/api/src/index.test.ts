import { expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };
import app from "./index";

test("GET /api/health answers ok with the package version", async () => {
  const res = await app.request("/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true, version: pkg.version });
});

test("an unknown path is a 404", async () => {
  expect((await app.request("/api/nothing")).status).toBe(404);
});
