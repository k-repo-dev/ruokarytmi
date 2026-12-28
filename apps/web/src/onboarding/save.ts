import { loadRecipeLibrary, nutritionLookup } from "@ruokarytmi/fooddb";
import { planWithGenerated } from "../ai/plan";
import type { Language } from "../language";
import { localDate, planFirstWeek } from "../plan";
import { storage } from "../storage";
import type { Draft } from "./draft";
import { onboardingRecords } from "./records";

/** "Create my plan": saves the profile, settings and phase, and plans the week from today. */
export async function saveOnboarding(
  draft: Draft,
  lang: Language,
  now: Date = new Date(),
): Promise<void> {
  const records = onboardingRecords(draft);
  const startDate = localDate(now);
  const seed = Math.floor(Math.random() * 2 ** 32);
  const recipes = loadRecipeLibrary();
  const plan = await planWithGenerated(
    (preferred) =>
      planFirstWeek({ ...records, startDate, seed, recipes, preferred, lookup: nutritionLookup }),
    startDate,
    { exclusions: records.settings.exclusions, recipes, lang, seed },
  );
  await storage.put("settings", records.settings);
  await storage.put("phase", records.phase);
  await storage.put("plans", plan);
  // The profile goes last: its presence is what marks onboarding as done.
  await storage.put("profile", records.profile);
}
