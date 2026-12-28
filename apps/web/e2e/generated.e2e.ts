import { expect, type Page, type Route, test } from "@playwright/test";
import type { GenerateRecipeRequest, PlannedMeal, Recipe } from "@ruokarytmi/core";
import ingredients from "../../../packages/fooddb/data/ingredients.json" with { type: "json" };
import en from "../src/locales/en.json" with { type: "json" };
import fi from "../src/locales/fi.json" with { type: "json" };
import sv from "../src/locales/sv.json" with { type: "json" };
import { SAMPLES } from "../src/storage/storage.fixtures";
import { expectNoAxeViolations } from "./axe";
import { getRecords, putRecords, seedOnboarded } from "./seed";

const T = en.today;
const role = new Map(ingredients.map((i) => [i.key, i.role]));

/** A recipe like the API's, in the request's language, from ingredients the request allows. */
function recipeFor(req: GenerateRecipeRequest, n: number): Recipe {
  const own = (text: string) => ({
    fi: text,
    sv: text,
    en: text,
    [req.lang]: `${text} ${req.lang}`,
  });
  const name = own(`Mock dish ${String(n)}`);
  const step = own("Cook it.");
  return {
    id: `generated-${String(n)}`,
    slots: [req.slot],
    names: req.lang === "en" ? { fi: name.sv, sv: name.sv, en: name.sv } : name,
    steps:
      req.lang === "en"
        ? { fi: [step.sv], sv: [step.sv], en: [step.sv] }
        : { fi: [step.fi], sv: [step.sv], en: [step.en] },
    reviewed: { fi: false, sv: false, en: false },
    ingredients: (["protein", "carb"] as const).map((r) => ({
      key: req.allowedIngredientKeys.find((k) => role.get(k) === r) ?? "",
      role: r,
      minG: 5,
      baseG: 100,
      maxG: 400,
    })),
    source: "generated",
  };
}

/** Answers the API's route like the server; returns the requests it got. */
async function mockApi(
  page: Page,
  answer: (route: Route, req: GenerateRecipeRequest, n: number) => Promise<void> = (
    route,
    req,
    n,
  ) =>
    route.fulfill({
      json: { recipe: recipeFor(req, n) },
      headers: { "X-Generations-Left": String(5 - n) },
    }),
): Promise<GenerateRecipeRequest[]> {
  const requests: GenerateRecipeRequest[] = [];
  await page.route("**/api/recipes/generate", async (route) => {
    const req = route.request().postDataJSON() as GenerateRecipeRequest;
    requests.push(req);
    await answer(route, req, requests.length);
  });
  return requests;
}

interface StoredPlan {
  weekStart: string;
  plan: { days: { date: string; meals: PlannedMeal[] }[]; emptySlots: string[] };
}
const storedPlan = async (page: Page) => (await getRecords(page, "plans"))[0] as StoredPlan;
const generatedDay = (plan: StoredPlan) =>
  plan.plan.days.find((d) => d.meals.some((m) => m.recipeId.startsWith("generated-")));

async function makePlan(page: Page) {
  await page.goto("/week");
  await page.getByRole("button", { name: T.empty.plan }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Week \d+$/);
}

test.beforeEach(async ({ page }) => {
  await seedOnboarded(page);
});

test("a plan uses generated recipes, with their label, and saves them", async ({ page }) => {
  const requests = await mockApi(page);
  await makePlan(page);
  expect(requests).toHaveLength(3);
  expect(Object.keys(requests[0] ?? {}).sort()).toEqual([
    "allowedIngredientKeys",
    "exclusions",
    "lang",
    "slot",
  ]);
  expect(await getRecords(page, "savedRecipes")).toHaveLength(3);
  const day = generatedDay(await storedPlan(page));
  await page.goto(`/today?date=${day?.date ?? ""}`);
  const card = page.getByRole("article").filter({ hasText: /Mock dish \d/ });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(T.meal.generated);
  await expect(card).not.toContainText(T.meal.aiTranslated);
});

test("while the plan is made, a dialog says so and can't be closed", async ({ page }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await mockApi(page, async (route) => {
    await held;
    await route.fulfill({ status: 429, json: { fallback: true } });
  });
  await page.goto("/week");
  await page.getByRole("button", { name: T.empty.plan }).click();
  const dialog = page.getByRole("dialog", { name: en.planning.title });
  await expect(dialog).toBeFocused();
  await expectNoAxeViolations(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Week \d+$/);
});

