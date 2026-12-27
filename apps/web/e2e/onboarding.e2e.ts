import { expect, type Locator, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import fi from "../src/locales/fi.json" with { type: "json" };
import sv from "../src/locales/sv.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";

const o = en.onboarding;

/** Clicks an option card, as a user does, and checks that its radio is now selected. */
async function choose(page: Page, group: string, option: string) {
  const radios = page.getByRole("radiogroup", { name: group });
  await radios.getByText(option, { exact: true }).click();
  await expect(radios.getByRole("radio", { name: option, exact: true })).toBeChecked();
}

type Strings = typeof en;

async function answer(page: Page, question: string, choice: "Yes" | "No", L: Strings = en) {
  await choose(page, question, choice === "Yes" ? L.common.yes : L.common.no);
}

test("welcome: the language choice switches the UI at once", async ({ page }) => {
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(o.welcome.title);
  await expect(page.getByText(o.welcome.notMedical)).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole("radiogroup", { name: en.language.label }).getByText("Suomi").click();
  await expect(
    page.getByRole("radiogroup", { name: fi.language.label }).getByRole("radio", { name: "Suomi" }),
  ).toBeChecked();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fi.onboarding.welcome.title);
  await expect(page.locator("html")).toHaveAttribute("lang", "fi");
});

test("eligibility: unanswered stops, the professional notice shows, under 18 is blocked", async ({
  page,
}) => {
  await page.goto("/onboarding");
  await page.getByRole("button", { name: o.continue }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(o.eligibility.title);
  await expect(
    page.getByText(o.progress.replace("{{step}}", "2").replace("{{count}}", "5")),
  ).toBeVisible();

  await page.getByRole("button", { name: o.continue }).click();
  await expect(page.getByRole("alert")).toHaveText(o.eligibility.unanswered);

  await answer(page, o.eligibility.medical, "Yes");
  await expect(page.getByText(o.eligibility.professional)).toBeVisible();
  await answer(page, o.eligibility.pregnant, "Yes");
  await expect(page.getByText(o.eligibility.maintenanceOnly)).toBeVisible();
  await expectNoAxeViolations(page);

  await answer(page, o.eligibility.adult, "No");
  await page.getByRole("button", { name: o.continue }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(o.blocked.title);
  await expect(page.getByRole("button", { name: o.continue })).toHaveCount(0);
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: o.back }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(o.eligibility.title);
});

test("welcome and eligibility work with the keyboard alone", async ({ page }) => {
  await page.goto("/onboarding");
  const continueButton = page.getByRole("button", { name: o.continue });
  await continueButton.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  // Tab into each yes/no group; Space picks the focused "Yes", ArrowRight moves to "No".
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("radiogroup", { name: o.eligibility.adult }).getByRole("radio", { name: "Yes" }),
  ).toBeChecked();
  await expect(
    page
      .getByRole("radiogroup", { name: o.eligibility.pregnant })
      .getByRole("radio", { name: "No" }),
  ).toBeChecked();
  await expect(
    page
      .getByRole("radiogroup", { name: o.eligibility.medical })
      .getByRole("radio", { name: "No" }),
  ).toBeChecked();
});

