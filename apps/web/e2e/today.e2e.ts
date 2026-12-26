import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";
import { getRecords, putRecords, seedOnboarded } from "./seed";

const T = en.today;

interface StoredPlan {
  weekStart: string;
  plan: { days: { date: string; totals: object; status: object }[] };
}

/** Case A onboarded, with a week planned from today through the empty state's button. */
async function planned(page: Page): Promise<StoredPlan> {
  await seedOnboarded(page);
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: T.empty.title })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: T.empty.plan }).click();
  await expect(page.getByRole("region", { name: T.card.label })).toBeVisible();
  const [plan] = (await getRecords(page, "plans")) as StoredPlan[];
  if (!plan) throw new Error("no plan saved");
  return plan;
}

test("the targets card shows the day against the targets, and axe passes", async ({ page }) => {
  const plan = await planned(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.today);
  expect(plan.plan.days).toHaveLength(7);
  const card = page.getByRole("region", { name: T.card.label });
  await expect(card).toContainText("/ 2,620 kcal planned");
  await expect(card).toContainText("Limits: kcal ±5%, protein ±10 g");
  await expect(card).toContainText("/ 176 g");
  await expect(card).toContainText("/ 73 g");
  await expect(card).toContainText("/ 315 g");
  await expectNoAxeViolations(page);
});

test("a gap day shows its numbers in the warning style", async ({ page }) => {
  const plan = await planned(page);
  const [first, ...rest] = plan.plan.days;
  if (!first) throw new Error("empty plan");
  const gap = {
    ...first,
    totals: { kcal: 2400, proteinG: 160, fatG: 70, carbG: 300 },
    status: { kind: "gap", kcalDiffPct: -8.4, proteinDiffG: -16 },
  };
  await putRecords(page, [
    ["plans", plan.weekStart, { ...plan, plan: { ...plan.plan, days: [gap, ...rest] } }],
  ]);
  await page.reload();
  const card = page.getByRole("region", { name: T.card.label });
  await expect(card).toContainText("2,400");
  await expect(page.getByTestId("day-status")).toHaveText(
    "Off target · kcal -8.4% · protein -16 g",
  );
  await expect(card).toContainText("160 / 176 g");
  await expectNoAxeViolations(page);
});

test("previous and next move through the planned days", async ({ page }) => {
  const plan = await planned(page);
  const [today, tomorrow] = plan.plan.days.map((d) => d.date);
  await expect(page.getByRole("link", { name: /^Previous day/ })).toHaveCount(0);
  await page.getByRole("link", { name: /^Next day/ }).click();
  await expect(page).toHaveURL(new RegExp(`/today\\?date=${String(tomorrow)}$`));
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(en.page.today);
  await page.getByRole("link", { name: /^Previous day/ }).click();
  await expect(page).toHaveURL(new RegExp(`/today\\?date=${String(today)}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.today);
});

test("meal cards show the recipe, chips, ingredient rows and steps; the footer has the notes", async ({
  page,
}) => {
  const plan = await planned(page);
  const meals = page.getByRole("region", { name: T.meals }).getByRole("article");
  const first = plan.plan.days[0] as unknown as { meals: { slot: string }[] };
  await expect(meals).toHaveCount(first.meals.length);
  const card = meals.first();
  await expect(card.getByRole("heading", { level: 2 })).not.toBeEmpty();
  await expect(card).toContainText(/\d kcal/);
  await expect(card).toContainText(/\d g protein/);
  await expect(
    card.getByRole("list", { name: T.meal.ingredients }).getByRole("listitem").first(),
  ).toBeVisible();
  // The library's English texts aren't reviewed yet (#15), so every card says so.
  await expect(card).toContainText(T.meal.aiTranslated.toUpperCase(), { ignoreCase: true });

  const steps = card.getByRole("list").nth(1);
  await expect(steps).toBeHidden();
  await card.getByText(T.meal.howTo).click();
  await expect(steps).toBeVisible();

  await expect(page.getByText(T.footer.weights)).toBeVisible();
  await expect(page.getByText(T.footer.mayContain)).toBeVisible();
  await expect(
    page.getByText(/^Nutrition data: Fineli®.*release 20\.0, CC BY 4\.0$/),
  ).toBeVisible();
  await expectNoAxeViolations(page);
});
