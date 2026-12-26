import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";
import { getRecords, ONBOARDED, putRecords, seedOnboarded } from "./seed";

const W = en.week;

interface StoredMeal {
  slot: string;
  recipeId: string;
  grams: Record<string, number>;
  pieces: Record<string, number>;
  batchWith?: string;
}

interface StoredPlan {
  weekStart: string;
  plan: {
    days: { date: string; totals: { kcal: number }; status: object; meals: StoredMeal[] }[];
    emptySlots: string[];
  };
  fixed: Record<string, { locked: number[]; eaten: number[] }>;
}

async function storedPlan(page: Page): Promise<StoredPlan> {
  const [plan] = (await getRecords(page, "plans")) as StoredPlan[];
  if (!plan) throw new Error("no plan saved");
  return plan;
}

/** Case A onboarded, with a week planned from today through the Week page's empty state. */
async function planned(page: Page, settings: object = {}): Promise<StoredPlan> {
  await seedOnboarded(page);
  await putRecords(page, [
    ["settings", "current", { ...(ONBOARDED.settings as object), ...settings }],
  ]);
  await page.goto("/week");
  await expect(page.getByRole("heading", { name: W.empty.title })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: en.today.empty.plan }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Week \d+$/);
  return storedPlan(page);
}

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;

test("desktop: 7 day cards with each day's meals and kcal; axe passes", async ({ page }) => {
  test.skip(isPhone(page), "the grid is for wide screens");
  const plan = await planned(page);
  const cards = page.getByRole("region", { name: W.days }).getByRole("article");
  await expect(cards).toHaveCount(7);
  for (const [i, day] of plan.plan.days.entries()) {
    const card = cards.nth(i);
    await expect(card.getByRole("listitem")).toHaveCount(day.meals.length);
    await expect(card).toContainText(
      `${day.totals.kcal.toLocaleString("en", { maximumFractionDigits: 0 })} kcal`,
    );
  }
  await expect(page.getByText("21 December", { exact: false })).toHaveCount(0);
  await expectNoAxeViolations(page);
  await cards.nth(1).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/today\\?date=${plan.plan.days[1]?.date ?? ""}$`));
});

test("phone: the day chips switch the day shown; axe passes", async ({ page }) => {
  test.skip(!isPhone(page), "the chips are for narrow screens");
  const plan = await planned(page);
  const chips = page.getByRole("radiogroup", { name: W.days }).getByRole("radio");
  await expect(chips).toHaveCount(7);
  await expect(chips.first()).toHaveAttribute("aria-checked", "true");
  const third = plan.plan.days[2];
  if (!third) throw new Error("no third day");
  const name = (await chips.nth(2).getAttribute("aria-label")) ?? "";
  await chips.nth(2).click();
  await expect(chips.nth(2)).toHaveAttribute("aria-checked", "true");
  const shown = page.getByRole("region", { name });
  await expect(shown.getByRole("listitem")).toHaveCount(third.meals.length);
  await expect(shown).toContainText(
    `${third.totals.kcal.toLocaleString("en", { maximumFractionDigits: 0 })} kcal`,
  );
  await expectNoAxeViolations(page);
});

test("the Shopping list button opens this week's range", async ({ page }) => {
  const plan = await planned(page);
  const from = plan.plan.days[0]?.date ?? "";
  const to = plan.plan.days[6]?.date ?? "";
  await page.getByRole("link", { name: W.shopping }).click();
  await expect(page).toHaveURL(new RegExp(`/shopping\\?from=${from}&to=${to}$`));
});

/** Day `index` of the stored plan becomes a gap day: kcal −8.4%, protein −16 g. */
async function makeGap(page: Page, plan: StoredPlan, index: number) {
  const days = plan.plan.days.map((d, i) =>
    i === index
      ? {
          ...d,
          totals: { kcal: 2400, proteinG: 160, fatG: 70, carbG: 300 },
          status: { kind: "gap", kcalDiffPct: -8.4, proteinDiffG: -16 },
        }
      : d,
  );
  await putRecords(page, [["plans", plan.weekStart, { ...plan, plan: { ...plan.plan, days } }]]);
  await page.reload();
}

test("a gap day shows its banner with its numbers", async ({ page }) => {
  const plan = await planned(page);
  await makeGap(page, plan, 2);
  if (isPhone(page)) {
    await expect(page.getByRole("note")).toHaveCount(0);
    await page.getByRole("radiogroup", { name: W.days }).getByRole("radio").nth(2).click();
  }
  const banner = page.getByRole("note");
  await expect(banner).toHaveCount(1);
  await expect(banner).toContainText(/ is off target: kcal -8\.4% · Protein -16 g\./);
  await expectNoAxeViolations(page);
  await banner.getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/today\\?date=${plan.plan.days[2]?.date ?? ""}$`));
});

