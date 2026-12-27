import type { Allergen, Diet, MealSlot } from "@ruokarytmi/core";
import type { SettingsRecord } from "../storage";

export const MEALS = ["breakfast", "lunch", "dinner"] as const;
export type Meal = (typeof MEALS)[number];
export type SnackCount = 0 | 1 | 2;

export interface FoodChoice {
  meals: Record<Meal, boolean>;
  snacks: SnackCount;
  diet: Diet;
  allergens: Allergen[];
  batchCooking: boolean;
}

export const EMPTY_FOOD: FoodChoice = {
  meals: { breakfast: true, lunch: true, dinner: true },
  snacks: 1,
  diet: "omnivore",
  allergens: [],
  batchCooking: false,
};

/** The food choices that give saved settings. */
export function foodOf(settings: SettingsRecord): FoodChoice {
  const has = (slot: MealSlot) => settings.slots.includes(slot);
  return {
    meals: { breakfast: has("breakfast"), lunch: has("lunch"), dinner: has("dinner") },
    snacks: Math.min(2, settings.slots.filter((s) => s === "snack").length) as SnackCount,
    diet: settings.exclusions.diet,
    allergens: settings.exclusions.allergens,
    batchCooking: settings.batchCooking,
  };
}

export const MIN_SLOTS = 3;
export const MAX_SLOTS = 5;

/** The day's meal slots: the chosen meals in day order, then the snacks. */
export function slotsOf(food: FoodChoice): MealSlot[] {
  const snacks = Array.from({ length: food.snacks }, (): MealSlot => "snack");
  return [...MEALS.filter((m) => food.meals[m]), ...snacks];
}

/** 3–5 slots a day (#18); an i18n key when outside. */
export function checkFood(food: FoodChoice): string | null {
  const count = slotsOf(food).length;
  return count < MIN_SLOTS || count > MAX_SLOTS ? "onboarding.food.slotCount" : null;
}
