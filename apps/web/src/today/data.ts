import type { DailyTargets, Recipe } from "@ruokarytmi/core";
import { loadRecipeLibrary, nutritionLookup } from "@ruokarytmi/fooddb";
import type { LoaderFunctionArgs } from "react-router";
import { localDate, planFirstWeek, weekTargets } from "../plan";
import { weeklyUpdate } from "../progress/update";
import { type PlanRecord, type SettingsRecord, SINGLE_KEY, storage } from "../storage";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

let library: Recipe[] | undefined;
/** The curated library, parsed once. */
export function libraryRecipes(): Recipe[] {
  return (library ??= loadRecipeLibrary());
}

/** Library and saved recipes; a saved recipe with a library id replaces it. */
export function allRecipes(saved: Recipe[]): Recipe[] {
  const ids = new Set(saved.map((r) => r.id));
  return [...libraryRecipes().filter((r) => !ids.has(r.id)), ...saved];
}

/** The recipes new meals are picked from: the library's; saved recipes are not picked yet (#23). */
export function pickableRecipes(saved: Recipe[]): Recipe[] {
  return allRecipes(saved).filter((r) => !saved.includes(r));
}

export interface TodayData {
  /** The day shown, YYYY-MM-DD: `?date=` or today. */
  date: string;
  today: string;
  targets: DailyTargets | null;
  settings: SettingsRecord | undefined;
  plans: PlanRecord[];
  /** Every recipe a planned meal can use, to show it. */
  recipes: Recipe[];
  /** The recipes new plans and swaps pick from. */
  pickable: Recipe[];
  saved: Recipe[];
}

/**
 * Plans 7 days from `startDate` with the saved profile, phase and settings, and saves it. A plan
 * that starts today first runs the weekly update (E8), so it uses the new targets.
 */
export async function planSevenDays(startDate: string, recipes: Recipe[]): Promise<void> {
  const today = localDate(new Date());
  const [profile, phase, settings, plans, weighIns] = await Promise.all([
    storage.get("profile", SINGLE_KEY),
    storage.get("phase", SINGLE_KEY),
    storage.get("settings", SINGLE_KEY),
    storage.list("plans"),
    storage.list("weighIns"),
  ]);
  if (!profile || !phase || !settings) throw new Error("No saved profile, phase or settings");
  const update =
    startDate === today ? weeklyUpdate({ profile, phase, plans, weighIns, today }) : null;
  const record = planFirstWeek({
    profile: update?.profile ?? profile,
    phase: update?.phase ?? phase,
    settings,
    startDate,
    seed: Math.floor(Math.random() * 2 ** 32),
    recipes,
    lookup: nutritionLookup,
  });
  if (update) {
    // The phase goes second: its `lastUpdate` is what marks today's update as done.
    await storage.put("profile", update.profile);
    await storage.put("phase", update.phase);
  }
  await storage.put("plans", record);
}

export async function todayLoader({ request }: LoaderFunctionArgs): Promise<TodayData> {
  const today = localDate(new Date());
  const asked = new URL(request.url).searchParams.get("date");
  const [profile, phase, settings, plans, saved] = await Promise.all([
    storage.get("profile", SINGLE_KEY),
    storage.get("phase", SINGLE_KEY),
    storage.get("settings", SINGLE_KEY),
    storage.list("plans"),
    storage.list("savedRecipes"),
  ]);
  return {
    date: asked !== null && DATE.test(asked) ? asked : today,
    today,
    targets: profile && phase ? weekTargets(profile, phase) : null,
    settings,
    plans,
    recipes: allRecipes(saved),
    pickable: pickableRecipes(saved),
    saved,
  };
}
