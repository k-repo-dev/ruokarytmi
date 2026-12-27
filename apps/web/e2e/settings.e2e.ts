import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import fi from "../src/locales/fi.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";
import { getRecords, putRecords, seedOnboarded } from "./seed";

const S = en.settings;
const O = en.onboarding;

interface StoredPlan {
  weekStart: string;
  plan: {
    days: { date: string; totals: { kcal: number }; meals: { slot: string; recipeId: string }[] }[];
  };
}

async function storedPlan(page: Page): Promise<StoredPlan> {
  const [plan] = (await getRecords(page, "plans")) as StoredPlan[];
  if (!plan) throw new Error("no plan saved");
  return plan;
}

/** Case A onboarded with a week planned from today, on the Settings page. */
async function open(page: Page): Promise<StoredPlan> {
  await seedOnboarded(page);
  await page.goto("/today");
  await page.getByRole("button", { name: en.today.empty.plan }).click();
  await expect(page.getByRole("region", { name: en.today.meals })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.settings);
  return storedPlan(page);
}

const section = (page: Page, name: "profile" | "goal" | "food") =>
  page.getByRole("region", { name: S[name].title, exact: true });

async function save(page: Page, name: "profile" | "goal" | "food"): Promise<void> {
  await section(page, name).getByRole("button", { name: S.save }).click();
  await expect(section(page, name).getByRole("status")).toHaveText(S.saved);
}

test("a profile change re-plans the week with the new targets; eaten meals stay", async ({
  page,
}) => {
  const before = await open(page);
  const today = before.plan.days[0];
  if (!today) throw new Error("no day");
  const fixed = { [today.date]: { locked: [], eaten: [0] } };
  await putRecords(page, [["plans", before.weekStart, { ...before, fixed }]]);
  await page.reload();
  const profile = section(page, "profile");
  await expect(profile).toContainText("1 eaten or locked meal stays as it is.");
  await profile.getByLabel(O.body.weight).fill("95,5");
  await save(page, "profile");
  const after = await storedPlan(page);
  expect(after.plan.days[0]?.meals[0]).toEqual(today.meals[0]);
  // Case A at 95.5 kg: (955 + 1125 − 150 + 5) × 1.55 × 0.95 = 2849 → 2850 kcal.
  for (const day of after.plan.days.slice(1)) {
    expect(Math.abs(day.totals.kcal - 2850)).toBeLessThanOrEqual(0.05 * 2850);
  }
  await page.goto("/today");
  await expect(page.getByText("/ 2,850 kcal", { exact: false }).first()).toBeVisible();
});

test("an invalid profile shows why and saves nothing", async ({ page }) => {
  const before = await open(page);
  const profile = section(page, "profile");
  await profile.getByRole("textbox", { name: O.body.age }).fill("17");
  await profile.getByRole("button", { name: S.save }).click();
  await expect(profile.getByText(en.profile.ageYears.range)).toBeVisible();
  await expect(profile.getByRole("alert")).toHaveText(O.body.fix);
  await expectNoAxeViolations(page);
  expect(await storedPlan(page)).toEqual(before);
  expect(await getRecords(page, "profile")).toMatchObject([{ profile: { ageYears: 30 } }]);
});

test("a goal change shows the schedule and saves it; axe passes", async ({ page }) => {
  const before = await open(page);
  const goal = section(page, "goal");
  const weeks = goal.getByRole("list", { name: S.goal.schedule }).getByRole("listitem");
  await expect(weeks).toHaveText([/-5%/]);
  await goal.getByRole("radio", { name: O.goal.directions.gain.label }).click({ force: true });
  await goal.getByRole("radio", { name: O.goal.paces.faster.label }).click({ force: true });
  await expect(
    goal.getByRole("radio", { name: O.goal.styles.gradual.label, exact: true }),
  ).toBeChecked();
  await expect(weeks).toHaveText(["Week 10%", "Week 2+5%", "Week 3 onwards+10%"]);
  await goal
    .getByRole("radio", { name: O.goal.styles.viaMaintenance.label })
    .click({ force: true });
  await expect(weeks).toHaveText(["Week 10%", "Week 20%", "Week 3 onwards+10%"]);
  await goal.getByRole("radio", { name: O.goal.styles.gradual.label }).click({ force: true });
  await expectNoAxeViolations(page);
  await save(page, "goal");
  expect(await getRecords(page, "phase")).toEqual([
    { goal: 10, schedule: [0, 5, 10], weekIndex: 0 },
  ]);
  expect((await storedPlan(page)).plan).not.toEqual(before.plan);
  await expect(weeks).toHaveText(["Week 10%", "Week 2+5%", "Week 3 onwards+10%"]);
});

test("pregnancy moves the goal to maintenance", async ({ page }) => {
  await open(page);
  const profile = section(page, "profile");
  await profile
    .getByRole("radiogroup", { name: O.eligibility.pregnant })
    .getByRole("radio", { name: en.common.yes })
    .click({ force: true });
  await expect(profile.getByText(O.eligibility.maintenanceOnly)).toBeVisible();
  await save(page, "profile");
  expect(await getRecords(page, "phase")).toMatchObject([{ goal: 0, schedule: [0] }]);
  await expect(
    section(page, "goal").getByRole("radio", { name: O.goal.directions.maintain.label }),
  ).toBeChecked();
});

test("meals, diet and allergens re-plan the week", async ({ page }) => {
  await open(page);
  const food = section(page, "food");
  await food.getByRole("radio", { name: O.food.diets.vegetarian.label }).click({ force: true });
  await food.getByRole("checkbox", { name: en.allergens.soy }).click({ force: true });
  await food.getByRole("radio", { name: O.food.snackCounts["2"] }).click({ force: true });
  await save(page, "food");
  const after = await storedPlan(page);
  for (const day of after.plan.days) {
    expect(day.meals.map((m) => m.slot)).toEqual([
      "breakfast",
      "lunch",
      "dinner",
      "snack",
      "snack",
    ]);
  }
  expect(await getRecords(page, "settings")).toMatchObject([
    { exclusions: { allergens: ["soy"], diet: "vegetarian" } },
  ]);
  await page.reload();
  await expect(food.getByRole("checkbox", { name: en.allergens.soy })).toBeChecked();
});

test("a save works with the keyboard alone", async ({ page }) => {
  await open(page);
  const batch = section(page, "food").getByRole("checkbox", { name: O.food.batch });
  await batch.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await expect(section(page, "food").getByRole("button", { name: S.save })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(section(page, "food").getByRole("status")).toHaveText(S.saved);
  expect(await getRecords(page, "settings")).toMatchObject([{ batchCooking: true }]);
});

test("the language changes at once and is kept", async ({ page }) => {
  await open(page);
  await page.getByRole("radio", { name: en.language.fi }).click({ force: true });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fi.page.settings);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fi.page.settings);
});
