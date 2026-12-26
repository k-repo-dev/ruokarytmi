import { type IDBPDatabase, type IDBPTransaction, openDB } from "idb";
import type { StoreName, StoreRecords } from "./records";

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

/** The app's IndexedDB database (S4): typed access per store, opened on first use. */
export interface Storage {
  get<S extends StoreName>(store: S, key: StoreKey): Promise<StoreRecords[S] | undefined>;
  put<S extends StoreName>(store: S, record: StoreRecords[S]): Promise<void>;
  list<S extends StoreName>(store: S): Promise<StoreRecords[S][]>;
  remove(store: StoreName, key: StoreKey): Promise<void>;
  close(): Promise<void>;
}

export function createStorage(name: string = DB_NAME): Storage {
  let opening: Promise<Db> | undefined;
  const db = () =>
    (opening ??= openDB(name, SCHEMA_VERSION, {
      upgrade: (database, oldVersion, newVersion, tx) => {
        migrate(database, oldVersion, newVersion ?? SCHEMA_VERSION, tx);
      },
    }));

  return {
    async get(store, key) {
      return (await (await db()).get(store, key)) as StoreRecords[typeof store] | undefined;
    },
    async put(store, record) {
      await (await db()).put(store, record, STORES[store](record));
    },
    async list(store) {
      return (await (await db()).getAll(store)) as StoreRecords[typeof store][];
    },
    async remove(store, key) {
      await (await db()).delete(store, key);
    },
    async close() {
      const open = opening;
      opening = undefined;
      if (open) (await open).close();
    },
  };
}
