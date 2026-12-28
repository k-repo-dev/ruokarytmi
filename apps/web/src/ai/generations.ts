import { VISITOR_LIMIT } from "@ruokarytmi/core";
import { z } from "zod";

/** Where the last known quota is kept between visits. */
export const GENERATIONS_STORAGE_KEY = "ruokarytmi.generations";

const StoredSchema = z.object({
  day: z.iso.date(),
  left: z.number().int().min(0).max(VISITOR_LIMIT),
});

/** The UTC day, which is when the server's quota resets (#24). */
const utcDay = (now: Date) => now.toISOString().slice(0, 10);

/** Keeps the `X-Generations-Left` of a response; the server doesn't send it when it can't count. */
export function rememberLeft(header: string | null, now = new Date()): void {
  if (header === null) return;
  const stored = StoredSchema.safeParse({ day: utcDay(now), left: Number(header) });
  if (!stored.success) return;
  try {
    localStorage.setItem(GENERATIONS_STORAGE_KEY, JSON.stringify(stored.data));
  } catch {
    // Storage is full or blocked: the counter isn't updated.
  }
}

/** How many recipes the server says were generated today; null before today's first response. */
export function generatedToday(now = new Date()): number | null {
  try {
    const stored = StoredSchema.parse(
      JSON.parse(localStorage.getItem(GENERATIONS_STORAGE_KEY) ?? "null"),
    );
    return stored.day === utcDay(now) ? VISITOR_LIMIT - stored.left : null;
  } catch {
    return null;
  }
}

/** Forgets the quota, for "Delete all data". */
export function forgetGenerations(): void {
  try {
    localStorage.removeItem(GENERATIONS_STORAGE_KEY);
  } catch {
    // Storage is blocked, so there is nothing to forget.
  }
}
