import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import fi from "../src/locales/fi.json" with { type: "json" };
import sv from "../src/locales/sv.json" with { type: "json" };
import { LANGUAGE_STORAGE_KEY } from "../src/language";
import { PAGES } from "../src/routes";
import { expectNoAxeViolations } from "./axe";
import { seedOnboarded } from "./seed";

const LOCALES = { fi, sv, en };

test.beforeEach(async ({ page }) => {
  await seedOnboarded(page);
});

/** Starts the page with a saved language, as if chosen on an earlier visit. */
async function useLanguage(page: Page, language: keyof typeof LOCALES): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    [LANGUAGE_STORAGE_KEY, language] as const,
  );
}

for (const [language, strings] of Object.entries(LOCALES)) {
  test(`every route shows its heading in ${language}`, async ({ page }) => {
    await useLanguage(page, language as keyof typeof LOCALES);
    for (const p of PAGES.filter((p) => p.key !== "onboarding")) {
      await page.goto(p.path);
      // The Shopping tab's short label heads the page in full ("Shopping list").
      const heading = p.key === "shopping" ? strings.page.shoppingList : strings.page[p.key];
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
      await expect(page.locator("html")).toHaveAttribute("lang", language);
    }
  });
}

test("the root path opens Today", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.today);
});

test("the tab bar shows only on the phone, the top bar only on the desktop", async ({
  page,
}, info) => {
  await page.goto("/today");
  const phone = info.project.name === "phone";
  await expect(page.getByTestId("tab-bar")).toBeVisible({ visible: phone });
  await expect(page.getByTestId("phone-header")).toBeVisible({ visible: phone });
  await expect(page.getByTestId("top-bar")).toBeVisible({ visible: !phone });
});

test("tabs and the header links navigate", async ({ page }, info) => {
  await page.goto("/today");
  const nav = page.getByTestId(info.project.name === "phone" ? "tab-bar" : "top-bar");
  await nav.getByRole("link", { name: en.page.week }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.week);
  const side = page.getByTestId(info.project.name === "phone" ? "phone-header" : "top-bar");
  await side.getByRole("link", { name: en.page.settings }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.settings);
});

test("the browser language picks the UI language: Swedish for sv-FI", async ({ browser }) => {
  const context = await browser.newContext({ locale: "sv-FI" });
  const page = await context.newPage();
  await seedOnboarded(page);
  await page.goto("/week");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(sv.page.week);
  await context.close();
});

test("the language switch persists across reloads", async ({ page }) => {
  await page.goto("/week");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.week);
  await page.getByLabel(en.language.label).selectOption("fi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fi.page.week);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(fi.page.week);
  await expect(page.locator("html")).toHaveAttribute("lang", "fi");
});

for (const language of Object.keys(LOCALES)) {
  test(`no route scrolls sideways in ${language}`, async ({ page }, info) => {
    await useLanguage(page, language as keyof typeof LOCALES);
    // The phone project also checks a narrow 360 px phone.
    const widths = info.project.name === "phone" ? [page.viewportSize()?.width ?? 412, 360] : [0];
    for (const width of widths) {
      if (width > 0) await page.setViewportSize({ width, height: 800 });
      for (const p of PAGES) {
        await page.goto(p.path);
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${p.path} at ${String(width || "desktop")} px`).toBe(0);
      }
    }
  });
}

for (const p of PAGES) {
  test(`axe finds no violations on ${p.path}`, async ({ page }) => {
    await page.goto(p.path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}
