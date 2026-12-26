import type { DailyTargets, Recipe } from "@ruokarytmi/core";
import { loadRecipeLibrary, nutritionLookup } from "@ruokarytmi/fooddb";
import type { LoaderFunctionArgs } from "react-router";
import { localDate, planFirstWeek, weekTargets } from "../plan";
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

export interface TodayData {
  /** The day shown, YYYY-MM-DD: `?date=` or today. */
  date: string;
  today: string;
  targets: DailyTargets | null;
  settings: SettingsRecord | undefined;
  plans: PlanRecord[];
  recipes: Recipe[];
  saved: Recipe[];
}

/** Plans 7 days from `startDate` with the saved profile, phase and settings, and saves it. */
export async function planSevenDays(startDate: string, recipes: Recipe[]): Promise<void> {
  const [profile, phase, settings] = await Promise.all([
    storage.get("profile", SINGLE_KEY),
    storage.get("phase", SINGLE_KEY),
    storage.get("settings", SINGLE_KEY),
  ]);
  if (!profile || !phase || !settings) throw new Error("No saved profile, phase or settings");
  const record = planFirstWeek({
    profile,
    phase,
    settings,
    startDate,
    seed: Math.floor(Math.random() * 2 ** 32),
    recipes,
    lookup: nutritionLookup,
  });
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
    saved,
  };
}
