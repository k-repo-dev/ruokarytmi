import type { WeekPlan } from "./planner";
import type { Recipe } from "./recipe";

/** Shopping-list sections, in store order (L4). */
export const STORE_SECTIONS = [
  "produce",
  "meatFish",
  "dairyEggs",
  "breadDry",
  "frozen",
  "other",
] as const;
export type StoreSection = (typeof STORE_SECTIONS)[number];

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
/** How far past a step, in steps, still counts as float noise and buys no extra step. */
export const BUY_NOISE_STEPS = 1e-9;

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
  const grams = Math.max(0, Math.ceil(asBought / BUY_STEP_G - BUY_NOISE_STEPS) * BUY_STEP_G);
  return eaten.pieces > 0 ? { grams, pieces: eaten.pieces } : { grams };
}

/** Shopping data of a catalog ingredient, with its store section and whether it is a staple (L3). */
export interface CatalogFacts extends ShoppingFacts {
  section: StoreSection;
  staple: boolean;
}

/** Shopping data per ingredient key; throws on a key that is not in the catalog. */
export type CatalogLookup = (key: string) => CatalogFacts;

export interface ShoppingItem extends BoughtAmount {
  key: string;
}

export interface ShoppingList {
  /** Non-empty sections in store order; items sorted by key (the UI re-sorts by name). */
  sections: { section: StoreSection; items: ShoppingItem[] }[];
  /** Staples and to-taste ingredients, sorted by key, without amounts (L3). */
  pantry: string[];
}

/**
 * The shopping list for the plan's days in `range`, both ends included (L1–L4): amounts as
 * bought by store section, and the pantry. `recipes` supply the to-taste ingredients, which the
 * plan doesn't store; a meal whose recipe was removed counts with its amounts only. A to-taste key that is also bought with an amount is listed only as an
 * item. Throws on an invalid date or an unknown ingredient key.
 */
export function buildShoppingList(
  plan: WeekPlan,
  range: DateRange,
  recipes: Recipe[],
  lookup: CatalogLookup,
): ShoppingList {
  const eaten = eatenAmounts(plan, range);
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const pantry = new Set<string>();
  for (const day of plan.days) {
    if (day.date < range.from || day.date > range.to) continue;
    for (const meal of day.meals) {
      for (const ing of byId.get(meal.recipeId)?.ingredients ?? []) {
        if (ing.role === "toTaste" && !eaten.has(ing.key)) pantry.add(ing.key);
      }
    }
  }
  const bySection = new Map<StoreSection, ShoppingItem[]>();
  for (const [key, amount] of eaten) {
    const facts = lookup(key);
    if (facts.staple) {
      pantry.add(key);
      continue;
    }
    const bought = boughtAmount(key, amount, facts);
    if (bought.grams === 0 && bought.pieces === undefined) continue;
    const items = bySection.get(facts.section) ?? [];
    items.push({ key, ...bought });
    bySection.set(facts.section, items);
  }
  for (const key of pantry) lookup(key);
  const byKey = (a: { key: string }, b: { key: string }) => (a.key < b.key ? -1 : 1);
  return {
    sections: STORE_SECTIONS.flatMap((section) => {
      const items = bySection.get(section);
      return items ? [{ section, items: items.sort(byKey) }] : [];
    }),
    pantry: [...pantry].sort(),
  };
}