test("New plan names what changes and keeps eaten and locked meals", async ({ page }) => {
  const plan = await planned(page);
  const today = plan.plan.days[0];
  if (!today) throw new Error("no day");
  const fixed = { [today.date]: { locked: [1], eaten: [0] } };
  await putRecords(page, [["plans", plan.weekStart, { ...plan, fixed }]]);
  await page.reload();

  await page.getByRole("button", { name: W.newPlan.button }).click();
  const dialog = page.getByRole("alertdialog", { name: W.newPlan.title });
  await expect(dialog).toContainText("2 eaten or locked meals stay as they are.");
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: en.common.cancel }).click();
  await expect(dialog).toBeHidden();
  expect((await storedPlan(page)).plan).toEqual(plan.plan);

  await page.getByRole("button", { name: W.newPlan.button }).click();
  await dialog.getByRole("button", { name: W.newPlan.confirm }).click();
  await expect
    .poll(async () => (await storedPlan(page)).plan.days.map((d) => d.meals.map((m) => m.recipeId)))
    .not.toEqual(plan.plan.days.map((d) => d.meals.map((m) => m.recipeId)));
  const after = await storedPlan(page);
  expect(after.plan.days[0]?.meals.slice(0, 2)).toEqual(today.meals.slice(0, 2));
  expect(after.fixed).toEqual(fixed);
});

test("New plan works with the keyboard alone", async ({ page }) => {
  const plan = await planned(page);
  const newPlan = page.getByRole("button", { name: W.newPlan.button });
  await newPlan.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(newPlan).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: en.common.cancel })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: W.newPlan.confirm })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await storedPlan(page)).plan).not.toEqual(plan.plan);
});

const dinnerLinks = (plan: StoredPlan) =>
  plan.plan.days.map((d) => d.meals.find((m) => m.slot === "dinner")?.batchWith ?? null);

test("turning batch cooking on and re-planning pairs the dinners", async ({ page }) => {
  const plan = await planned(page);
  expect(dinnerLinks(plan).every((l) => l === null)).toBe(true);
  const dates = plan.plan.days.map((d) => d.date);

  await page.getByRole("checkbox", { name: en.onboarding.food.batch }).click({ force: true });
  const dialog = page.getByRole("alertdialog", { name: W.batchCooking.title });
  await expect(dialog).toContainText(W.batchCooking.on);
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: W.batchCooking.confirm }).click();

  await expect
    .poll(async () => dinnerLinks(await storedPlan(page)))
    .toEqual([dates[1], dates[0], dates[3], dates[2], dates[5], dates[4], null]);
  const after = await storedPlan(page);
  const dinner = (i: number) => after.plan.days[i]?.meals.find((m) => m.slot === "dinner");
  expect({ ...dinner(1), batchWith: null }).toEqual({ ...dinner(0), batchWith: null });
  const [settings] = (await getRecords(page, "settings")) as { batchCooking: boolean }[];
  expect(settings?.batchCooking).toBe(true);
  await expect(page.getByRole("checkbox", { name: en.onboarding.food.batch })).toBeChecked();
  await expect(page.getByText("Dinner · Batch 1/2").first()).toBeAttached();
});

test("turning batch cooking off and keeping the plan saves only the setting", async ({ page }) => {
  const plan = await planned(page, { batchCooking: true });
  await page.getByRole("checkbox", { name: en.onboarding.food.batch }).click({ force: true });
  const dialog = page.getByRole("alertdialog", { name: W.batchCooking.title });
  await expect(dialog).toContainText(W.batchCooking.off);
  await dialog.getByRole("button", { name: W.batchCooking.keep }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("checkbox", { name: en.onboarding.food.batch })).not.toBeChecked();
  const [settings] = (await getRecords(page, "settings")) as { batchCooking: boolean }[];
  expect(settings?.batchCooking).toBe(false);
  expect((await storedPlan(page)).plan).toEqual(plan.plan);
});
