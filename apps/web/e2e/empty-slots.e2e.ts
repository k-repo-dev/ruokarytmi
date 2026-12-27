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

/** Makes the stored plan one without breakfast, as if no recipe had fitted it. */
async function withoutBreakfast(page: Page): Promise<void> {
  interface Plan {
    weekStart: string;
    plan: { days: { meals: { slot: string }[] }[]; emptySlots: string[] };
  }
  const [record] = (await getRecords(page, "plans")) as Plan[];
  if (!record) throw new Error("no plan");
  for (const day of record.plan.days) {
    day.meals = day.meals.filter((meal) => meal.slot !== "breakfast");
  }
  record.plan.emptySlots = ["breakfast"];
  await putRecords(page, [["plans", record.weekStart, record]]);
}

test("a plan with no breakfast: Today and Week name it and link to the food settings", async ({
  page,
}) => {
  await planned(page, { allergens: [], diet: "omnivore" });
  await withoutBreakfast(page);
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

test("vegan without soy has a recipe for every slot: no notice", async ({ page }) => {
  await planned(page, { allergens: ["soy"], diet: "vegan" });
  await expect(notice(page)).toHaveCount(0);
  await page.goto("/week");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Week \d+$/);
  await expect(notice(page)).toHaveCount(0);
});

test("Settings → Food: no notice while choosing vegan without soy", async ({ page }) => {
  await seedOnboarded(page);
  await page.goto("/settings");
  const food = page.getByRole("region", { name: en.settings.food.title, exact: true });
  await food.getByRole("radio", { name: en.onboarding.food.diets.vegan.label }).focus();
  await page.keyboard.press("Space");
  const soy = food.getByRole("checkbox", { name: en.allergens.soy });
  await soy.focus();
  await page.keyboard.press("Space");
  await expect(soy).toBeChecked();
  await expect(notice(page)).toHaveCount(0);
});