/** Welcome and eligibility answered "adult, not pregnant, no history". */
async function toBodyStep(page: Page) {
  await page.goto("/onboarding");
  await page.getByRole("button", { name: o.continue }).click();
  await answer(page, o.eligibility.adult, "Yes");
  await answer(page, o.eligibility.pregnant, "No");
  await answer(page, o.eligibility.medical, "No");
  await page.getByRole("button", { name: o.continue }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(o.body.title);
}

test("body: errors show per field after Continue; 79,6 kg is accepted", async ({ page }) => {
  await toBodyStep(page);
  await page.getByRole("button", { name: o.continue }).click();
  await expect(page.getByRole("alert").filter({ hasText: o.body.fix })).toBeVisible();
  for (const message of [
    en.profile.sex.invalid,
    en.profile.ageYears.invalid,
    en.profile.heightCm.invalid,
    en.profile.weightKg.invalid,
    en.profile.activity.invalid,
  ]) {
    await expect(page.getByText(message)).toBeVisible();
  }
  await expectNoAxeViolations(page);

  await choose(page, o.body.sex, o.body.sexes.male);
  await page.getByRole("textbox", { name: o.body.age }).fill("17");
  await page.getByRole("textbox", { name: o.body.height }).fill("180");
  await page.getByRole("textbox", { name: o.body.weight }).fill("79,6");
  await choose(page, o.body.activity, o.body.activities.moderate.label);
  await expect(page.getByText(en.profile.ageYears.range)).toBeVisible();
  await expect(page.getByText(en.profile.weightKg.invalid)).toHaveCount(0);
  await expect(page.getByText(o.body.activities.moderate.example)).toBeVisible();

  await page.getByRole("textbox", { name: o.body.age }).fill("30");
  await expect(page.getByText(en.profile.ageYears.range)).toHaveCount(0);
});

interface Person {
  sex: keyof typeof o.body.sexes;
  age: string;
  height: string;
  weight: string;
  activity: keyof typeof o.body.activities;
  pregnant?: boolean;
}

const CASE_A: Person = {
  sex: "male",
  age: "30",
  height: "180",
  weight: "80",
  activity: "moderate",
};
const CASE_D: Person = {
  sex: "female",
  age: "75",
  height: "155",
  weight: "50",
  activity: "sedentary",
};

/** Steps 1–3 filled in for a person, ending on the goal step, in the language of `L`. */
async function toGoalStep(page: Page, person: Person, L: Strings = en) {
  const b = L.onboarding.body;
  const e = L.onboarding.eligibility;
  await page.goto("/onboarding");
  if (L !== en) {
    const label = L.language[L === fi ? "fi" : "sv"];
    await page.getByRole("radiogroup", { name: en.language.label }).getByText(label).click();
  }
  await page.getByRole("button", { name: L.onboarding.continue }).click();
  await answer(page, e.adult, "Yes", L);
  await answer(page, e.pregnant, person.pregnant ? "Yes" : "No", L);
  await answer(page, e.medical, "No", L);
  await page.getByRole("button", { name: L.onboarding.continue }).click();
  await choose(page, b.sex, b.sexes[person.sex]);
  await page.getByRole("textbox", { name: b.age }).fill(person.age);
  await page.getByRole("textbox", { name: b.height }).fill(person.height);
  await page.getByRole("textbox", { name: b.weight }).fill(person.weight);
  await choose(page, b.activity, b.activities[person.activity].label);
  await page.getByRole("button", { name: L.onboarding.continue }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(L.onboarding.goal.title);
}

const radio = (page: Page, group: string, name: string) =>
  page.getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: true });

test("goal: case A shows 1,780 / 2,759 / 2,620 in the estimate panel", async ({ page }) => {
  await toGoalStep(page, CASE_A);
  const panel = page.getByRole("complementary", { name: o.estimate.title });
  await expect(panel).toContainText("1,780 kcal");
  await expect(panel).toContainText("2,759 kcal");
  await choose(page, o.goal.goal, o.goal.directions.lose.label);
  await choose(page, o.goal.recent, o.goal.recents.maintaining);
  await expect(panel).toContainText("Your target (-5%)2,620 kcal");
  await expect(panel).toContainText("176 g");
  await expect(panel).toContainText("73 g");
  await expect(page.getByRole("radiogroup", { name: o.goal.style })).toHaveCount(0);
  await expectNoAxeViolations(page);

  await choose(page, o.goal.pace, o.goal.paces.faster.label);
  await choose(page, o.goal.recent, o.goal.recents.gaining);
  await expect(radio(page, o.goal.style, o.goal.styles.gradual.label)).toBeChecked();
  await expect(panel).toContainText("First week (0%)2,760 kcal");
});

test("goal: case D has the deficits disabled, with the reason", async ({ page }) => {
  await toGoalStep(page, CASE_D);
  await expect(radio(page, o.goal.goal, o.goal.directions.lose.label)).toBeDisabled();
  await expect(page.getByText(o.goal.floorReason.replace("{{kcal}}", "1,200"))).toBeVisible();
  await expect(radio(page, o.goal.goal, o.goal.directions.maintain.label)).toBeEnabled();
  await expect(radio(page, o.goal.goal, o.goal.directions.gain.label)).toBeEnabled();
  await expectNoAxeViolations(page);
});

test("goal: pregnant or breastfeeding offers only maintenance", async ({ page }) => {
  await toGoalStep(page, { ...CASE_A, pregnant: true });
  await expect(radio(page, o.goal.goal, o.goal.directions.lose.label)).toBeDisabled();
  await expect(radio(page, o.goal.goal, o.goal.directions.gain.label)).toBeDisabled();
  await expect(page.getByText(o.goal.pregnantReason)).toHaveCount(2);
  await expect(radio(page, o.goal.goal, o.goal.directions.maintain.label)).toBeEnabled();
  await expect(radio(page, o.goal.goal, o.goal.directions.unsure.label)).toBeEnabled();
});

