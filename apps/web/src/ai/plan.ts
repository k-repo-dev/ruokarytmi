import { type Exclusions, type MealSlot, mulberry32, type Recipe } from "@ruokarytmi/core";
import { catalog } from "@ruokarytmi/fooddb";
import type { Language } from "../language";
import { type PlanRecord, storage } from "../storage";
import { requestRecipe } from "./client";
import { offeredIngredients, sample } from "./ingredients";

/** Generated recipes asked for per plan; the other 2 of the daily 5 are left for swaps. */
export const RECIPES_PER_PLAN = 3;
/** The longest a plan or a swap waits for generated recipes. */
const TIME_LIMIT_MS = 20_000;

export interface GenerateInput {
  exclusions: Exclusions;
  /** The recipes the plan's meals use. */
  recipes: Recipe[];
  lang: Language;
  seed: number;
  ask?: typeof requestRecipe;
}

const PROTEINS = new Set(catalog.filter((i) => i.role === "protein").map((i) => i.key));
const proteinsOf = (recipe: Recipe | undefined) =>
  (recipe?.ingredients ?? []).map((i) => i.key).filter((key) => PROTEINS.has(key));

/** The main protein ingredients of every meal in the plan. */
export function plannedProteins(record: PlanRecord, recipes: Recipe[]): Set<string> {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const meals = record.plan.days.flatMap((d) => d.meals);
  return new Set(meals.flatMap((m) => proteinsOf(byId.get(m.recipeId))));
}

/**
 * The meals to ask a recipe for: one on each of up to 3 random days from `fromDate`, in date
 * order. Eaten and locked meals stay, and the second half of a batch pair repeats the first.
 */
function openMeals(
  record: PlanRecord,
  fromDate: string,
  rng: () => number,
): { date: string; slot: MealSlot }[] {
  const open = record.plan.days
    .filter((day) => day.date >= fromDate)
    .flatMap(({ date, meals }) => {
      const fixed = record.fixed[date];
      const kept = new Set([...(fixed?.locked ?? []), ...(fixed?.eaten ?? [])]);
      const slots = meals.flatMap((m, i) =>
        kept.has(i) || (m.batchWith !== undefined && m.batchWith < date) ? [] : [m.slot],
      );
      return slots.length > 0 ? [{ date, slots }] : [];
    });
  return sample(open, RECIPES_PER_PLAN, rng)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .flatMap(({ date, slots }) => sample(slots, 1, rng).map((slot) => ({ date, slot })));
}

/**
 * Asks for the plan's generated recipes, by date. One at a time: the server counts them in a
 * store that parallel requests could read too early (#24). Stops at the time limit or when the
 * API is unavailable, with what it has.
 */
export async function generateForPlan(
  record: PlanRecord,
  fromDate: string,
  { exclusions, recipes, lang, seed, ask = requestRecipe }: GenerateInput,
): Promise<Record<string, Recipe>> {
  const rng = mulberry32(seed);
  const signal = AbortSignal.timeout(TIME_LIMIT_MS);
  const planned = plannedProteins(record, recipes);
  const generated: Record<string, Recipe> = {};
  for (const { date, slot } of openMeals(record, fromDate, rng)) {
    const allowedIngredientKeys = offeredIngredients(catalog, exclusions, planned, rng);
    const answer = await ask({ slot, exclusions, allowedIngredientKeys, lang }, signal);
    if (answer.kind === "unavailable") break;
    if (answer.kind === "none") continue;
    generated[date] = answer.recipe;
    for (const key of proteinsOf(answer.recipe)) planned.add(key);
  }
  return generated;
}

/** Asks for one recipe to swap in; null when there is none to be had now. It is saved (S6). */
export async function generateForSwap(
  record: PlanRecord,
  slot: MealSlot,
  { exclusions, recipes, lang, seed, ask = requestRecipe }: GenerateInput,
): Promise<Recipe | null> {
  const planned = plannedProteins(record, recipes);
  const keys = offeredIngredients(catalog, exclusions, planned, mulberry32(seed));
  const answer = await ask(
    { slot, exclusions, allowedIngredientKeys: keys, lang },
    AbortSignal.timeout(TIME_LIMIT_MS),
  );
  if (answer.kind !== "recipe") return null;
  await storage.put("savedRecipes", answer.recipe);
  return answer.recipe;
}

/**
 * Makes a plan from the library, asks for generated recipes, saves them, and makes the plan again
 * with them (S6, R6). `make` gets the recipes to try first by date. Without any, the library plan
 * is the plan.
 */
export async function planWithGenerated(
  make: (preferred: Record<string, Recipe>) => PlanRecord,
  fromDate: string,
  input: GenerateInput,
): Promise<PlanRecord> {
  const library = make({});
  const generated = await generateForPlan(library, fromDate, input);
  const recipes = Object.values(generated);
  if (recipes.length === 0) return library;
  for (const recipe of recipes) await storage.put("savedRecipes", recipe);
  return make(generated);
}
