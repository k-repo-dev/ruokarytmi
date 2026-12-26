import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, test } from "vitest";
import { MIGRATIONS, SCHEMA_VERSION, STORE_NAMES, STORES, createStorage } from "./db";
import type { StoreName } from "./records";
import { SAMPLES } from "./storage.fixtures";

let n = 0;
const freshName = () => `test-db-${String(++n)}`;

describe("schema", () => {
  test("every version from 1 to SCHEMA_VERSION has a migration", () => {
    const versions = Array.from({ length: SCHEMA_VERSION }, (_, i) => i + 1);
    expect(versions.filter((v) => !(v in MIGRATIONS))).toEqual([]);
  });

  test("an empty database migrates to version 1 with all seven stores", async () => {
    const name = freshName();
    const storage = createStorage({ name });
    expect(await storage.list("weighIns")).toEqual([]);
    await storage.close();
    const db = await openDB(name);
    expect(db.version).toBe(SCHEMA_VERSION);
    expect([...db.objectStoreNames].sort()).toEqual([...STORE_NAMES].sort());
    expect(STORE_NAMES).toHaveLength(7);
    db.close();
  });
});

describe("round trip", () => {
  test.each(STORE_NAMES)("%s: put, get, list and remove", async (store: StoreName) => {
    const storage = createStorage({ name: freshName() });
    const record = SAMPLES[store];
    const key = (STORES[store] as (r: typeof record) => string | string[])(record);
    await storage.put(store, record);
    expect(await storage.get(store, key)).toEqual(record);
    expect(await storage.list(store)).toEqual([record]);
    await storage.remove(store, key);
    expect(await storage.list(store)).toEqual([]);
    await storage.close();
  });

  test("single-record stores keep one record; keyed stores keep one per key", async () => {
    const storage = createStorage({ name: freshName() });
    await storage.put("phase", SAMPLES.phase);
    await storage.put("phase", { ...SAMPLES.phase, weekIndex: 0 });
    expect(await storage.list("phase")).toEqual([{ ...SAMPLES.phase, weekIndex: 0 }]);
    await storage.put("weighIns", SAMPLES.weighIns);
    await storage.put("weighIns", { date: "2026-12-28", kg: 79.2 });
    await storage.put("weighIns", { ...SAMPLES.weighIns, kg: 79.4 });
    expect(await storage.list("weighIns")).toEqual([
      { date: "2026-12-27", kg: 79.4 },
      { date: "2026-12-28", kg: 79.2 },
    ]);
    await storage.close();
  });

  test("a shopping tick is keyed by range and item", async () => {
    const storage = createStorage({ name: freshName() });
    const tick = SAMPLES.shoppingTicks;
    await storage.put("shoppingTicks", tick);
    await storage.put("shoppingTicks", { ...tick, to: "2026-12-30" });
    expect(await storage.list("shoppingTicks")).toHaveLength(2);
    expect(await storage.get("shoppingTicks", [tick.from, tick.to, tick.itemKey])).toEqual(tick);
    await storage.close();
  });
});