const failures: [string, (route: Route) => Promise<void>][] = [
  ["the fallback", (route) => route.fulfill({ json: { fallback: true } })],
  ["the daily limit", (route) => route.fulfill({ status: 429, json: { fallback: true } })],
  ["a network error", (route) => route.abort()],
];
for (const [name, answer] of failures) {
  test(`${name}: the plan fills from the library, without an error`, async ({ page }) => {
    await mockApi(page, answer);
    await makePlan(page);
    const { plan } = await storedPlan(page);
    expect(plan.days.map((d) => d.meals.length)).toEqual(Array(7).fill(4));
    expect(await getRecords(page, "savedRecipes")).toEqual([]);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

test("offline: the plan fills from the library, and nothing is sent", async ({ page, context }) => {
  const requests = await mockApi(page);
  await page.goto("/week");
  await context.setOffline(true);
  await page.getByRole("button", { name: T.empty.plan }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Week \d+$/);
  expect((await storedPlan(page)).plan.days).toHaveLength(7);
  expect(requests).toEqual([]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a swap can suggest a new recipe; without one it says so and keeps the list", async ({
  page,
}) => {
  await mockApi(page, (route) => route.abort());
  await makePlan(page);
  await page.goto("/today");
  await page.getByRole("button", { name: T.actions.swap }).nth(2).click();
  const dialog = page.getByRole("dialog");
  const suggest = dialog.getByRole("button", { name: T.swap.suggest });
  await suggest.click();
  await expect(dialog.getByRole("status")).toHaveText(T.swap.noNew);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(dialog.getByRole("listitem").first()).toBeVisible();
  await expectNoAxeViolations(page);

  await page.unroute("**/api/recipes/generate");
  const requests = await mockApi(page);
  await suggest.click();
  const added = dialog.getByRole("listitem").last();
  await expect(added).toContainText("Mock dish 1");
  await expect(added).toContainText(T.meal.generated);
  await expect(suggest).toBeFocused();
  expect(requests.map((r) => r.slot)).toEqual(["dinner"]);
  await added.getByRole("button").click();
  await expect(page.getByRole("article").nth(2)).toContainText("Mock dish 1");
  await expect
    .poll(async () => (await storedPlan(page)).plan.days[0]?.meals[2]?.recipeId)
    .toBe("generated-1");
});

test("a recipe used only on past days can be removed, and that day still opens", async ({
  page,
}) => {
  await mockApi(page, (route) => route.abort());
  await makePlan(page);
  const stored = await storedPlan(page);
  const recipe = { ...SAMPLES.savedRecipes, id: "generated-old" };
  const [today, second] = stored.plan.days;
  if (!today || !second) throw new Error("no days");
  const past = "2026-01-05";
  const meal = { ...SAMPLES.plans.plan.days[0]?.meals[0], recipeId: recipe.id };
  const day = { ...today, date: past, meals: [meal, ...today.meals.slice(1)] };
  await putRecords(page, [
    ["savedRecipes", recipe.id, recipe],
    [
      "plans",
      past,
      { ...stored, weekStart: past, plan: { ...stored.plan, days: [day] }, fixed: {} },
    ],
  ]);
  await page.goto(`/saved/${recipe.id}`);
  await page.getByRole("button", { name: en.saved.remove }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: en.saved.remove }).click();
  await expect(page).toHaveURL(/\/saved$/);

  await page.goto(`/today?date=${past}`);
  const cards = page.getByRole("region", { name: T.meals }).getByRole("article");
  await expect(cards).toHaveCount(4);
  await expect(cards.first()).toContainText(T.meal.removed);
  await expect(cards.first().getByRole("list")).toHaveCount(0);
  await expect(page.getByRole("button", { name: T.actions.swap })).toHaveCount(0);
  await expectNoAxeViolations(page);
  await page.goto(`/shopping?from=${past}&to=${past}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("checkbox").first()).toBeAttached();
});

test("Week counts today's generated recipes from the server's last response", async ({ page }) => {
  await mockApi(page);
  await makePlan(page);
  await expect(page.getByText("Generated recipes today: 3 of 5")).toBeVisible();
  await page.goto("/today");
  await page.getByRole("button", { name: T.actions.swap }).first().click();
  await page.getByRole("button", { name: T.swap.suggest }).click();
  await expect(page.getByRole("dialog").getByText("Mock dish 4")).toBeVisible();
  await page.goto("/week");
  await expect(page.getByText("Generated recipes today: 4 of 5")).toBeVisible();
  await expectNoAxeViolations(page);
});

test("before today's first response, Week shows no count", async ({ page }) => {
  await mockApi(page, (route) => route.abort());
  await makePlan(page);
  await expect(page.getByText("Generated recipes today", { exact: false })).toHaveCount(0);
});

test("a recipe generated in Finnish is labelled in Finnish, and English in Swedish", async ({
  page,
}) => {
  const recipe = {
    ...SAMPLES.savedRecipes,
    id: "generated-fi",
    names: { fi: "Kaurakulho", sv: "Oat bowl", en: "Oat bowl" },
    steps: { fi: ["Sekoita."], sv: ["Mix."], en: ["Mix."] },
  };
  await putRecords(page, [["savedRecipes", recipe.id, recipe]]);
  const open = async (lang: string) => {
    await page.evaluate((l) => {
      localStorage.setItem("ruokarytmi.language", l);
    }, lang);
    await page.goto(`/saved/${recipe.id}`);
  };
  await open("fi");
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Kaurakulho");
  await expect(page.getByRole("list", { name: fi.saved.labels })).toContainText(
    fi.today.meal.aiTranslated,
  );
  await open("sv");
  await expect(heading).toHaveText("Oat bowl");
  await expect(heading).toHaveAttribute("lang", "en");
  const labels = page.getByRole("list", { name: sv.saved.labels });
  await expect(labels).toContainText(sv.today.meal.generated);
  await expect(labels).not.toContainText(sv.today.meal.aiTranslated);
});
