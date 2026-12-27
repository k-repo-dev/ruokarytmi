import {
  ALLERGENS,
  type Diet,
  type GoalPercent,
  MEAL_SLOTS,
  ProfileSchema,
  RecipeSchema,
  type TransitionStyle,
} from "@ruokarytmi/core";
import { z } from "zod";
import type {
  EligibilityAnswers,
  PhaseRecord,
  PlanRecord,
  ProfileRecord,
  SettingsRecord,
  ShoppingTickRecord,
  StoreRecords,
  WeighInRecord,
} from "./records";

const DIETS = ["omnivore", "vegetarian", "vegan"] as const satisfies readonly Diet[];
const GOALS = [-10, -5, 0, 5, 10] as const satisfies readonly GoalPercent[];
const STYLES = ["gradual", "viaMaintenance"] as const satisfies readonly TransitionStyle[];

const date = z.iso.date();
const text = z.string().min(1);
const goal = z.literal(GOALS);
const index = z.number().int().nonnegative();
const amount = z.number().nonnegative();
const slot = z.enum(MEAL_SLOTS);

const EligibilitySchema: z.ZodType<EligibilityAnswers> = z.object({
  isAdult: z.boolean(),
  pregnantOrBreastfeeding: z.boolean(),
  edHistoryOrMedical: z.boolean(),
});

const ProfileRecordSchema: z.ZodType<ProfileRecord> = z.object({
  profile: ProfileSchema,
  eligibility: EligibilitySchema,
});

const SettingsRecordSchema: z.ZodType<SettingsRecord> = z.object({
  slots: z.array(slot).min(1),
  exclusions: z.object({ allergens: z.array(z.enum(ALLERGENS)), diet: z.enum(DIETS) }),
  batchCooking: z.boolean(),
  transitionStyle: z.enum(STYLES),
});

const PhaseRecordSchema: z.ZodType<PhaseRecord> = z
  .object({
    goal,
    schedule: z.array(goal).min(1),
    weekIndex: index,
    lastUpdate: z.object({ date, recomputed: z.boolean() }).exactOptional(),
  })
  .refine((p) => p.weekIndex < p.schedule.length, { path: ["weekIndex"] });

const PlannedMealSchema = z.object({
  slot,
  recipeId: text,
  pieces: z.record(text, index),
  grams: z.record(text, amount),
  batchWith: date.exactOptional(),
});

const DayPlanSchema = z.object({
  date,
  meals: z.array(PlannedMealSchema),
  totals: z.object({ kcal: amount, proteinG: amount, fatG: amount, carbG: amount }),
  status: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("onTarget") }),
    z.object({ kind: z.literal("gap"), kcalDiffPct: z.number(), proteinDiffG: z.number() }),
  ]),
});

const PlanRecordSchema: z.ZodType<PlanRecord> = z.object({
  weekStart: date,
  plan: z.object({ days: z.array(DayPlanSchema), emptySlots: z.array(slot) }),
  fixed: z.record(date, z.object({ locked: z.array(index), eaten: z.array(index) })),
});

const WeighInRecordSchema: z.ZodType<WeighInRecord> = z.object({
  date,
  kg: z.number().positive(),
});

const ShoppingTickRecordSchema: z.ZodType<ShoppingTickRecord> = z.object({
  from: date,
  to: date,
  itemKey: text,
});

/** Validates each store's records when they are read (S4). */
export const STORE_SCHEMAS: { [S in keyof StoreRecords]: z.ZodType<StoreRecords[S]> } = {
  profile: ProfileRecordSchema,
  settings: SettingsRecordSchema,
  phase: PhaseRecordSchema,
  plans: PlanRecordSchema,
  weighIns: WeighInRecordSchema,
  shoppingTicks: ShoppingTickRecordSchema,
  savedRecipes: RecipeSchema,
};
