import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, test } from "vitest";
import { type InvalidRecord, STORE_NAMES, SINGLE_KEY, createStorage } from "./db";
import { STORE_SCHEMAS } from "./schemas";
import { SAMPLES } from "./storage.fixtures";

let n = 0;
const freshName = () => `validation-db-${String(++n)}`;

/** Writes a value under a key without going through the storage layer. */
async function writeRaw(name: string, store: string, key: IDBValidKey, value: unknown) {
  const db = await openDB(name);
  await db.put(store, value, key);
  db.close();
}

describe("schemas", () => {
  test.each(STORE_NAMES)("%s accepts the sample record", (store) => {
    expect(STORE_SCHEMAS[store].safeParse(SAMPLES[store]).success).toBe(true);
  });

  test.each([
    ["profile", { ...SAMPLES.profile, profile: { ...SAMPLES.profile.profile, ageYears: 17 } }],
    ["settings", { ...SAMPLES.settings, slots: [] }],
    ["phase", { ...SAMPLES.phase, weekIndex: 2 }],
    ["plans", { ...SAMPLES.plans, weekStart: "2026-02-30" }],
    ["weighIns", { date: "2026-12-27", kg: -1 }],
    ["shoppingTicks", { ...SAMPLES.shoppingTicks, itemKey: "" }],
    ["savedRecipes", { ...SAMPLES.savedRecipes, ingredients: [] }],
  ] as const)("%s rejects a broken record", (store, record) => {
    expect(STORE_SCHEMAS[store].safeParse(record).success).toBe(false);
  });
});

describe("writes", () => {
  test("put throws on an invalid record, naming the store and issue, and writes nothing", async () => {
    const storage = createStorage({ name: freshName() });
    await storage.put("weighIns", SAMPLES.weighIns);
    const broken = { ...SAMPLES.weighIns, kg: -1 };
    await expect(storage.put("weighIns", broken)).rejects.toThrow(/^Invalid weighIns record: kg: /);
    expect(await storage.get("weighIns", SAMPLES.weighIns.date)).toEqual(SAMPLES.weighIns);

    const phase = { ...SAMPLES.phase, weekIndex: 5 };
    await expect(storage.put("phase", phase)).rejects.toThrow("Invalid phase record: weekIndex");
    expect(await storage.get("phase", SINGLE_KEY)).toBeUndefined();
    await storage.close();
  });
});

describe("reads", () => {
  test("an invalid record is skipped by list and get, and reported", async () => {
    const name = freshName();
    const reported: InvalidRecord[] = [];
    const storage = createStorage({ name, onInvalid: (r) => reported.push(r) });
    await storage.put("weighIns", SAMPLES.weighIns);
    await storage.close();
    await writeRaw(name, "weighIns", "2026-12-28", { date: "2026-12-28", kg: "79,2" });
    await writeRaw(name, "phase", SINGLE_KEY, { goal: 7 });

    expect(await storage.list("weighIns")).toEqual([SAMPLES.weighIns]);
    expect(await storage.get("weighIns", "2026-12-28")).toBeUndefined();
    expect(await storage.get("phase", SINGLE_KEY)).toBeUndefined();
    expect(reported).toEqual([
      { store: "weighIns", key: "2026-12-28" },
      { store: "weighIns", key: "2026-12-28" },
      { store: "phase", key: SINGLE_KEY },
    ]);
    await storage.close();
  });

  test("a missing record is not reported", async () => {
    const reported: InvalidRecord[] = [];
    const storage = createStorage({ name: freshName(), onInvalid: (r) => reported.push(r) });
    expect(await storage.get("profile", SINGLE_KEY)).toBeUndefined();
    expect(reported).toEqual([]);
    await storage.close();
  });
});
