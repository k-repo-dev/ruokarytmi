import {
  buildShoppingList,
  type CatalogLookup,
  type DateRange,
  type Recipe,
  type StoreSection,
} from "@ruokarytmi/core";
import type { Ingredient } from "@ruokarytmi/fooddb";
import type { Language } from "../language";
import type { PlanRecord, ShoppingTickRecord } from "../storage";
import { findDay } from "../today/day";

/** The plan a shopping list comes from and the days it covers. */
export interface ShoppingRange extends DateRange {
  record: PlanRecord;
  dates: string[];
}

/**
 * The range to list (L1): `from` and `to` when the plan holding `from` has them, else from today
 * (or the plan's first day if it starts later) to the plan's last day. With no plan holding
 * `from` or today, the next plan to start is used. `to` before `from` becomes the plan's last
 * day. Null when there is no such plan.
 */
export function shoppingRange(
  plans: PlanRecord[],
  today: string,
  asked: { from: string | null; to: string | null },
): ShoppingRange | null {
  const upcoming = plans
    .filter((p) => p.weekStart > today)
    .sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1))[0];
  const record =
    (asked.from === null ? null : findDay(plans, asked.from)?.record) ??
    findDay(plans, today)?.record ??
    upcoming;
  if (!record) return null;
  const dates = record.plan.days.map((d) => d.date);
  const last = dates.at(-1) ?? today;
  const from =
    asked.from !== null && dates.includes(asked.from)
      ? asked.from
      : (dates.find((d) => d >= today) ?? last);
  const to = asked.to !== null && dates.includes(asked.to) && asked.to >= from ? asked.to : last;
  return { record, dates, from, to };
}

export interface ShoppingRow {
  key: string;
  name: string;
  grams: number;
  pieces?: number;
  /** Fineli's edible share when under 100%: the weight includes peel, shell or stones. */
  ediblePct?: number;
}

export interface ShoppingView {
  sections: { section: StoreSection; rows: ShoppingRow[] }[];
  /** Pantry items' names, sorted (L3). */
  pantry: string[];
}

/** The shopping list in `lang`: rows sorted by name within store sections, and the pantry. */
export function shoppingView(
  range: ShoppingRange,
  recipes: Recipe[],
  lookup: CatalogLookup,
  catalog: ReadonlyMap<string, Ingredient>,
  lang: Language,
): ShoppingView {
  const list = buildShoppingList(range.record.plan, range, recipes, lookup);
  const name = (key: string) => catalog.get(key)?.names[lang] ?? key;
  const byName = (a: string, b: string) => a.localeCompare(b, lang);
  return {
    sections: list.sections.map(({ section, items }) => ({
      section,
      rows: items
        .map((item) => {
          const { ediblePct } = lookup(item.key);
          return {
            ...item,
            name: name(item.key),
            ...(ediblePct < 100 && { ediblePct }),
          };
        })
        .sort((a, b) => byName(a.name, b.name)),
    })),
    pantry: list.pantry.map(name).sort(byName),
  };
}

/**
 * The ticked item keys of a range (L5). A tick belongs to its exact range, so it stays through a
 * re-plan; ticks of items the list no longer has are not shown.
 */
export function tickedKeys(ticks: ShoppingTickRecord[], range: DateRange): Set<string> {
  return new Set(
    ticks.filter((t) => t.from === range.from && t.to === range.to).map((t) => t.itemKey),
  );
}
