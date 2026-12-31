import { expect, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import { SAMPLES } from "../src/storage/storage.fixtures";
import { expectNoAxeViolations } from "./axe";
import { getRecords, putRecords, seedOnboarded } from "./seed";

const S = en.saved;
const recipe = { ...SAMPLES.savedRecipes, id: "generated-oats" };

test.beforeEach(async ({ page }) => {
  await seedOnboarded(page);
});

test("the list opens the detail with base amounts, steps and labels", async ({ page }) => {
  await page.goto("/saved");
  await expect(page.getByRole("heading", { name: S.empty.title })).toBeVisible();
  await putRecords(page, [["savedRecipes", recipe.id, recipe]]);
  await page.reload();
  await expectNoAxeViolations(page);
  await page.getByRole("link", { name: recipe.names.en }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(recipe.names.en);
  const rows = page.getByRole("list", { name: en.today.meal.ingredients }).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("80 g");
  await expect(rows.nth(1)).toContainText("2 pcs");
  await expect(page.getByText("Mix.")).toBeVisible();
  const labels = page.getByRole("list", { name: S.labels });
  await expect(labels).toContainText(en.slots.breakfast);
  await expect(labels).toContainText(en.today.meal.generated);
  await expect(page.getByText(/^Contains: .*Eggs/)).toBeVisible();
  await expectNoAxeViolations(page);
});

test("remove asks first and then removes, with the keyboard", async ({ page }) => {
  await putRecords(page, [["savedRecipes", recipe.id, recipe]]);
  await page.goto(`/saved/${recipe.id}`);
  await page.getByRole("button", { name: S.remove }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("alertdialog", { name: S.removeTitle });
  await expect(dialog).toBeFocused();
  await expectNoAxeViolations(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/saved$/);
  await expect(page.getByRole("heading", { name: S.empty.title })).toBeVisible();
  expect(await getRecords(page, "savedRecipes")).toEqual([]);
});

test("a recipe that a plan uses can't be removed", async ({ page }) => {
  const plan = SAMPLES.plans;
  await page.clock.setFixedTime(new Date(`${plan.weekStart}T12:00:00`));
  await putRecords(page, [
    ["savedRecipes", "overnight-oats", SAMPLES.savedRecipes],
    ["plans", plan.weekStart, plan],
  ]);
  await page.goto("/saved/overnight-oats");
  await expect(page.getByText(S.inPlan)).toBeVisible();
  await expect(page.getByRole("button", { name: S.remove })).toHaveCount(0);
});

test("an unknown recipe says so", async ({ page }) => {
  await page.goto("/saved/nope");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(S.missing);
  await page.getByRole("link", { name: S.back }).click();
  await expect(page).toHaveURL(/\/saved$/);
});
