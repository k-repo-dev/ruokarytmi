import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import { expectNoAxeViolations } from "./axe";

const DB = "ruokarytmi";

/** Writes a record straight into the app's database, which must already exist. */
async function seed(page: Page, store: string, key: string, value: unknown): Promise<void> {
  await page.evaluate(
    ([name, store, key, value]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => {
          reject(open.error ?? new Error("open failed"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(store, "readwrite");
          tx.objectStore(store).put(value, key);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            reject(tx.error ?? new Error("put failed"));
          };
        };
      }),
    [DB, store, key, value] as const,
  );
}

async function exportData(page: Page): Promise<{ fileName: string; data: unknown }> {
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: en.data.export }).click();
  const file = await downloading;
  const path = await file.path();
  return { fileName: file.suggestedFilename(), data: JSON.parse(await readFile(path, "utf8")) };
}

test.beforeEach(async ({ page }) => {
  await page.goto("/settings");
});

test("export downloads the data with the schema version; an unreadable record is kept raw and shows one notice", async ({
  page,
}) => {
  const first = await exportData(page);
  expect(first.fileName).toMatch(/^ruokarytmi-export-\d{4}-\d{2}-\d{2}\.json$/);
  expect(first.data).toMatchObject({
    app: DB,
    schemaVersion: 1,
    stores: { weighIns: [] },
    unreadable: [],
  });
  await expect(page.getByText(en.storage.unreadable)).toBeHidden();

  await seed(page, "weighIns", "2026-12-27", { date: "2026-12-27", kg: 79.6 });
  await seed(page, "weighIns", "2026-12-28", { date: "2026-12-28", kg: "79,2" });
  const second = await exportData(page);
  expect(second.data).toMatchObject({
    stores: { weighIns: [{ date: "2026-12-27", kg: 79.6 }] },
    unreadable: [
      { store: "weighIns", key: "2026-12-28", value: { date: "2026-12-28", kg: "79,2" } },
    ],
  });
  await expect(page.getByText(en.storage.unreadable)).toBeVisible();
  await page.getByRole("button", { name: en.common.close }).click();
  await expect(page.getByText(en.storage.unreadable)).toBeHidden();
});

test("delete asks first, then deletes everything and opens onboarding (keyboard only)", async ({
  page,
}) => {
  await exportData(page);
  await seed(page, "weighIns", "2026-12-27", { date: "2026-12-27", kg: 79.6 });

  const deleteButton = page.getByRole("button", { name: en.data.delete });
  await deleteButton.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("alertdialog", { name: en.data.confirmTitle });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(deleteButton).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: en.data.confirmDelete })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/onboarding$/);
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(names).not.toContain(DB);
});
