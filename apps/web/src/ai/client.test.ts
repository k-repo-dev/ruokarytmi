import type { GenerateRecipeRequest, Recipe } from "@ruokarytmi/core";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { requestRecipe } from "./client";
import {
  forgetGenerations,
  generatedToday,
  GENERATIONS_STORAGE_KEY,
  rememberLeft,
} from "./generations";

const request: GenerateRecipeRequest = {
  slot: "dinner",
  exclusions: { allergens: ["milk"], diet: "omnivore" },
  allowedIngredientKeys: ["firm-tofu", "white-rice", "quark"],
  lang: "fi",
};
const recipe: Recipe = {
  id: "generated-1",
  slots: ["dinner"],
  names: { fi: "Tofua ja riisiä", sv: "Tofu and rice", en: "Tofu and rice" },
  steps: { fi: ["Keitä riisi."], sv: ["Cook the rice."], en: ["Cook the rice."] },
  reviewed: { fi: false, sv: false, en: false },
  ingredients: [
    { key: "firm-tofu", role: "protein", minG: 75, baseG: 150, maxG: 225 },
    { key: "white-rice", role: "carb", minG: 45, baseG: 90, maxG: 135 },
  ],
  source: "generated",
};

const store = new Map<string, string>();
const respond = (body: unknown, status = 200, left?: string) =>
  vi.fn(() =>
    Promise.resolve(
      new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status,
        headers: left === undefined ? {} : { "X-Generations-Left": left },
      }),
    ),
  );
const ask = (signal = new AbortController().signal) => requestRecipe(request, signal);

beforeEach(() => {
  store.clear();
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requestRecipe", () => {
  test("a valid answer is the recipe, and only the request is sent", async () => {
    const fetch = respond({ recipe }, 200, "4");
    vi.stubGlobal("fetch", fetch);
    expect(await ask()).toEqual({ kind: "recipe", recipe });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/recipes/generate");
    expect(JSON.parse(init.body as string)).toEqual(request);
    expect(generatedToday()).toBe(1);
  });

  const line = (key: string) => ({ key, role: "protein", minG: 5, baseG: 10, maxG: 15 });
  test.each([
    ["the fallback", { fallback: true }],
    ["a broken recipe", { recipe: { ...recipe, ingredients: [] } }],
    ["another slot", { recipe: { ...recipe, slots: ["lunch"] } }],
    ["a library id", { recipe: { ...recipe, id: "chicken-rice-vegetables" } }],
    ["a recipe marked as the library's", { recipe: { ...recipe, source: "library" } }],
    ["an excluded allergen", { recipe: { ...recipe, ingredients: [line("quark")] } }],
    ["an ingredient not asked for", { recipe: { ...recipe, ingredients: [line("tuna")] } }],
    ["an unknown ingredient", { recipe: { ...recipe, ingredients: [line("caviar")] } }],
  ])("%s is no recipe, but another request may work", async (_, body) => {
    vi.stubGlobal("fetch", respond(body));
    expect(await ask()).toEqual({ kind: "none" });
  });

  test.each([
    ["the limit", respond({ fallback: true }, 429, "0")],
    ["a server error", respond("oops", 500)],
    ["an answer that isn't JSON", respond("<!doctype html>")],
    ["a network error", vi.fn(() => Promise.reject(new TypeError("Failed to fetch")))],
  ])("%s means unavailable, without an error", async (_, fetch) => {
    vi.stubGlobal("fetch", fetch);
    expect(await ask()).toEqual({ kind: "unavailable" });
  });

  test("offline, nothing is sent", async () => {
    const fetch = respond({ recipe });
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("navigator", { onLine: false });
    expect(await ask()).toEqual({ kind: "unavailable" });
    expect(fetch).not.toHaveBeenCalled();
  });

  test("an aborted request means unavailable", async () => {
    const signal = AbortSignal.abort();
    const fetch = vi.fn((_url: string, init: RequestInit) => {
      init.signal?.throwIfAborted();
      return Promise.resolve(new Response());
    });
    vi.stubGlobal("fetch", fetch);
    expect(await ask(signal)).toEqual({ kind: "unavailable" });
  });
});

describe("when localStorage throws", () => {
  const refuse = () => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  };

  test("a valid recipe is still returned; only the counter isn't updated", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: refuse, removeItem: refuse });
    vi.stubGlobal("fetch", respond({ recipe }, 200, "4"));
    expect(await ask()).toEqual({ kind: "recipe", recipe });
    expect(generatedToday()).toBeNull();
  });

  test("forgetting the quota doesn't stop 'Delete all data'", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: refuse, removeItem: refuse });
    expect(forgetGenerations).not.toThrow();
  });
});

describe("generatedToday", () => {
  const noon = new Date("2026-12-28T12:00:00Z");

  test("is the limit minus what the server's last response said is left", () => {
    expect(generatedToday(noon)).toBeNull();
    rememberLeft("4", noon);
    expect(generatedToday(noon)).toBe(1);
    rememberLeft("0", noon);
    expect(generatedToday(noon)).toBe(5);
  });

  test("is unknown again from the next UTC day", () => {
    rememberLeft("2", noon);
    expect(generatedToday(new Date("2026-12-28T23:59:59Z"))).toBe(3);
    expect(generatedToday(new Date("2026-12-29T00:00:00Z"))).toBeNull();
  });

  test("a missing or odd header keeps the last known value", () => {
    rememberLeft("3", noon);
    for (const header of [null, "many", "-1", "6", "1.5"]) rememberLeft(header, noon);
    expect(generatedToday(noon)).toBe(2);
  });

  test("a broken stored value is unknown, and forgetting removes it", () => {
    store.set(GENERATIONS_STORAGE_KEY, "{");
    expect(generatedToday(noon)).toBeNull();
    rememberLeft("3", noon);
    forgetGenerations();
    expect(store.size).toBe(0);
  });
});
