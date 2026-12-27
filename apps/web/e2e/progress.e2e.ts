import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";
import { getRecords, putRecords, seedOnboarded } from "./seed";

const P = en.progress;

/** The browser's local date `days` ago, as YYYY-MM-DD. */
function daysAgo(page: Page, days: number): Promise<string> {
  return page.evaluate((n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    const pad = (v: number) => String(v).padStart(2, "0");
    return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }, days);
}

/** Case A onboarded, with weigh-ins given as [days ago, kg], on the Progress page. */
async function open(page: Page, weighIns: [daysAgo: number, kg: number][] = []): Promise<void> {
  await seedOnboarded(page);
  const records: [string, string, unknown][] = [];
  for (const [days, kg] of weighIns) {
    const date = await daysAgo(page, days);
    records.push(["weighIns", date, { date, kg }]);
  }
  if (records.length > 0) await putRecords(page, records);
  await page.goto("/progress");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.page.progress);
}

const rows = (page: Page) => page.getByRole("region", { name: P.list.title }).getByRole("listitem");

test("logging with the keyboard: 79,6 is saved for today and replaced by a second one", async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole("heading", { name: P.empty.title })).toBeVisible();
  await expectNoAxeViolations(page);
  const field = page.getByLabel(P.log.label);
  await field.focus();
  await page.keyboard.type("79,6");
  await page.keyboard.press("Enter");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("79.6 kg");
  await expect(page.getByRole("status")).toHaveText("Saved: 79.6 kg today.");
  await expect(field).toHaveValue("");
  await field.fill("80.1");
  await page.getByRole("button", { name: P.log.submit }).click();
  await expect(rows(page)).toContainText("80.1 kg");
  await expect(rows(page)).toHaveCount(1);
  expect(await getRecords(page, "weighIns")).toEqual([{ date: await daysAgo(page, 0), kg: 80.1 }]);
  await expectNoAxeViolations(page);
});

test("a weight that isn't valid shows why and saves nothing", async ({ page }) => {
  await open(page);
  const field = page.getByLabel(P.log.label);
  await field.fill("796");
  await field.press("Enter");
  await expect(page.getByText(en.profile.weightKg.range)).toBeVisible();
  await expectNoAxeViolations(page);
  await field.fill("abc");
  await field.press("Enter");
  await expect(page.getByText(en.profile.weightKg.invalid)).toBeVisible();
  expect(await getRecords(page, "weighIns")).toEqual([]);
});

test("a weigh-in can be edited and deleted", async ({ page }) => {
  await open(page, [
    [1, 80],
    [0, 79],
  ]);
  await expect(rows(page)).toHaveCount(2);
  await rows(page).nth(1).getByRole("button", { name: P.list.edit }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel(P.weight)).toHaveValue("80");
  await expectNoAxeViolations(page);
  await dialog.getByLabel(P.weight).fill("80,4");
  await dialog.getByRole("button", { name: P.list.save }).click();
  await expect(rows(page).nth(1)).toContainText("80.4 kg");

  await rows(page).nth(0).getByRole("button", { name: P.list.delete }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: P.list.delete }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole("heading", { name: P.list.title })).toBeFocused();
  expect(await getRecords(page, "weighIns")).toEqual([{ date: await daysAgo(page, 1), kg: 80.4 }]);
});

test("the list shows the newest 7 until all are asked for", async ({ page }) => {
  await open(
    page,
    Array.from({ length: 9 }, (_, i): [number, number] => [i, 80 + i / 10]),
  );
  await expect(rows(page)).toHaveCount(7);
  await expect(rows(page).first()).toContainText("80.0 kg");
  await page.getByRole("button", { name: "Show all 9" }).click();
  await expect(rows(page)).toHaveCount(9);
});

const chart = (page: Page) => page.getByRole("region", { name: P.weight }).getByRole("img");

test("logging updates the chart", async ({ page }) => {
  await open(page, [[2, 80]]);
  await expect(chart(page).locator("circle")).toHaveCount(1);
  await page.getByLabel(P.log.label).fill("79,6");
  await page.getByRole("button", { name: P.log.submit }).click();
  await expect(chart(page).locator("circle")).toHaveCount(2);
  await expect(chart(page)).toHaveAccessibleName(/^Weight: 80\.0 kg on .+, 79\.6 kg on .+\.$/);
});

test("each time range switches the chart; axe passes", async ({ page }) => {
  await open(
    page,
    Array.from({ length: 200 }, (_, i): [number, number] => [i * 2, 80 + i / 20]),
  );
  const pick = async (range: keyof typeof P.chart.ranges) => {
    const button = page.getByRole("radio", { name: P.chart.ranges[range], exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-checked", "true");
  };
  const dots = chart(page).locator("circle");
  await expect(dots).toHaveCount(15);
  await expect(chart(page)).toHaveAttribute("data-kind", "daily");
  await pick("week");
  await expect(dots).toHaveCount(4);
  await expectNoAxeViolations(page);
  // 91 and 365 days give 13–14 and 52–53 weeks with weigh-ins, depending on today's weekday.
  await pick("threeMonths");
  await expect(chart(page)).toHaveAttribute("data-kind", "weekly");
  expect([13, 14]).toContain(await dots.count());
  await pick("year");
  expect([52, 53]).toContain(await dots.count());
  await pick("all");
  expect([57, 58]).toContain(await dots.count());
  await pick("month");
  await expect(dots).toHaveCount(15);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(dots).toHaveCount(4);
});

test("a range without weigh-ins says so", async ({ page }) => {
  await open(page, [[40, 80]]);
  await expect(page.getByText(P.chart.empty)).toBeVisible();
  await page.getByRole("radio", { name: P.chart.ranges.all }).click();
  await expect(chart(page).locator("circle")).toHaveCount(1);
});
