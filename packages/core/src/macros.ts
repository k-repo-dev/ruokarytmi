import { type GoalPercent, roundHalfUp } from "./energy";

/** Default protein per kg of reference weight, by the sign of the goal (E9). */
export const DEFAULT_PROTEIN_G_PER_KG = { deficit: 2.2, maintenance: 1.8, surplus: 1.6 } as const;

/**
 * Weight used for protein and the fat minimum: body weight, unless BMI is 30 or more, then the
 * weight at BMI 25 for this height (E9).
 */
export function referenceWeightKg(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  return bmi >= 30 ? 25 * heightM * heightM : weightKg;
}

export interface MacroTargets {
  proteinG: number;
  fatG: number;
  carbG: number;
}
export type MacroResult =
  { ok: true; targets: MacroTargets } | { ok: false; reason: "carbs_negative" };

const KCAL_PER_G = { protein: 4, fat: 9, carb: 4 } as const;
const FAT_SHARE = 0.25;
const FAT_MIN_G_PER_KG = 0.6;

function defaultProteinGPerKg(goal: GoalPercent): number {
  if (goal < 0) return DEFAULT_PROTEIN_G_PER_KG.deficit;
  if (goal > 0) return DEFAULT_PROTEIN_G_PER_KG.surplus;
  return DEFAULT_PROTEIN_G_PER_KG.maintenance;
}

/**
 * Splits a kcal target into protein, fat and carb grams (E9). Protein comes from the reference
 * weight, fat is 25% of kcal but at least 0.6 g/kg, and carbs fill the rest. Protein and fat are
 * rounded to whole grams first, halves up; carbs come from the rounded protein and fat and are
 * rounded the same way, so 4P + 9F + 4C is within ±2 kcal of the target (E9d, revised).
 *
 * Returns `carbs_negative`, without clamping, when the rounded protein and fat exceed the target.
 * Does not validate its input, including the protein override: #4 does that.
 */
export function macroTargets(p: {
  kcal: number;
  weightKg: number;
  heightCm: number;
  goal: GoalPercent;
  proteinGPerKg?: number;
}): MacroResult {
  const refKg = referenceWeightKg(p.weightKg, p.heightCm);
  const proteinG = roundHalfUp((p.proteinGPerKg ?? defaultProteinGPerKg(p.goal)) * refKg, 1);
  const fatKcal = Math.max(FAT_SHARE * p.kcal, FAT_MIN_G_PER_KG * refKg * KCAL_PER_G.fat);
  const fatG = roundHalfUp(fatKcal / KCAL_PER_G.fat, 1);
  const carbG = (p.kcal - KCAL_PER_G.protein * proteinG - KCAL_PER_G.fat * fatG) / KCAL_PER_G.carb;
  if (carbG < 0) return { ok: false, reason: "carbs_negative" };
  return { ok: true, targets: { proteinG, fatG, carbG: roundHalfUp(carbG, 1) } };
}
