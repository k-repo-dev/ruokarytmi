import { type IDBPDatabase, type IDBPTransaction, deleteDB, openDB } from "idb";
import type { StoreName, StoreRecords } from "./records";
import { STORE_SCHEMAS } from "./schemas";

export const DB_NAME = "ruokarytmi";

/** The schema version; each version from 1 up has a migration in `MIGRATIONS`. */
export const SCHEMA_VERSION = 1;

/** The key of the record in a single-record store. */
export const SINGLE_KEY = "current";

export type StoreKey = string | string[];

/** How each store keys its records: a single record, or a key taken from the record. */
export const STORES: { [S in StoreName]: (record: StoreRecords[S]) => StoreKey } = {
  profile: () => SINGLE_KEY,
  settings: () => SINGLE_KEY,
  phase: () => SINGLE_KEY,
  plans: (r) => r.weekStart,
  weighIns: (r) => r.date,
  shoppingTicks: (r) => [r.from, r.to, r.itemKey],
  savedRecipes: (r) => r.id,
};

export const STORE_NAMES = Object.keys(STORES) as StoreName[];

type Db = IDBPDatabase;
type UpgradeTx = IDBPTransaction<unknown, string[], "versionchange">;

/** `MIGRATIONS[v]` takes a database at version v − 1 to version v. */
export const MIGRATIONS: Readonly<Record<number, (db: Db, tx: UpgradeTx) => void>> = {
  1: (db) => {
    for (const name of STORE_NAMES) db.createObjectStore(name);
  },
};

function migrate(db: Db, from: number, to: number, tx: UpgradeTx): void {
  for (let version = from + 1; version <= to; version++) {
    const step = MIGRATIONS[version];
    if (!step) throw new Error(`No migration to schema version ${String(version)}`);
    step(db, tx);
  }
}

/** A stored record that failed validation; it is skipped. */
export interface InvalidRecord {
  store: StoreName;
  key: IDBValidKey;
}

/** An invalid record in the export, with its value as stored. */
export interface UnreadableRecord extends InvalidRecord {
  value: unknown;
}

export interface StorageOptions {
  name?: string;
  /** Called for each record a read skips because it fails its store's schema. */
  onInvalid?: (record: InvalidRecord) => void;
}

/**
 * The app's IndexedDB database (S4): typed access per store, opened on first use. Every read
 * is validated; an invalid record is skipped and reported to `onInvalid`. `put` validates too
 * and throws on an invalid record, writing nothing.
 */
export interface Storage {
  get<S extends StoreName>(store: S, key: StoreKey): Promise<StoreRecords[S] | undefined>;
  put<S extends StoreName>(store: S, record: StoreRecords[S]): Promise<void>;
  list<S extends StoreName>(store: S): Promise<StoreRecords[S][]>;
  remove(store: StoreName, key: StoreKey): Promise<void>;
  /**
   * The user's copy of their data as JSON (G6): `{ app, schemaVersion, exportedAt, stores,
   * unreadable }`. `stores` holds every readable record per store; `unreadable` holds
   * `{ store, key, value }` with the raw stored value of each record that fails validation.
   */
  exportAll(now?: Date): Promise<Blob>;
  /** Deletes the whole database; the next use starts an empty one. */
  deleteAll(): Promise<void>;
  close(): Promise<void>;
}

/** The export's file name for a local date: `ruokarytmi-export-YYYY-MM-DD.json`. */
export function exportFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `ruokarytmi-export-${day}.json`;
}

export function createStorage({ name = DB_NAME, onInvalid }: StorageOptions = {}): Storage {
  const valid = <S extends StoreName>(store: S, key: IDBValidKey, value: unknown) => {
    const result = STORE_SCHEMAS[store].safeParse(value);
    if (!result.success) onInvalid?.({ store, key });
    return result.data;
  };
  const readAll = async <S extends StoreName>(store: S) => {
    const tx = (await db()).transaction(store);
    const [keys, values] = await Promise.all([tx.store.getAllKeys(), tx.store.getAll()]);
    const records: StoreRecords[S][] = [];
    const unreadable: UnreadableRecord[] = [];
    values.forEach((value: unknown, i) => {
      const key = keys[i] ?? i;
      const record = valid(store, key, value);
      if (record === undefined) unreadable.push({ store, key, value });
      else records.push(record);
    });
    return { records, unreadable };
  };
  let opening: Promise<Db> | undefined;
  const close = async () => {
    const open = opening;
    opening = undefined;
    if (open) (await open).close();
  };
  const db = () =>
    (opening ??= openDB(name, SCHEMA_VERSION, {
      upgrade: (database, oldVersion, newVersion, tx) => {
        migrate(database, oldVersion, newVersion ?? SCHEMA_VERSION, tx);
      },
      // Another tab is deleting or upgrading the database: let it.
      blocking: () => void close(),
    }));

  const storage: Storage = {
    async get(store, key) {
      const value: unknown = await (await db()).get(store, key);
      return value === undefined ? undefined : valid(store, key, value);
    },
    async put(store, record) {
      const result = STORE_SCHEMAS[store].safeParse(record);
      if (!result.success) {
        const issue = result.error.issues[0];
        const where = issue?.path.map(String).join(".") ?? "";
        throw new Error(
          `Invalid ${store} record: ${where ? `${where}: ` : ""}${issue?.message ?? ""}`,
        );
      }
      await (await db()).put(store, result.data, STORES[store](result.data));
    },
    async list(store) {
      return (await readAll(store)).records;
    },
    async remove(store, key) {
      await (await db()).delete(store, key);
    },
    async exportAll(now = new Date()) {
      const stores: Record<string, unknown[]> = {};
      const unreadable: UnreadableRecord[] = [];
      for (const store of STORE_NAMES) {
        const read = await readAll(store);
        stores[store] = read.records;
        unreadable.push(...read.unreadable);
      }
      const data = {
        app: DB_NAME,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: now.toISOString(),
        stores,
        unreadable,
      };
      return new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    },
    async deleteAll() {
      await close();
      await deleteDB(name);
    },
    close,
  };
  return storage;
}