/** Steps 1–4 for case A, losing at a comfortable pace from maintenance; ends on the food step. */
async function toFoodStep(page: Page, L: Strings = en) {
  const g = L.onboarding.goal;
  await toGoalStep(page, CASE_A, L);
  await choose(page, g.goal, g.directions.lose.label);
  await choose(page, g.recent, g.recents.maintaining);
  await page.getByRole("button", { name: L.onboarding.continue }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(L.onboarding.food.title);
}

test("food: vegan without soy warns that no breakfast fits, before the plan is made", async ({
  page,
}) => {
  await toFoodStep(page);
  const notice = page.getByTestId("empty-slots");
  await choose(page, o.food.diet, o.food.diets.vegan.label);
  await expect(notice).toHaveCount(0);
  await page.getByRole("checkbox", { name: en.allergens.soy }).click({ force: true });
  await expect(notice).toHaveText(
    "No recipe fits your choices for: breakfast. Your other meals are made larger, but may not make up for all of it.",
  );
  await expectNoAxeViolations(page);
});

test("case A: Create my plan saves everything and Today shows the 2,620 kcal target", async ({
  page,
}) => {
  await toFoodStep(page);
  await expect(page.getByText(o.food.mayContain)).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole("checkbox", { name: en.slots.breakfast }).click({ force: true });
  await choose(page, o.food.snacks, o.food.snackCounts["0"]);
  await page.getByRole("button", { name: o.food.create }).click();
  await expect(page.getByRole("alert").filter({ hasText: o.food.slotCount })).toBeVisible();
  await choose(page, o.food.snacks, o.food.snackCounts["1"]);
  await choose(page, o.food.diet, o.food.diets.vegetarian.label);
  await page.getByRole("checkbox", { name: en.allergens.milk }).click({ force: true });
  await expect(page.getByRole("checkbox", { name: en.allergens.milk })).toBeChecked();

  await page.getByRole("button", { name: o.food.create }).click();
  await expect(page).toHaveURL(/\/today$/);
  const card = page.getByRole("region", { name: en.today.card.label });
  await expect(card).toContainText("/ 2,620 kcal planned");
  await expect(card).toContainText("/ 176 g");
  await expectNoAxeViolations(page);

  const saved = await page.evaluate(
    () =>
      new Promise<unknown[]>((resolve) => {
        const open = indexedDB.open("ruokarytmi");
        open.onsuccess = () => {
          const tx = open.result.transaction(["settings", "plans"]);
          const settings = tx.objectStore("settings").get("current");
          const plans = tx.objectStore("plans").getAll();
          tx.oncomplete = () => {
            open.result.close();
            resolve([settings.result, plans.result]);
          };
        };
      }),
  );
  expect(saved[0]).toEqual({
    slots: ["lunch", "dinner", "snack"],
    exclusions: { allergens: ["milk"], diet: "vegetarian" },
    batchCooking: false,
    transitionStyle: "gradual",
  });
  expect(saved[1]).toHaveLength(1);

  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/today$/);
});

test("with no profile every page opens onboarding", async ({ page }) => {
  for (const path of ["/", "/today", "/week", "/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/onboarding$/);
  }
});

for (const L of [fi, sv, en]) {
  test(`the food step shows the "may contain" line: ${L.onboarding.food.title}`, async ({
    page,
  }) => {
    await toFoodStep(page, L);
    await expect(page.getByText(L.onboarding.food.mayContain)).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

/** Presses Tab until `target` (or, for a group, something inside it) has focus. */
async function tabTo(page: Page, target: Locator, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el.contains(document.activeElement))) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("Not reachable with Tab");
}

/** Picks a radio with the keyboard: Tab into its group, then arrow keys. */
async function keyChoose(page: Page, group: string, option: string) {
  const radios = page.getByRole("radiogroup", { name: group });
  const target = radios.getByRole("radio", { name: option, exact: true });
  await tabTo(page, radios);
  for (let i = 0; i < 8 && !(await target.isChecked()); i++) {
    await page.keyboard.press(i === 0 ? "Space" : "ArrowDown");
  }
  await expect(target).toBeChecked();
}

async function keyPress(page: Page, button: string) {
  await tabTo(page, page.getByRole("button", { name: button }));
  await page.keyboard.press("Enter");
}

async function keyType(page: Page, field: string, text: string) {
  await tabTo(page, page.getByRole("textbox", { name: field }));
  await page.keyboard.type(text);
}

test("the whole flow works with the keyboard alone", async ({ page }) => {
  await page.goto("/onboarding");
  await keyPress(page, o.continue);
  await keyChoose(page, o.eligibility.adult, "Yes");
  await keyChoose(page, o.eligibility.pregnant, "No");
  await keyChoose(page, o.eligibility.medical, "No");
  await keyPress(page, o.continue);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(o.body.title);
  await keyChoose(page, o.body.sex, o.body.sexes.male);
  await keyType(page, o.body.age, "30");
  await keyType(page, o.body.height, "180");
  await keyType(page, o.body.weight, "80");
  await keyChoose(page, o.body.activity, o.body.activities.moderate.label);
  await keyPress(page, o.continue);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(o.goal.title);
  await keyChoose(page, o.goal.goal, o.goal.directions.lose.label);
  await keyChoose(page, o.goal.recent, o.goal.recents.maintaining);
  await keyPress(page, o.continue);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(o.food.title);
  await tabTo(page, page.getByRole("checkbox", { name: en.allergens.peanuts }));
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: en.allergens.peanuts })).toBeChecked();
  await keyPress(page, o.food.create);
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("region", { name: en.today.card.label })).toContainText(
    "/ 2,620 kcal planned",
  );
});
