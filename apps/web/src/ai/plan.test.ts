import "fake-indexeddb/auto";
import type { GenerateRecipeRequest, Recipe } from "@ruokarytmi/core";
import { catalog, nutritionLookup } from "@ruokarytmi/fooddb";
import { describe, expect, test } from "vitest";
import { EMPTY_FOOD } from "../onboarding/food";
import { onboardingRecords } from "../onboarding/records";
import { planFirstWeek } from "../plan";
import { storage } from "../storage";
import { setFixed } from "../today/actions";
import { libraryRecipes } from "../today/data";
import type { Answer } from "./client";
import {
  generateForPlan,
  generateForSwap,
  plannedProteins,
  planWithGenerated,
  RECIPES_PER_PLAN,
} from "./plan";

const records = onboardingRecords({
  eligibility: { isAdult: true, pregnantOrBreastfeeding: false, edHistoryOrMedical: false },
  body: { sex: "male", age: "30", height: "180", weight: "80", activity: "moderate" },
  goal: { direction: "lose", pace: "comfortable", recent: "maintaining", style: "gradual" },
  food: EMPTY_FOOD,
});
const start = "2026-12-28";
const recipes = libraryRecipes();
const make = (preferred: Record<string, Recipe> = {}, seed = 7) =>
  planFirstWeek({
    ...records,
    startDate: start,
    seed,
    recipes,
    preferred,
    lookup: nutritionLookup,
  });
const role = new Map(catalog.map((i) => [i.key, i.role]));
const proteins = (keys: string[]) => keys.filter((k) => role.get(k) === "protein");

let made = 0;
/** A flexible recipe from the first protein and carb the request offers. */
const recipeFor = (req: GenerateRecipeRequest): Recipe => ({
  id: `generated-${String(++made)}`,
  slots: [req.slot],
  names: { fi: "x", sv: "x", en: "x" },
  steps: { fi: ["x"], sv: ["x"], en: ["x"] },
  reviewed: { fi: false, sv: false, en: false },
  ingredients: (["protein", "carb"] as const).map((r) => ({
    key: req.allowedIngredientKeys.find((k) => role.get(k) === r) ?? "",
    role: r,
    minG: 5,
    baseG: 100,
    maxG: 400,
  })),
  source: "generated",
});
const recorder = (answer: (req: GenerateRecipeRequest, n: number) => Answer) => {
  const requests: GenerateRecipeRequest[] = [];
  const ask = (req: GenerateRecipeRequest) => {
    requests.push(req);
    return Promise.resolve(answer(req, requests.length));
  };
  return { requests, ask };
};
const success = (req: GenerateRecipeRequest): Answer => ({
  kind: "recipe",
  recipe: recipeFor(req),
});
const input = { exclusions: records.settings.exclusions, recipes, lang: "fi" as const, seed: 3 };

describe("generateForPlan", () => {
  test("asks for one recipe on each of 3 different days", async () => {
    const { requests, ask } = recorder(success);
    const generated = await generateForPlan(make(), start, { ...input, ask });
    expect(requests).toHaveLength(RECIPES_PER_PLAN);
    expect(Object.keys(generated)).toHaveLength(RECIPES_PER_PLAN);
    expect(requests.every((r) => r.lang === "fi")).toBe(true);
  });

  test("requests for one week send different lists, without proteins planned that week", async () => {
    for (let seed = 0; seed < 20; seed++) {
      const week = make({}, seed);
      const planned = plannedProteins(week, recipes);
      const { requests, ask } = recorder(success);
      await generateForPlan(week, start, { ...input, seed, ask });
      const lists = requests.map((r) => r.allowedIngredientKeys);
      expect(new Set(lists.map((l) => l.join())).size).toBe(lists.length);
      const others = 22 - planned.size;
      if (others < RECIPES_PER_PLAN + 2) continue;
      for (const list of lists) {
        expect(proteins(list).filter((key) => planned.has(key))).toEqual([]);
        const used = proteins(list)[0];
        if (used) planned.add(used);
      }
    }
  });

  test("goes on after a failed request, and stops when the API is unavailable", async () => {
    const failing = recorder((req, n) => (n === 1 ? { kind: "none" } : success(req)));
    const two = await generateForPlan(make(), start, { ...input, ask: failing.ask });
    expect([failing.requests.length, Object.keys(two).length]).toEqual([3, 2]);
    const limited = recorder((req, n) => (n === 2 ? { kind: "unavailable" } : success(req)));
    const one = await generateForPlan(make(), start, { ...input, ask: limited.ask });
    expect([limited.requests.length, Object.keys(one).length]).toEqual([2, 1]);
  });

  test("asks only for days from `fromDate`, and never for eaten or locked meals", async () => {
    let week = make();
    const last = week.plan.days[6];
    if (!last) throw new Error("no last day");
    last.meals.forEach((_, i) => {
      if (i !== 1) week = setFixed(week, last.date, i === 0 ? "eaten" : "locked", i, true);
    });
    const { requests, ask } = recorder(success);
    const generated = await generateForPlan(week, last.date, { ...input, ask });
    expect(Object.keys(generated)).toEqual([last.date]);
    expect(requests.map((r) => r.slot)).toEqual([last.meals[1]?.slot]);
  });
});

test("planWithGenerated saves the recipes and uses them on their days", async () => {
  const { requests, ask } = recorder(success);
  const { plan } = await planWithGenerated(make, start, { ...input, ask });
  expect(requests).toHaveLength(3);
  const saved = (await storage.list("savedRecipes")).map((r) => r.id);
  expect(saved).toHaveLength(3);
  const used = plan.days.flatMap((d) => d.meals.map((m) => m.recipeId));
  expect(used.filter((id) => id.startsWith("generated-")).sort()).toEqual([...saved].sort());
  expect(plan.days.map((d) => d.status.kind)).toEqual(Array(7).fill("onTarget"));
});

test("without generated recipes, the plan is the library's", async () => {
  const { ask } = recorder(() => ({ kind: "unavailable" }));
  expect(await planWithGenerated(make, start, { ...input, ask })).toEqual(make());
});

test("generateForSwap asks for the meal's slot and saves the recipe; null when there is none", async () => {
  const { requests, ask } = recorder(success);
  const recipe = await generateForSwap(make(), "lunch", { ...input, ask });
  expect(requests.map((r) => r.slot)).toEqual(["lunch"]);
  expect(await storage.get("savedRecipes", recipe?.id ?? "")).toEqual(recipe);
  const none = recorder(() => ({ kind: "none" }));
  expect(await generateForSwap(make(), "lunch", { ...input, ask: none.ask })).toBeNull();
});
