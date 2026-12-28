import {
  addDays,
  BATCH_SOURCE_DAYS,
  type DayPlan,
  type DayInput,
  eligibleRecipes,
  mulberry32,
  type PlannedMeal,
  planDay,
  preferredOn,
  type PlanRequest,
  type WeekPlan,
} from "./planner";
import type { MealSlot, Recipe } from "./recipe";
import type { FixedMeals } from "./rebalance";

export interface ReplanRequest extends Omit<PlanRequest, "startDate"> {
  week: WeekPlan;
  /** The first day to re-plan, as YYYY-MM-DD; earlier days are kept as they are. */
  fromDate: string;
  /** Eaten and locked meals by date, as indices in that day: kept with identical amounts. */
  fixed: Record<string, FixedMeals>;
  /** More recipes that kept meals may use; new meals are picked from `recipes` only. */
  keptRecipes?: Recipe[];
}

export interface Replanned {
  plan: WeekPlan;
  /** `fixed` with each re-planned day's indices moved to where its kept meals now are. */
  fixed: Record<string, FixedMeals>;
}

const unlinked = ({ slot, recipeId, pieces, grams }: PlannedMeal): PlannedMeal => ({
  slot,
  recipeId,
  pieces,
  grams,
});

/**
 * Re-plans the days of `week` from `fromDate` on with a new seed (P7, P9, P10), like `planWeek`
 * but around the meals that must stay: days before `fromDate` are kept, and on a re-planned day
 * its eaten and locked meals keep their recipe, grams and pieces while the other meals are picked
 * and solved around them. A day with kept meals keeps its slots, so the kept meals keep their
 * place; any other day takes `slots`. The variety cap counts the kept days' meals.
 *
 * Batch cooking pairs days by position, as `planWeek` does (1→2, 3→4, 5→6): a re-planned second
 * day repeats its partner's dinner, also when that day is kept or its dinner is eaten or locked,
 * unless its own dinner is kept. Every other link that touches a re-planned day is removed.
 *
 * The exclusions win over all of it (D8): a locked meal that no longer fits them is unlocked and
 * replaced, and a dinner that doesn't fit, or whose recipe was removed, is not repeated. Only eaten meals stay regardless.
 * Throws on an invalid `fromDate`, a `fixed` index that is not a meal of its day, or a kept meal
 * whose recipe is in neither `recipes` nor `keptRecipes`.
 */
