import { createStorage } from "./db";
import { createStorageNotice } from "./notice";

export * from "./db";
export type * from "./records";

/** The app's one notice for records that couldn't be read. */
export const storageNotice = createStorageNotice();

/** The app's database. */
export const storage = createStorage({ onInvalid: storageNotice.report });
