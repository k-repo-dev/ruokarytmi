import { z } from "zod";

/** Nutrients per 100 g of the edible part. kcal is computed with EU factors (F5). */
export interface Nutrients {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbG: number;
  fibreG: number;
  sugarG: number;
  saltG: number;
  alcoholG: number;
}

/** One Fineli food or dish (F1–F3). `per100g` is null when Fineli has no nutrient data (F12). */
export interface Food {
  id: number;
  names: { fi: string; sv: string; en: string };
  type: "FOOD" | "DISH";
  ediblePct: number;
  process: string;
  per100g: Nutrients | null;
  measures: { unit: string; grams: number }[];
  specdiet: string[];
}

export interface FoodsFile {
  release: string;
  foods: Food[];
}

const amount = z.number().nonnegative();

const NutrientsSchema = z.object({
  kcal: amount,
  proteinG: amount,
  fatG: amount,
  carbG: amount,
  fibreG: amount,
  sugarG: amount,
  saltG: amount,
  alcoholG: amount,
});

const name = z.string().min(1);

const FoodSchema = z.object({
  id: z.number().int().positive(),
  names: z.object({ fi: name, sv: name, en: name }),
  type: z.enum(["FOOD", "DISH"]),
  ediblePct: z.number().min(0).max(100),
  process: z.string(),
  per100g: NutrientsSchema.nullable(),
  measures: z.array(z.object({ unit: z.string().min(1), grams: z.number().positive() })),
  specdiet: z.array(z.string().min(1)),
});

/** Validates `data/foods.json` when it is read. */
export const FoodsFileSchema: z.ZodType<FoodsFile> = z.object({
  release: z.string().min(1),
  foods: z.array(FoodSchema),
});
