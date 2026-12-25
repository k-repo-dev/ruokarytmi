import type { WeekPlan } from "./planner";

/** A date range, both ends included, as YYYY-MM-DD. */
export interface DateRange {
  from: string;
  to: string;
}

/** Eaten amounts of one ingredient: edible grams of ranged uses and the pieces of piece uses. */
export interface EatenAmount {
  grams: number;
  pieces: number;
}

function checkDate(date: string, name: string): void {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : NaN;
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== date) {
    throw new Error(`${name} must be a valid YYYY-MM-DD date, got ${date}`);
  }
}

/**
 * Sums what the plan's days in `range` (both ends included) eat, per ingredient key (L1). A range
 * with `from` after `to`, or outside the plan, gives an empty map. Throws on an invalid date.
 */
export function eatenAmounts(plan: WeekPlan, range: DateRange): Map<string, EatenAmount> {
  checkDate(range.from, "from");
  checkDate(range.to, "to");
  const totals = new Map<string, EatenAmount>();
  const get = (key: string) => {
    const entry = totals.get(key) ?? { grams: 0, pieces: 0 };
    totals.set(key, entry);
    return entry;
  };
  for (const day of plan.days) {
    if (day.date < range.from || day.date > range.to) continue;
    for (const meal of day.meals) {
      for (const [key, g] of Object.entries(meal.grams)) get(key).grams += g;
      for (const [key, n] of Object.entries(meal.pieces)) get(key).pieces += n;
    }
  }
  return totals;
}
