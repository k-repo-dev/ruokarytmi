import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";
import { getRecords, ONBOARDED, putRecords, seedOnboarded } from "./seed";

const NOTICE =
  "No recipe fits your choices for: breakfast. Your other meals are made larger, but may not make up for all of it.";
const notice = (page: Page) => page.getByTestId("empty-slots");

/** Case A onboarded with a week planned from today. */
async function planned(page: Page, exclusions: object): Promise<void> {
  await seedOnboarded(page);
  await putRecords(page, [
    ["settings", "current", { ...(ONBOARDED.settings as object), exclusions }],
  ]);
  await page.goto("/today");
  await page.getByRole("button", { name: en.today.empty.plan }).click();
  await expect(page.getByRole("region", { name: en.today.meals })).toBeVisible();
}

test("vegan without soy: Today and Week name breakfast and link to the food settings", async ({
  page,
}) => {
  await planned(page, { allergens: ["soy"], diet: "vegan" });
  for (const path of ["/today", "/week"]) {
    await page.goto(path);
    await expect(notice(page)).toContainText(NOTICE);
    await expectNoAxeViolations(page);
  }
  await notice(page).getByRole("link", { name: en.emptySlots.change }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings#settings-food$/);
  const heading = page.getByRole("heading", { name: en.settings.food.title, exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
});

test("case A has no notice", async ({ page }) => {
  await planned(page, { allergens: [], diet: "omnivore" });
  await expect(notice(page)).toHaveCount(0);
  await page.goto("/week");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Week \d+$/);
  await expect(notice(page)).toHaveCount(0);
});

test("Settings → Food warns live, before saving, and follows the edits", async ({ page }) => {
  await seedOnboarded(page);
  await page.goto("/settings");
  const food = page.getByRole("region", { name: en.settings.food.title, exact: true });
  await food.getByRole("radio", { name: en.onboarding.food.diets.vegan.label }).focus();
  await page.keyboard.press("Space");
  await expect(notice(page)).toHaveCount(0);
  const soy = food.getByRole("checkbox", { name: en.allergens.soy });
  await soy.focus();
  await page.keyboard.press("Space");
  await expect(food.getByTestId("empty-slots")).toContainText(NOTICE);
  await expect(notice(page).getByRole("link")).toHaveCount(0);
  await expectNoAxeViolations(page);
  expect(await getRecords(page, "settings")).toMatchObject([{ exclusions: { allergens: [] } }]);
  // Without breakfast in the day there is nothing to warn about.
  const breakfast = food.getByRole("checkbox", { name: en.slots.breakfast });
  await breakfast.focus();
  await page.keyboard.press("Space");
  await expect(notice(page)).toHaveCount(0);
});
