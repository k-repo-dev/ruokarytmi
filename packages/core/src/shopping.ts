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

/** Shopping data of a catalog ingredient: Fineli's edible share (0–100] and the piece weight as bought. */
export interface ShoppingFacts {
  ediblePct: number;
  pieceGrams?: number;
}

/** What to buy of one ingredient: grams as bought, and the pieces if it is bought by the piece. */
export interface BoughtAmount {
  grams: number;
  pieces?: number;
}

export const BUY_STEP_G = 10;

/**
 * Turns eaten amounts into amounts as bought (F6, F7, L2): edible grams ÷ edible share, plus
 * pieces × piece weight as bought, rounded up to 10 g. `pieces` is set when some use counts
 * pieces. Throws on an edible share outside (0, 100] or pieces without a piece weight.
 */
export function boughtAmount(key: string, eaten: EatenAmount, facts: ShoppingFacts): BoughtAmount {
  if (!(facts.ediblePct > 0 && facts.ediblePct <= 100)) {
    throw new Error(`${key}: edible share ${String(facts.ediblePct)} is not in (0, 100]`);
  }
  if (eaten.pieces > 0 && facts.pieceGrams === undefined) {
    throw new Error(`${key}: bought by the piece but has no piece weight`);
  }
  const asBought = (eaten.grams * 100) / facts.ediblePct + eaten.pieces * (facts.pieceGrams ?? 0);
  // The tolerance keeps float noise (264 / 0.88 = 300.00000000000006) from adding a step.
  const grams = Math.max(0, Math.ceil(asBought / BUY_STEP_G - 1e-9) * BUY_STEP_G);
  return eaten.pieces > 0 ? { grams, pieces: eaten.pieces } : { grams };
}
