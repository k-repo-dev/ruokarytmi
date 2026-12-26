/**
 * Whether some saved data couldn't be read (S4). The app shows one notice per session, however
 * many records are skipped: once dismissed, it doesn't come back.
 */
export function createStorageNotice() {
  let state: "none" | "shown" | "dismissed" = "none";
  const listeners = new Set<() => void>();
  const move = (from: typeof state, to: typeof state) => {
    if (state !== from) return;
    state = to;
    for (const listener of listeners) listener();
  };
  return {
    report: () => {
      move("none", "shown");
    },
    dismiss: () => {
      move("shown", "dismissed");
    },
    shown: () => state === "shown",
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type StorageNotice = ReturnType<typeof createStorageNotice>;
