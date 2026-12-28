import { DAY_TOLERANCE, type DailyTargets, type DaySolution, type DayTotals } from "./dayLp";
import {
  type Allergen,
  isRanged,
  type MealSlot,
  type NutritionLookup,
  type Recipe,
  recipeTags,
} from "./recipe";
import { type DayCheck, pieceCombinations, roundDay, solveDayWithPieces } from "./rounding";

/**
 * Mulberry32: a small, fast seeded generator (P10). The same seed always gives the same
 * sequence of numbers in [0, 1); the seed is taken as an unsigned 32-bit integer.
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Diet = "omnivore" | "vegetarian" | "vegan";

export interface Exclusions {
  allergens: Allergen[];
  diet: Diet;
}

/**
 * The recipes a slot may use (D8): the slot matches, no excluded allergen is in the recipe's
 * derived tags, and the diet fits (vegan needs a vegan recipe, vegetarian a vegetarian one).
 * Keeps the library's order.
 */
export function eligibleRecipes(
  recipes: Recipe[],
  slot: MealSlot,
  exclusions: Exclusions,
  lookup: NutritionLookup,
): Recipe[] {
  return recipes.filter((recipe) => {
    if (!recipe.slots.includes(slot)) return false;
    const tags = recipeTags(recipe, lookup);
    if (tags.allergens.some((a) => exclusions.allergens.includes(a))) return false;
    if (exclusions.diet === "vegan") return tags.vegan;
    if (exclusions.diet === "vegetarian") return tags.vegetarian;
    return true;
  });
}

export type DayStatus =
  { kind: "onTarget" } | { kind: "gap"; kcalDiffPct: number; proteinDiffG: number };

/** One meal of a planned day: weighed, rounded amounts (#11). */
export interface PlannedMeal {
  slot: MealSlot;
  recipeId: string;
  pieces: Record<string, number>;
  grams: Record<string, number>;
  /** Batch cooking (P9): the date of the paired day with the identical meal. Set on both. */
  batchWith?: string;
}

export interface DayPlan {
  date: string;
  meals: PlannedMeal[];
  totals: DayTotals;
  status: DayStatus;
}

/** SolvedMealss per day before the closest one is kept as a gap (P7). */
export const MAX_DAY_ATTEMPTS = 20;

export interface DayInput {
  targets: DailyTargets;
  slots: MealSlot[];
  /** Eligible recipes per slot (`eligibleRecipes`); a slot with none is skipped. */
  eligible: Partial<Record<MealSlot, Recipe[]>>;
  lookup: NutritionLookup;
  rng: () => number;
  /** Uses of each recipe so far this week, for the variety cap (P9). */
  uses?: Map<string, number>;
  /** A batch-cooked meal repeated with identical amounts (P9); the other meals adapt. */
  fixed?: { recipe: Recipe; meal: PlannedMeal };
  /** Meals kept with identical amounts, by position in `slots`: eaten or locked ones (D10). */
  pins?: Partial<Record<number, { recipe: Recipe; meal: PlannedMeal }>>;
  /**
   * An eligible recipe to try first, in the first open meal of its slot, e.g. a generated one
   * (S6). It is dropped when the day can't be on target with it.
   */
  preferred?: Recipe;
}

/** Without batch cooking, no recipe is used more than this many times a week (P9). */
export const MAX_RECIPE_USES = 2;

/**
 * A random eligible recipe: one used fewer than `MAX_RECIPE_USES` times when any is left,
 * else one of the least-used (the cap relaxes rather than leaving the slot empty).
 */
function pick(list: Recipe[], uses: Map<string, number>, rng: () => number): Recipe | undefined {
  const count = (r: Recipe) => uses.get(r.id) ?? 0;
  let pool = list.filter((r) => count(r) < MAX_RECIPE_USES);
  if (pool.length === 0) {
    const least = Math.min(...list.map(count));
    pool = list.filter((r) => count(r) === least);
  }
  return pool[Math.floor(rng() * pool.length)];
}

/** The recipe with every amount pinned to a planned meal's grams and pieces. */
export function pinRecipe(recipe: Recipe, meal: PlannedMeal): Recipe {
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((i) => {
      if (isRanged(i)) {
        const g = meal.grams[i.key] ?? i.baseG;
        return { ...i, minG: g, baseG: g, maxG: g };
      }
      if ("pieces" in i) return { ...i, pieces: [meal.pieces[i.key] ?? 0] };
      return i;
    }),
  };
}

