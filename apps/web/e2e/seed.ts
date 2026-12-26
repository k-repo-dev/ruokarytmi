import { expect, type Page } from "@playwright/test";

/** Case A after onboarding: what "Create my plan" saves, without the week plan. */
export const ONBOARDED: Record<string, unknown> = {
  profile: {
    profile: {
      sex: "male",
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: "moderate",
      goal: -5,
      pregnantOrBreastfeeding: false,
    },
    eligibility: { isAdult: true, pregnantOrBreastfeeding: false, edHistoryOrMedical: false },
  },
  settings: {
    slots: ["breakfast", "lunch", "dinner", "snack"],
    exclusions: { allergens: [], diet: "omnivore" },
    batchCooking: false,
    transitionStyle: "gradual",
  },
  phase: { goal: -5, schedule: [-5], weekIndex: 0 },
};

/** Writes records straight into the app's database, which must already exist. */
export async function putRecords(
  page: Page,
  records: [store: string, key: string, value: unknown][],
): Promise<void> {
  await page.evaluate(
    (entries) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("ruokarytmi");
        open.onerror = () => {
          reject(open.error ?? new Error("open failed"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            entries.map(([store]) => store),
            "readwrite",
          );
          for (const [store, key, value] of entries) tx.objectStore(store).put(value, key);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            reject(tx.error ?? new Error("put failed"));
          };
        };
      }),
    records,
  );
}

/** Opens onboarding (which creates the database) and saves case A as onboarded. */
export async function seedOnboarded(page: Page): Promise<void> {
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await putRecords(
    page,
    Object.entries(ONBOARDED).map(([store, value]) => [store, "current", value]),
  );
}

/** Every record of a store, as stored. */
export async function getRecords(page: Page, store: string): Promise<unknown[]> {
  return page.evaluate(
    (name) =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open("ruokarytmi");
        open.onsuccess = () => {
          const tx = open.result.transaction(name);
          const request = tx.objectStore(name).getAll();
          tx.oncomplete = () => {
            open.result.close();
            resolve(request.result as unknown[]);
          };
          tx.onerror = () => {
            reject(tx.error ?? new Error("read failed"));
          };
        };
      }),
    store,
  );
}
