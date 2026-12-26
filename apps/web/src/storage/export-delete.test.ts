import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, test } from "vitest";
import { SCHEMA_VERSION, STORE_NAMES, createStorage, exportFileName } from "./db";
import { SAMPLES } from "./storage.fixtures";

let n = 0;
const freshName = () => `export-db-${String(++n)}`;

async function fill(name: string) {
  const storage = createStorage({ name });
  for (const store of STORE_NAMES) await storage.put(store, SAMPLES[store]);
  return storage;
}

describe("exportAll", () => {
  test("holds the schema version, the time and every store's records", async () => {
    const storage = await fill(freshName());
    const blob = await storage.exportAll(new Date("2026-12-26T09:30:00Z"));
    expect(blob.type).toBe("application/json");
    expect(JSON.parse(await blob.text())).toEqual({
      app: "ruokarytmi",
      schemaVersion: SCHEMA_VERSION,
      exportedAt: "2026-12-26T09:30:00.000Z",
      stores: Object.fromEntries(STORE_NAMES.map((s) => [s, [SAMPLES[s]]])),
    });
    await storage.close();
  });

  test("an empty database exports every store as an empty list", async () => {
    const storage = createStorage({ name: freshName() });
    const data = JSON.parse(await (await storage.exportAll()).text()) as { stores: object };
    expect(data.stores).toEqual(Object.fromEntries(STORE_NAMES.map((s) => [s, []])));
    await storage.close();
  });

  test("leaves out records that can't be read", async () => {
    const name = freshName();
    const storage = await fill(name);
    await storage.close();
    const raw = await openDB(name);
    await raw.put("weighIns", { date: "2026-12-28" }, "2026-12-28");
    raw.close();
    const data = JSON.parse(await (await storage.exportAll()).text()) as {
      stores: { weighIns: unknown[] };
    };
    expect(data.stores.weighIns).toEqual([SAMPLES.weighIns]);
    await storage.close();
  });

  test("the file name is ruokarytmi-export-YYYY-MM-DD.json for the local date", () => {
    expect(exportFileName(new Date(2026, 0, 5, 23, 59))).toBe("ruokarytmi-export-2026-01-05.json");
  });
});

describe("deleteAll", () => {
  test("leaves nothing: the database is gone and a new one is empty", async () => {
    const name = freshName();
    const storage = await fill(name);
    await storage.deleteAll();
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(name);
    for (const store of STORE_NAMES) expect(await storage.list(store)).toEqual([]);
    await storage.close();
  });

  test("is not blocked by another open connection", async () => {
    const name = freshName();
    const other = await fill(name);
    const storage = createStorage({ name });
    expect(await storage.list("weighIns")).toEqual([SAMPLES.weighIns]);
    await storage.deleteAll();
    expect(await other.list("weighIns")).toEqual([]);
    await other.close();
    await storage.close();
  });
});