/** A solved, rounded and checked choice of recipes; `objective` is Infinity for a fallback. */
export interface SolvedMeals {
  meals: PlannedMeal[];
  totals: DayTotals;
  check: DayCheck;
  objective: number;
}

/** How far a day misses: the worse overshoot past tolerance, as a share of it; 0 = on target. */
export function gapScore(check: DayCheck): number {
  const kcalTolPct = DAY_TOLERANCE.kcalShare * 100;
  return Math.max(
    Math.max(0, Math.abs(check.kcalDiffPct) - kcalTolPct) / kcalTolPct,
    Math.max(0, Math.abs(check.proteinDiffG) - DAY_TOLERANCE.proteinG) / DAY_TOLERANCE.proteinG,
  );
}

/**
 * Solves, rounds and checks one choice of recipes (#10, #11). If the LP is infeasible, the base
 * amounts are rounded and repaired instead, with each piece item at its lower-middle option.
 */
export function solveMeals(
  picks: { slot: MealSlot; recipe: Recipe }[],
  targets: DailyTargets,
  lookup: NutritionLookup,
): SolvedMeals {
  const { solution, pieces } = solveDayWithPieces(targets, picks, lookup);
  let solved: DaySolution = solution;
  let chosen = pieces;
  if (solved.status !== "ok") {
    chosen = pieceCombinations(picks, 0)[0] ?? [];
    const grams = picks.map(({ recipe }) =>
      Object.fromEntries(recipe.ingredients.filter(isRanged).map((i) => [i.key, i.baseG])),
    );
    const totals = { kcal: 0, proteinG: 0, fatG: 0, carbG: 0 };
    solved = { status: "ok", grams, totals, objective: Infinity };
  }
  const meals = picks.map(({ recipe }, m) => ({ recipe, pieces: chosen[m] ?? {} }));
  const rounded = roundDay(solved, meals, lookup, targets);
  return {
    meals: picks.map(({ slot, recipe }, m) => ({
      slot,
      recipeId: recipe.id,
      pieces: rounded.pieces[m] ?? {},
      grams: rounded.grams[m] ?? {},
    })),
    totals: rounded.totals,
    check: rounded.check,
    objective: solved.objective,
  };
}

/**
 * Plans one day (P5, P7): up to 20 attempts, each picking one eligible recipe per slot at random
 * (under the variety cap), then solving and rounding; a `fixed` meal takes its slot as is. The first on-target attempt is kept; otherwise the closest one
 * (smallest overshoot past tolerance; the earliest on a tie) with a `gap` status. A `preferred`
 * recipe first gets 20 attempts of its own, which count only when on target.
 */
export function planDay(input: DayInput): Omit<DayPlan, "date"> {
  const { targets, slots, eligible, lookup, rng, fixed, preferred } = input;
  const attempt = (preferredAt = -1): SolvedMeals => {
    const uses = new Map(input.uses);
    const picks = slots.flatMap((slot, s) => {
      const pin = input.pins?.[s] ?? (fixed?.meal.slot === slot ? fixed : undefined);
      const recipe = pin
        ? pinRecipe(pin.recipe, pin.meal)
        : s === preferredAt
          ? preferred
          : pick(eligible[slot] ?? [], uses, rng);
      if (!recipe) return [];
      uses.set(recipe.id, (uses.get(recipe.id) ?? 0) + 1);
      return [{ slot, recipe, keep: pin?.meal }];
    });
    const result = solveMeals(picks, targets, lookup);
    // Pinned meals (batch-cooked, eaten, locked) are kept exactly as they were planned.
    const meals = result.meals.map((m, i) => picks[i]?.keep ?? m);
    return { ...result, meals };
  };
  const onTarget = (a: SolvedMeals) => a.check.kcalOk && a.check.proteinOk;

  const preferredAt = slots.findIndex(
    (slot, s) =>
      preferred?.slots.includes(slot) === true &&
      (eligible[slot]?.length ?? 0) > 0 &&
      input.pins?.[s] === undefined &&
      fixed?.meal.slot !== slot,
  );
  for (let i = 0; i < MAX_DAY_ATTEMPTS && preferredAt >= 0; i++) {
    const tried = attempt(preferredAt);
    if (onTarget(tried)) {
      return { meals: tried.meals, totals: tried.totals, status: { kind: "onTarget" } };
    }
  }

  let best = attempt();
  let bestScore = gapScore(best.check);
  for (let i = 1; i < MAX_DAY_ATTEMPTS && !onTarget(best); i++) {
    const next = attempt();
    const score = gapScore(next.check);
    if (onTarget(next) || score < bestScore) {
      best = next;
      bestScore = score;
    }
  }
  const { meals, totals, check } = best;
  if (onTarget(best)) return { meals, totals, status: { kind: "onTarget" } };
  const { kcalDiffPct, proteinDiffG } = check;
  return { meals, totals, status: { kind: "gap", kcalDiffPct, proteinDiffG } };
}

