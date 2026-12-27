import { addDays } from "./planner";
import type { Profile } from "./profile";

/** A day's weight, by local date as YYYY-MM-DD. */
export interface WeighIn {
  date: string;
  kg: number;
}

/** Energy in a kilogram of body weight, for the expected rate (G3). */
export const KCAL_PER_KG = 7700;

/** Fewest weigh-ins in the last 7 days for a weekly recompute (G2). */
export const MIN_WEIGH_INS = 3;

const TOO_FAST_SHARE = 0.01;
const EPSILON = 1e-9;

const byDate = <T extends { date: string }>(items: T[]): T[] =>
  [...items].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** The weigh-ins on `to` and the 6 days before it. */
function lastSevenDays(weighIns: WeighIn[], to: string): WeighIn[] {
  const from = addDays(to, -6);
  return weighIns.filter((w) => w.date >= from && w.date <= to);
}

/** The average of the weigh-ins on `to` and the 6 days before it; null when there are none. */
export function sevenDayAverage(weighIns: WeighIn[], to: string): number | null {
  const window = lastSevenDays(weighIns, to);
  return window.length === 0 ? null : mean(window.map((w) => w.kg));
}

/**
 * The 7-day average at each weigh-in (G2), oldest first: the mean of the weigh-ins on that date
 * and the 6 calendar days before it. Starts on the 7th day after tracking began (the first
 * weigh-in is day 1), so that every average covers a full 7 days.
 */
export function movingAverage7(weighIns: WeighIn[]): WeighIn[] {
  const sorted = byDate(weighIns);
  const first = sorted[0];
  if (!first) return [];
  const start = addDays(first.date, 6);
  return sorted
    .filter((w) => w.date >= start)
    .map(({ date }) => ({ date, kg: mean(lastSevenDays(sorted, date).map((w) => w.kg)) }));
}

/** The average of each calendar week (Monday to Sunday) that has weigh-ins, oldest first (G7). */
export function weeklyAverages(weighIns: WeighIn[]): { weekStart: string; kg: number }[] {
  const weeks = new Map<string, number[]>();
  for (const { date, kg } of byDate(weighIns)) {
    const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
    const weekStart = addDays(date, -weekday);
    weeks.set(weekStart, [...(weeks.get(weekStart) ?? []), kg]);
  }
  return [...weeks].map(([weekStart, kgs]) => ({ weekStart, kg: mean(kgs) }));
}

/** The weight change the energy balance predicts, in kg per week (G3). */
export function expectedKgPerWeek(targetKcal: number, tdee: number): number {
  return ((targetKcal - tdee) * 7) / KCAL_PER_KG;
}

/**
 * The actual change in kg per week (G3): the latest average against the closest one at least 7
 * days older, scaled to 7 days. Null when no average is that old. Takes `movingAverage7`'s output.
 */
export function trendKgPerWeek(averages: { date: string; kg: number }[]): number | null {
  const sorted = byDate(averages);
  const last = sorted.at(-1);
  if (!last) return null;
  const limit = addDays(last.date, -7);
  const earlier = sorted.filter((a) => a.date <= limit).at(-1);
  if (!earlier) return null;
  return ((last.kg - earlier.kg) * 7) / daysBetween(earlier.date, last.date);
}

/**
 * Whether the last two weekly changes are both losses of more than 1% of body weight (G4).
 * `weeklyChangesKg` is oldest first, losses negative; exactly 1% is not too fast.
 */
export function tooFast(weeklyChangesKg: number[], bodyKg: number): boolean {
  const lastTwo = weeklyChangesKg.slice(-2);
  return lastTwo.length === 2 && lastTwo.every((kg) => -kg > bodyKg * TOO_FAST_SHARE + EPSILON);
}

/**
 * The weight for the week's new targets (E8): the average of the weigh-ins on `today` and the 6
 * days before it, when there are at least 3. Otherwise the profile keeps its weight.
 */
export function weeklyRecompute(
  profile: Profile,
  weighIns: WeighIn[],
  today: string,
): { recomputed: true; weightKg: number } | { recomputed: false; reason: "tooFewWeighIns" } {
  const window = lastSevenDays(weighIns, today);
  if (window.length < MIN_WEIGH_INS) return { recomputed: false, reason: "tooFewWeighIns" };
  return { recomputed: true, weightKg: mean(window.map((w) => w.kg)) };
}