export function replanWeek(req: ReplanRequest): Replanned {
  try {
    addDays(req.fromDate, 0);
  } catch {
    throw new Error(`fromDate must be a valid YYYY-MM-DD date, got ${req.fromDate}`);
  }
  const rng = mulberry32(req.seed);
  const byId = new Map(
    [...Object.values(req.preferred ?? {}), ...(req.keptRecipes ?? []), ...req.recipes].map((r) => [
      r.id,
      r,
    ]),
  );
  const recipeOf = (id: string): Recipe => {
    const recipe = byId.get(id);
    if (!recipe) throw new Error(`unknown recipe ${id}`);
    return recipe;
  };
  /** Whether a planned meal's recipe still fits the exclusions (D8). */
  const fits = (meal: PlannedMeal) =>
    eligibleRecipes([recipeOf(meal.recipeId)], meal.slot, req.exclusions, req.lookup).length > 0;
  const eligible: Partial<Record<MealSlot, Recipe[]>> = {};
  const eligibleFor = (slot: MealSlot) =>
    (eligible[slot] ??= eligibleRecipes(req.recipes, slot, req.exclusions, req.lookup));
  for (const slot of req.slots) eligibleFor(slot);

  const replanned = (day: DayPlan) => day.date >= req.fromDate;
  const uses = new Map<string, number>();
  for (const day of req.week.days.filter((d) => !replanned(d))) {
    for (const m of day.meals) uses.set(m.recipeId, (uses.get(m.recipeId) ?? 0) + 1);
  }

  const days: DayPlan[] = [];
  const fixedOut: Record<string, FixedMeals> = { ...req.fixed };
  const pairs: [number, number][] = [];
  req.week.days.forEach((old, d) => {
    if (!replanned(old)) {
      days.push(old);
      return;
    }
    const fixed = req.fixed[old.date] ?? { locked: [], eaten: [] };
    for (const i of [...fixed.locked, ...fixed.eaten]) {
      if (!Number.isInteger(i) || i < 0 || i >= old.meals.length) {
        throw new Error(`fixed meal ${String(i)} is not a meal index of ${old.date}`);
      }
    }
    const locked = fixed.locked.filter((i) => {
      const meal = old.meals[i];
      return fixed.eaten.includes(i) || (meal !== undefined && fits(meal));
    });
    const kept = new Set([...locked, ...fixed.eaten]);
    const slots = kept.size > 0 ? old.meals.map((m) => m.slot) : req.slots;
    const pins: NonNullable<DayInput["pins"]> = {};
    for (const i of kept) {
      const meal = old.meals[i];
      if (meal) pins[i] = { recipe: recipeOf(meal.recipeId), meal: unlinked(meal) };
    }

    const previous = days[d - 1];
    const source =
      req.batchCooking && BATCH_SOURCE_DAYS.includes(d - 1)
        ? previous?.meals.find((m) => m.slot === "dinner")
        : undefined;
    const dinnerAt = slots.findIndex((slot, s) => slot === "dinner" && pins[s] === undefined);
    const keptDinner = slots.some((slot, s) => slot === "dinner" && pins[s] !== undefined);
    if (source && byId.has(source.recipeId) && fits(source) && dinnerAt >= 0 && !keptDinner) {
      pins[dinnerAt] = { recipe: recipeOf(source.recipeId), meal: unlinked(source) };
      pairs.push([d - 1, d]);
    }

    const day = planDay({
      targets: req.targets,
      slots,
      eligible: Object.fromEntries(slots.map((slot) => [slot, eligibleFor(slot)])),
      lookup: req.lookup,
      rng,
      uses,
      pins,
      ...preferredOn(old.date, req),
    });
    for (const m of day.meals) uses.set(m.recipeId, (uses.get(m.recipeId) ?? 0) + 1);
    days.push({ date: old.date, ...day });

    if (kept.size > 0) {
      const position: number[] = [];
      let at = 0;
      slots.forEach((slot, s) => {
        position[s] = at;
        if (pins[s] !== undefined || eligibleFor(slot).length > 0) at++;
      });
      const move = (list: number[]) => list.map((i) => position[i] ?? i);
      fixedOut[old.date] = { locked: move(locked), eaten: move(fixed.eaten) };
    } else if (fixed.locked.length > 0) {
      fixedOut[old.date] = { locked: [], eaten: [] };
    }
  });

  // Links into a re-planned day are dropped; the pairs made above are linked again.
  const touched = (date: string | undefined) => date !== undefined && date >= req.fromDate;
  for (const [i, day] of days.entries()) {
    if (replanned(day) || day.meals.some((m) => touched(m.batchWith))) {
      days[i] = {
        ...day,
        meals: day.meals.map((m) => (replanned(day) || touched(m.batchWith) ? unlinked(m) : m)),
      };
    }
  }
  for (const [a, b] of pairs) {
    const first = days[a];
    const second = days[b];
    if (!first || !second) continue;
    const link = (day: DayPlan, partner: string): DayPlan => ({
      ...day,
      meals: day.meals.map((m) => (m.slot === "dinner" ? { ...m, batchWith: partner } : m)),
    });
    days[a] = link(first, second.date);
    days[b] = link(second, first.date);
  }

  const emptySlots = [...new Set(req.slots)].filter((slot) => eligible[slot]?.length === 0);
  return { plan: { days, emptySlots }, fixed: fixedOut };
}