export interface PlanRequest {
  targets: DailyTargets;
  slots: MealSlot[];
  recipes: Recipe[];
  exclusions: Exclusions;
  batchCooking: boolean;
  seed: number;
  /** The first day, as YYYY-MM-DD. */
  startDate: string;
  lookup: NutritionLookup;
  /** A recipe to try first on a date, by YYYY-MM-DD; ignored when the exclusions rule it out (D8). */
  preferred?: Record<string, Recipe>;
}

/** The date's preferred recipe as `planDay` input, if the exclusions allow it. */
export function preferredOn(
  date: string,
  { preferred, exclusions, lookup }: Pick<PlanRequest, "preferred" | "exclusions" | "lookup">,
): Pick<DayInput, "preferred"> {
  const recipe = preferred?.[date];
  const [slot] = recipe?.slots ?? [];
  if (!recipe || !slot || eligibleRecipes([recipe], slot, exclusions, lookup).length === 0)
    return {};
  return { preferred: recipe };
}

export interface WeekPlan {
  days: DayPlan[];
  /** Slots with no eligible recipe for these exclusions; they are left out of every day. */
  emptySlots: MealSlot[];
}

/** With batch cooking, the dinner of each of these days (0-based) repeats on the next day. */
export const BATCH_SOURCE_DAYS: readonly number[] = [0, 2, 4];

/** `date` + `days` as YYYY-MM-DD (UTC). Throws on a `date` that is not a valid YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : NaN;
  const d = new Date(t);
  if (Number.isNaN(t) || d.toISOString().slice(0, 10) !== date) {
    throw new Error(`startDate must be a valid YYYY-MM-DD date, got ${date}`);
  }
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Plans 7 days from `startDate` (P5, P7, P9, P10): each day independently with `planDay`.
 * No recipe is used more than twice in the week while the slot has other eligible recipes.
 * With batch cooking, the dinners of days 1, 3 and 5 repeat on days 2, 4 and 6 with identical
 * amounts. The same request always gives a deep-equal plan; only the seed changes it.
 * `emptySlots` lists, once each and in `req.slots` order, the slots no recipe is eligible for.
 * Throws on a `startDate` that is not a valid YYYY-MM-DD date.
 */
export function planWeek(req: PlanRequest): WeekPlan {
  addDays(req.startDate, 0);
  const rng = mulberry32(req.seed);
  const eligible: Partial<Record<MealSlot, Recipe[]>> = {};
  for (const slot of req.slots) {
    eligible[slot] = eligibleRecipes(req.recipes, slot, req.exclusions, req.lookup);
  }
  const byId = new Map(
    [...Object.values(req.preferred ?? {}), ...req.recipes].map((r) => [r.id, r]),
  );
  const uses = new Map<string, number>();
  const days: DayPlan[] = [];
  for (let d = 0; d < 7; d++) {
    const previous = days[d - 1];
    const dinner =
      req.batchCooking && BATCH_SOURCE_DAYS.includes(d - 1)
        ? previous?.meals.find((m) => m.slot === "dinner")
        : undefined;
    const recipe = dinner && byId.get(dinner.recipeId);
    const date = addDays(req.startDate, d);
    const day = planDay({
      targets: req.targets,
      slots: req.slots,
      eligible,
      lookup: req.lookup,
      rng,
      uses,
      ...(dinner && recipe && { fixed: { recipe, meal: dinner } }),
      ...preferredOn(date, req),
    });
    for (const m of day.meals) uses.set(m.recipeId, (uses.get(m.recipeId) ?? 0) + 1);
    if (dinner && recipe && previous) {
      const link = (meals: PlannedMeal[], partner: string) =>
        meals.map((m) => (m === dinner ? { ...m, batchWith: partner } : m));
      previous.meals = link(previous.meals, date);
      day.meals = link(day.meals, previous.date);
    }
    days.push({ date, ...day });
  }
  const emptySlots = [...new Set(req.slots)].filter((slot) => eligible[slot]?.length === 0);
  return { days, emptySlots };
}
