import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import fi from "../src/locales/fi.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";

const o = en.onboarding;

/** Clicks an option card, as a user does, and checks that its radio is now selected. */
async function choose(page: Page, group: string, option: string) {
  const radios = page.getByRole("radiogroup", { name: group });
  await radios.getByText(option, { exact: true }).click();
  await expect(radios.getByRole("radio", { name: option })).toBeChecked();
}

async function answer(page: Page, question: string, choice: "Yes" | "No") {
  await choose(page, question, choice);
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
