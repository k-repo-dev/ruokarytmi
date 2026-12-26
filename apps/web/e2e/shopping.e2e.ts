import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";
import { getRecords, seedOnboarded } from "./seed";

const S = en.shopping;

interface StoredPlan {
  weekStart: string;
  plan: { days: { date: string }[] };
}

/** Case A onboarded with a week planned from today; Shopping open on its default range. */
async function planned(page: Page): Promise<StoredPlan> {
  await seedOnboarded(page);
  await page.goto("/shopping");
  await expect(page.getByRole("heading", { name: S.empty.title })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.goto("/week");
  await page.getByRole("button", { name: en.today.empty.plan }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Week \d+$/);
  const [plan] = (await getRecords(page, "plans")) as StoredPlan[];
  if (!plan) throw new Error("no plan saved");
  await page.goto("/shopping");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.shoppingList);
  return plan;
}

/** The sum of every row's grams, as shown. */
async function totalGrams(page: Page): Promise<number> {
  const texts = await page.getByTestId("amount").allTextContents();
  return texts.reduce(
    (sum, text) => sum + Number(/([\d,]+) g$/.exec(text)?.[1]?.replace(/,/g, "")),
    0,
  );
}

async function pick(page: Page, label: string, option: RegExp) {
  await page.getByRole("button", { name: new RegExp(` ${label}$`) }).click();
  await page.getByRole("option", { name: option }).click();
}

test("the range changes the totals; sections and pantry; axe passes", async ({ page }) => {
  const plan = await planned(page);
  const dates = plan.plan.days.map((d) => d.date);
  await expect(page).toHaveURL(/\/shopping$/);
  const week = await totalGrams(page);
  expect(week).toBeGreaterThan(0);
  await expect(page.getByRole("region", { name: S.pantry })).toBeVisible();
  await expectNoAxeViolations(page);

  const firstDay = new Date(`${dates[0] ?? ""}T12:00:00Z`).getUTCDate();
  await pick(page, S.to, new RegExp(` ${String(firstDay)}$`));
  await expect(page).toHaveURL(new RegExp(`from=${dates[0] ?? ""}&to=${dates[0] ?? ""}$`));
  await expect.poll(() => totalGrams(page)).toBeLessThan(week);
  const oneDay = await totalGrams(page);

  const lastDay = new Date(`${dates[6] ?? ""}T12:00:00Z`).getUTCDate();
  await pick(page, S.to, new RegExp(` ${String(lastDay)}$`));
  await expect.poll(() => totalGrams(page)).toBe(week);
  expect(oneDay).toBeLessThan(week);
});

test("Week's Shopping list button opens the whole week; section chips filter", async ({ page }) => {
  await planned(page);
  await page.goto("/week");
  await page.getByRole("link", { name: en.week.shopping }).click();
  const chips = page.getByRole("radiogroup", { name: S.sectionsLabel }).getByRole("radio");
  await expect(chips.first()).toHaveAttribute("aria-checked", "true");
  const sections = page.getByRole("region").filter({ has: page.getByRole("list") });
  const all = await sections.count();
  expect(all).toBeGreaterThan(1);
  const produce = chips.filter({ hasText: S.sections.produce });
  await produce.click();
  await expect(sections).toHaveCount(1);
  await expect(page.getByRole("region", { name: S.sections.produce })).toBeVisible();
  await expect(page.getByRole("region", { name: S.pantry })).toHaveCount(0);
  await chips.first().click();
  await expect(sections).toHaveCount(all);
});

test("ticks survive a reload and a re-plan; they belong to their range", async ({ page }) => {
  const plan = await planned(page);
  const boxes = page.getByRole("checkbox");
  await boxes.first().click({ force: true });
  await boxes.nth(1).click({ force: true });
  await expect(page.getByText(/ · 2 \/ \d+ bought$/)).toBeVisible();
  await expect.poll(async () => (await getRecords(page, "shoppingTicks")).length).toBe(2);
  const [kept] = (await getRecords(page, "shoppingTicks")) as { itemKey: string }[];

  await page.reload();
  await expect(boxes.first()).toBeChecked();
  await expect(boxes.nth(1)).toBeChecked();
  await expect(boxes.nth(2)).not.toBeChecked();

  await boxes.nth(1).click({ force: true });
  await expect.poll(async () => (await getRecords(page, "shoppingTicks")).length).toBe(1);

  const dates = plan.plan.days.map((d) => d.date);
  await page.goto(`/shopping?from=${dates[0] ?? ""}&to=${dates[0] ?? ""}`);
  await expect(page.getByText(/ · 0 \/ \d+ bought$/)).toBeVisible();

  await page.goto("/week");
  await page.getByRole("button", { name: en.week.newPlan.button }).click();
  await page.getByRole("button", { name: en.week.newPlan.confirm }).click();
  await expect
    .poll(async () => JSON.stringify(await getRecords(page, "plans")))
    .not.toBe(JSON.stringify([plan]));
  await page.goto("/shopping");
  await expect(page.getByTestId("amount").first()).toBeVisible();
  const listed = await page.getByTestId(`item-${kept?.itemKey ?? ""}`).count();
  await expect(page.getByText(new RegExp(` · ${String(listed)} / \\d+ bought$`))).toBeVisible();
  if (listed > 0) {
    await expect(
      page.getByTestId(`item-${kept?.itemKey ?? ""}`).getByRole("checkbox"),
    ).toBeChecked();
  }
  await expectNoAxeViolations(page);
});
