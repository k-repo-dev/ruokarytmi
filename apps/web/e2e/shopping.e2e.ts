import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import fi from "../src/locales/fi.json" with { type: "json" };
import sv from "../src/locales/sv.json" with { type: "json" };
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

const LOCALES = { fi, sv, en } as const;

/** Records what the page copies and shares, instead of the real clipboard and share sheet. */
async function captureOutput(page: Page, withShare: boolean) {
  await page.addInitScript((share) => {
    const w = window as unknown as { copied?: string; shared?: ShareData };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (text: string) => {
          w.copied = text;
          return Promise.resolve();
        },
      },
    });
    if (share) {
      Object.defineProperty(navigator, "share", {
        value: (data: ShareData) => {
          w.shared = data;
          return Promise.resolve();
        },
      });
    }
  }, withShare);
}

for (const [lang, L] of Object.entries(LOCALES)) {
  test(`the copied text has the list's format in ${lang}`, async ({ page }) => {
    await captureOutput(page, false);
    await planned(page);
    await page.addInitScript((l) => {
      localStorage.setItem("ruokarytmi.language", l);
    }, lang);
    await page.reload();
    await page.getByRole("button", { name: L.shopping.copyButton }).click();
    await expect(page.getByRole("status")).toHaveText(L.shopping.copied);
    const text = await page.evaluate(() => (window as unknown as { copied: string }).copied);
    const blocks = text.split("\n\n");

    const title = L.shopping.copy.title.replace("{{dates}}", "");
    expect(blocks[0]).toMatch(new RegExp(`^${title}\\S+ \\S+( \\S+)?–\\S+ \\S+( \\S+)?$`));
    const pantry = L.shopping.copy.pantry.replace("{{items}}", "");
    expect(blocks.at(-1)?.startsWith(pantry)).toBe(true);

    const sections = blocks.slice(1, -1);
    const shown = page.getByRole("region").filter({ has: page.getByRole("list") });
    await expect(shown).toHaveCount(sections.length);
    for (const [i, block] of sections.entries()) {
      const [heading, ...items] = block.split("\n");
      const region = shown.nth(i);
      await expect(region.getByRole("heading")).toHaveText(heading ?? "");
      await expect(region.getByRole("listitem")).toHaveCount(items.length);
      for (const [j, line] of items.entries()) {
        expect(line).toMatch(/^- .+ [\d\s,]+ g$|^- .+ \d+ \S+ \([\d\s,]+ g\)$/);
        const name = await region.getByTestId("item-name").nth(j).textContent();
        expect(line.startsWith(`- ${name ?? ""} `)).toBe(true);
      }
    }
  });
}

test("Share is hidden without navigator.share; with it, it shares the copied text", async ({
  page,
}) => {
  await planned(page);
  await expect(page.getByRole("button", { name: S.share })).toHaveCount(0);

  await captureOutput(page, true);
  await page.reload();
  await page.getByRole("button", { name: S.copyButton }).click();
  await page.getByRole("button", { name: S.share }).click();
  const { copied, shared } = await page.evaluate(() => {
    const w = window as unknown as { copied: string; shared: ShareData };
    return { copied: w.copied, shared: w.shared };
  });
  expect(shared.text).toBe(copied);
  expect(shared.title).toBe(en.page.shoppingList);
  await expectNoAxeViolations(page);
});

test("the print view hides navigation and controls but keeps the boxes", async ({ page }) => {
  await planned(page);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation")).toHaveCount(0);
  for (const name of [S.copyButton, S.print]) {
    await expect(page.getByRole("button", { name })).toBeHidden();
  }
  await expect(page.getByRole("radiogroup")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/^Shopping list \S+ \d+ \S+–\S+ \d+ \S+$/)).toBeVisible();
  const box = page.getByRole("listitem").first().locator("span[aria-hidden=true]");
  await expect(box).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await expect(page.getByRole("button", { name: S.print })).toBeVisible();
  await expect(page.getByText(/^Shopping list \S+ \d+ \S+–/)).toBeHidden();
});
