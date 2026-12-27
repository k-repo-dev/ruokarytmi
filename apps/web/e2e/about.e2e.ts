import { expect, test } from "@playwright/test";
import { LANGUAGE_STORAGE_KEY } from "../src/language";
import en from "../src/locales/en.json" with { type: "json" };
import { seedOnboarded } from "./seed";

const ATTRIBUTION = {
  en: "Nutrition data: Fineli®, Finnish Institute for Health and Welfare (THL), release 20.0, CC BY 4.0",
  fi: "Ravintoainetiedot: Fineli®, Terveyden ja hyvinvoinnin laitos (THL), julkaisu 20.0, CC BY 4.0",
  sv: "Näringsdata: Fineli®, Institutet för hälsa och välfärd (THL), version 20.0, CC BY 4.0",
};

for (const [language, text] of Object.entries(ATTRIBUTION)) {
  test(`About shows the attribution in ${language}`, async ({ page }) => {
    await page.addInitScript(
      ([key, value]) => {
        localStorage.setItem(key, value);
      },
      [LANGUAGE_STORAGE_KEY, language] as const,
    );
    await seedOnboarded(page);
    await page.goto("/about");
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.getByTestId("attribution")).toHaveText(text);
  });
}

test("Settings leads to About, the calculation page and the repo", async ({ page }) => {
  await seedOnboarded(page);
  await page.goto("/settings");
  await page.getByRole("link", { name: en.about.link }).click();
  await expect(page.getByRole("heading", { name: en.about.medicalTitle })).toBeVisible();
  await expect(page.getByRole("link", { name: en.about.repo })).toHaveAttribute(
    "href",
    "https://github.com/k-repo-dev/ruokarytmi",
  );
  await page.getByRole("link", { name: en.page.calculation }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.calculation);
  // Reference case A (#2, #3).
  await expect(page.getByTestId("example").getByRole("listitem")).toHaveText([
    "Resting energy use: 1,780 kcal",
    "Daily energy use: 2,759 kcal",
    "Daily target: 2,620 kcal",
    /^Protein 176 g, fat 73 g, carbs \d+ g$/,
  ]);
});
