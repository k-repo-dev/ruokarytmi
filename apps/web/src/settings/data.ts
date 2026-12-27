import type { Recipe } from "@ruokarytmi/core";
import { nutritionLookup } from "@ruokarytmi/fooddb";
import { localDate } from "../plan";
import { type PlanRecord, SINGLE_KEY, storage } from "../storage";
import { allRecipes, pickableRecipes } from "../today/data";
import { replanned, type UserRecords } from "./change";

export interface SettingsData {
  today: string;
  /** Undefined when a record is missing or unreadable. */
  records: UserRecords | undefined;
  plans: PlanRecord[];
  saved: Recipe[];
}

export async function settingsLoader(): Promise<SettingsData> {
  const [profile, settings, phase, plans, saved] = await Promise.all([
    storage.get("profile", SINGLE_KEY),
    storage.get("settings", SINGLE_KEY),
    storage.get("phase", SINGLE_KEY),
    storage.list("plans"),
    storage.list("savedRecipes"),
  ]);
  return {
    today: localDate(new Date()),
    records: profile && settings && phase ? { profile, settings, phase } : undefined,
    plans,
    saved,
  };
}

/** Saves changed records and the plans they re-plan. */
export async function saveRecords(
  data: SettingsData,
  now: UserRecords,
  next: UserRecords,
): Promise<void> {
  const plans = replanned(now, next, {
    plans: data.plans,
    today: data.today,
    seed: Math.floor(Math.random() * 2 ** 32),
    recipes: pickableRecipes(data.saved),
    keptRecipes: allRecipes(data.saved),
    lookup: nutritionLookup,
  });
  // The plans go first: if a later write fails, saving again still sees a change and re-plans.
  for (const plan of plans) await storage.put("plans", plan);
  await storage.put("settings", next.settings);
  await storage.put("phase", next.phase);
  await storage.put("profile", next.profile);
}
