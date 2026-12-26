import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import fi from "../src/locales/fi.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";
import { getRecords, ONBOARDED, putRecords, seedOnboarded } from "./seed";

const T = en.today;

interface StoredMeal {
  slot: string;
  recipeId: string;
  grams: Record<string, number>;
  pieces: Record<string, number>;
  batchWith?: string;
}

interface StoredPlan {
  weekStart: string;
  plan: { days: { date: string; totals: { kcal: number }; status: object; meals: StoredMeal[] }[] };
  fixed: Record<string, { locked: number[]; eaten: number[] }>;
}

async function storedPlan(page: Page): Promise<StoredPlan> {
  const [plan] = (await getRecords(page, "plans")) as StoredPlan[];
  if (!plan) throw new Error("no plan saved");
  return plan;
}

const mealCards = (page: Page) => page.getByRole("region", { name: T.meals }).getByRole("article");

/** Swaps a meal for the first candidate and waits until the stored meal has changed. */
async function swapFirst(page: Page, mealIndex: number) {
  const before = (await storedPlan(page)).plan.days[0]?.meals[mealIndex]?.recipeId;
  await mealCards(page).nth(mealIndex).getByRole("button", { name: T.actions.swap }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("listitem").first().getByRole("button").click();
  await expect(dialog).toBeHidden();
  await expect
    .poll(async () => (await storedPlan(page)).plan.days[0]?.meals[mealIndex]?.recipeId)
    .not.toBe(before);
}

/** Case A onboarded, with a week planned from today through the empty state's button. */
async function planned(page: Page, settings: object = {}): Promise<StoredPlan> {
  await seedOnboarded(page);
  await putRecords(page, [
    ["settings", "current", { ...(ONBOARDED.settings as object), ...settings }],
  ]);
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: T.empty.title })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: T.empty.plan }).click();
  await expect(page.getByRole("region", { name: T.card.label })).toBeVisible();
  return storedPlan(page);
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
  // English texts are the originals (R4): no card says "AI-translated", reviewed or not.
  await expect(page.getByText(T.meal.aiTranslated, { exact: false })).toHaveCount(0);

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

test("eaten persists across a reload", async ({ page }) => {
  await planned(page);
  const eaten = mealCards(page).first().getByRole("checkbox", { name: T.actions.eaten });
  await eaten.click({ force: true });
  await expect(eaten).toBeChecked();
  await expect.poll(async () => (await storedPlan(page)).fixed).not.toEqual({});
  await page.reload();
  await expect(
    mealCards(page).first().getByRole("checkbox", { name: T.actions.eaten }),
  ).toBeChecked();
  await expect(mealCards(page).first()).toContainText(T.meal.eaten.toUpperCase(), {
    ignoreCase: true,
  });
  await expect(mealCards(page).first().getByRole("button", { name: T.actions.swap })).toHaveCount(
    0,
  );
});

test("a swap changes the meal and the totals but not an eaten meal", async ({ page }) => {
  const plan = await planned(page);
  const before = plan.plan.days[0];
  if (!before) throw new Error("no day");
  await mealCards(page)
    .first()
    .getByRole("checkbox", { name: T.actions.eaten })
    .click({ force: true });
  await expect.poll(async () => (await storedPlan(page)).fixed[before.date]?.eaten).toEqual([0]);
  await expect(mealCards(page).first().getByRole("button", { name: T.actions.swap })).toHaveCount(
    0,
  );
  const eatenText = await mealCards(page).first().textContent();

  await swapFirst(page, 1);
  const after = (await storedPlan(page)).plan.days[0];
  expect(after?.meals[0]).toEqual(before.meals[0]);
  expect(after?.meals[1]?.recipeId).not.toBe(before.meals[1]?.recipeId);
  expect(after?.totals.kcal).not.toBe(before.totals.kcal);
  await expect(mealCards(page).first()).toHaveText(eatenText ?? "");
});

test("a locked meal survives a swap elsewhere", async ({ page }) => {
  const plan = await planned(page);
  const before = plan.plan.days[0];
  if (!before) throw new Error("no day");
  const lock = mealCards(page).first().getByRole("button", { name: T.actions.lock });
  await lock.click();
  await expect(
    mealCards(page).first().getByRole("button", { name: T.actions.locked }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(mealCards(page).first().getByRole("button", { name: T.actions.swap })).toHaveCount(
    0,
  );
  await swapFirst(page, 1);
  expect((await storedPlan(page)).plan.days[0]?.meals[0]).toEqual(before.meals[0]);
});

test("swapping a batch-cooked dinner unlinks both days", async ({ page }) => {
  const plan = await planned(page, { batchCooking: true });
  const dinner = plan.plan.days[0]?.meals.findIndex((m) => m.slot === "dinner") ?? -1;
  expect(plan.plan.days[0]?.meals[dinner]?.batchWith).toBe(plan.plan.days[1]?.date);
  await swapFirst(page, dinner);
  const after = await storedPlan(page);
  for (const day of after.plan.days.slice(0, 2)) {
    expect(day.meals.every((m) => m.batchWith === undefined)).toBe(true);
  }
});

test("swap works with the keyboard alone, and the dialog passes axe", async ({ page }) => {
  const plan = await planned(page);
  const swap = mealCards(page).nth(1).getByRole("button", { name: T.actions.swap });
  await swap.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(swap).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("listitem").first().getByRole("button")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect
    .poll(async () => (await storedPlan(page)).plan.days[0]?.meals[1]?.recipeId)
    .not.toBe(plan.plan.days[0]?.meals[1]?.recipeId);
});

test("in Finnish, the unreviewed library cards say they are AI-translated", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("ruokarytmi.language", "fi");
  });
  await seedOnboarded(page);
  await page.goto("/today");
  await page.getByRole("button", { name: fi.today.empty.plan }).click();
  const cards = page.getByRole("region", { name: fi.today.meals }).getByRole("article");
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  for (let i = 0; i < count; i++) {
    await expect(cards.nth(i)).toContainText(fi.today.meal.aiTranslated, { ignoreCase: true });
  }
});
